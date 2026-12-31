import test from 'node:test';
import assert from 'node:assert/strict';
import {applyManufacturingFormReviews,baseManufacturingForms,importedFormRecipe,productionReportRole} from '../src/manufacturing-form-catalog.js';
import {newReviewTemplate,reviewCopy} from '../src/manufacturing-review-core.js';
import {finalizeManufacturingReportRow,manufacturingReportRowVisible,summarizeManufacturingVariance} from '../src/manufacturing-variance.js';
import {calculateTaamiyaBalance} from '../src/manufacturing-standards.js';

const raw=(name,qty,unit,code)=>[name,qty,unit,'',name,qty,unit,'البروست',code,'','raw'];
const blend=(name,output,eggs)=>({...newReviewTemplate('البروست',name,'جرام',true),output_quantity:output,rows:[raw('البيض',eggs,'حبة','1604060'),raw('نشاء سعودي 25 كيلو',1500,'جرام','1610032'),raw('زيت كريم',1,'لتر','1604079'),raw('ملح الجبل ابو 4 كيلوا',25,'جرام','1604010')]});
const row=(name,expected,received,department='البروست')=>finalizeManufacturingReportRow({department,name,unit:'جرام',expected,received,hasActual:true});
test('broast sales consume the ready blends only, keeping eggs in production and out of all variance filters',()=>{
 const chips=reviewCopy(baseManufacturingForms.find(f=>f.product_name==='خلطة الشبس'));chips.output_quantity=1000;
 const records=[chips,blend('خلطة الثوم',2953,8),blend('خلطة الصوص',4104,4)].map(f=>({form_key:f.file,approved:f}));
 try{
  applyManufacturingFormReviews(records);
  const r=importedFormRecipe('البروست','ربع بروست مع التوابع');
  assert.equal(r.materials.find(m=>m.material_name==='خلطة الثوم').standard_quantity,5);
  assert.equal(r.materials.find(m=>m.material_name==='خلطة الصوص').standard_quantity,10);
  assert.equal(r.materials.find(m=>m.material_name==='خلطة الشبس').standard_quantity,250);
  assert.equal(r.materials.find(m=>m.material_name==='خلطة الشبس').material_department,'الطعميه');
  assert.ok(!r.materials.some(m=>['البيض','نشاء سعودي 25 كيلو'].includes(m.material_name)));
  assert.equal(importedFormRecipe('البروست','خلطة الثوم').materials.find(m=>m.material_name==='البيض').standard_quantity,8/2953);
  assert.ok(importedFormRecipe('الفلافل','فلافل مع البيض').materials.some(m=>m.material_name==='البيض'));
  assert.equal(productionReportRole('الفلافل','البيض'),'');
  const eggs=row('البيض',0,8),starch=row('نشاء سعودي 25 كيلو',0,1500),oil=row('زيت كريم',.0625,2),finished=row('خلطة الثوم',5,0),direct=row('دجاج',1,2);
  assert.equal(eggs.productionRole,'input');assert.equal(starch.productionRole,'input');
  assert.equal(oil.productionRole,'shared');assert.equal(finished.productionRole,'output');
  for(const x of [eggs,starch,oil,finished]){assert.equal(x.difference,null);for(const status of ['deficit','surplus','matched'])assert.equal(manufacturingReportRowVisible(x,status),false);}
  assert.equal(manufacturingReportRowVisible(eggs,'all'),false);
  assert.equal(manufacturingReportRowVisible(finished,'all'),true);
  assert.equal(manufacturingReportRowVisible(oil,'all'),true);
  const summary=summarizeManufacturingVariance([eggs,starch,oil,finished,direct]);
  assert.equal(summary.deficit.count,1);assert.equal(summary.surplus.count,0);assert.equal(summary.matched.count,0);
  assert.equal(direct.difference,-1);
 }finally{applyManufacturingFormReviews([]);}
});
test('taamiya output consumption stays separate from actual production ingredients and has no variance',()=>{
 const rows=[{department:'الطعميه',name:'دال',unit:'جرام',received:350,expected:0},{department:'الطعميه',name:'حمص',unit:'جرام',received:650,expected:0},{department:'الطعميه',name:'طعمية',unit:'حبة',received:0,expected:60}];
 assert.deepEqual(calculateTaamiyaBalance(rows),{dal:350,chickpeas:650,produced:100,consumed:60,balance:40});
 assert.equal(finalizeManufacturingReportRow(rows[2]).difference,null);
 assert.equal(finalizeManufacturingReportRow(rows[0]).productionRole,'input');
});
