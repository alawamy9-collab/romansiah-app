import test from 'node:test';
import assert from 'node:assert/strict';
import {manufacturingForms,importedFormRecipes,importedFormRecipe,formIncomingMaterials,canonicalFormMaterial,modelRecipeCatalog} from '../src/manufacturing-form-catalog.js';
import {correctedDepartmentRecipes} from '../src/manufacturing-departments.js';
import {calculateTaamiyaBalance} from '../src/manufacturing-standards.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const quantity=(r,name,department)=>r.materials.filter(m=>m.material_name===name&&(!department||m.material_department===department)).reduce((n,m)=>n+m.standard_quantity,0);
test('all 76 PDFs and 719 printed rows are retained; one coded chicken duplicate is marked',()=>{
 assert.equal(manufacturingForms.length,76);
 assert.equal(manufacturingForms.reduce((n,f)=>n+f.rows.length,0),719);
 assert.equal(manufacturingForms.filter(f=>f.duplicate).length,1);
 assert.ok(importedFormRecipes.every(r=>r.materials.every(m=>m.inventory_item_code||m.manufactured_output||m.material_name==='خبز عيش')));
});
test('grill, rice and full pressure chicken use exact documented standards without double counting',()=>{
 const grill=importedFormRecipe('الشوايه','دجاج شوايه');
 near(quantity(grill,'دجاج'),1);
 const full=importedFormRecipe('المضغوط','كامل دجاج مضغوط مع رز');
 near(quantity(full,'دجاج'),1);near(quantity(full,'أرز الديوان 4*10كجم'),800);
 const all=correctedDepartmentRecipes([],'',true);
 const quarter=all.find(r=>r.department==='المضغوط'&&r.product_name==='ربع دجاج مضغوط مع رز');
 near(quantity(quarter,'دجاج'),.25);near(quantity(quarter,'أرز الديوان 4*10كجم'),200);
});
test('broast sheet is one whole bird, divided into four quarter meals',()=>{
 const quarter=importedFormRecipe('البروست','ربع بروست مع التوابع');
 near(quantity(quarter,'دجاج'),.25);near(quantity(quarter,'خبز عيش','الخبز'),3);
});
test('taamiya is counted as prepared output per sold piece and unresolved blends stay out of usage',()=>{
 const piece=importedFormRecipe('الفلافل','طعمية (حبة)');
 near(quantity(piece,'دال','الطعميه'),0);near(quantity(piece,'حمص','الطعميه'),0);
 assert.equal(quantity(piece,'طعمية','الطعميه'),1);
 assert.ok(piece.materials[0].manufactured_output);
 const chips=importedFormRecipe('الإضافات والنكهات','شبس ابو500');
 assert.ok(chips.form_review.some(x=>x.name==='خلطة الشبس'));
 assert.ok(!chips.materials.some(m=>m.material_name==='خلطة الشبس'));
 assert.equal(quantity(chips,'صحون سفري شبس'),1);
 assert.equal(calculateTaamiyaBalance([{department:'الطعميه',name:'دال',unit:'جرام',received:350,expected:35},{department:'الطعميه',name:'حمص',unit:'جرام',received:650,expected:65}]).consumed,10);
});
test('documented pack conversions and incoming separation',()=>{
 assert.deepEqual(canonicalFormMaterial('حليب ممتاز صغير','علبة',1),{name:'حليب الممتاز علب صغير 48*170 جرام',unit:'جرام',quantity:170});
 assert.ok(formIncomingMaterials('الشوايه').some(x=>x.item_name==='دجاج'));
 assert.ok(!formIncomingMaterials('الشوايه').some(x=>x.item_name==='أرز الديوان 4*10كجم'));
});

test('seven approved catalog units reconcile model quantities without guessing coriander bunch weight',()=>{
 const units={'1602010':'جرام','1604017':'حبة','1602003':'حبة','1604042':'جرام','1604041':'لتر','1602018':'حبة','1601009':'نفر'};
 for(const f of manufacturingForms)for(const r of f.rows){
  if(!units[r[8]]||r[9])continue;
  assert.equal(r[6],units[r[8]],f.file+' '+r[0]);
 }
 assert.equal(manufacturingForms.flatMap(f=>f.rows).filter(r=>r[8]==='1602010'&&r[6]==='حبة'&&r[9].includes('وزن الحبة')).length,2);
 assert.deepEqual(canonicalFormMaterial('كبده مخزن','جرام',200),{name:'كبده مخزن',unit:'نفر',quantity:1});
 assert.deepEqual(canonicalFormMaterial('شطه جلوريا دبات 4*5 لتر','دبه',1),{name:'شطه جلوريا دبات 4*5 لتر',unit:'لتر',quantity:5});
 assert.deepEqual(canonicalFormMaterial('كاتشب جالوريا دبات 4*5 كيلوا','دبه',1),{name:'كاتشب جالوريا دبات 4*5 كيلوا',unit:'جرام',quantity:5000});
 assert.deepEqual(canonicalFormMaterial('تونه الراقي فاخر كبير 160جرام','جرام',160),{name:'تونه الراقي فاخر كبير 160جرام',unit:'حبة',quantity:1});
});

test('old standards never return for products without source models; known standards are always replaced',()=>{
 const old=[{id:'old-1',department:'المحروقات',product_name:'مثلوث',output_quantity:1,output_unit:'نفر',materials:[{material_name:'بيض',standard_quantity:99,standard_unit:'حبة'}]},{id:'old-2',department:'المشروبات الساخنة',product_name:'شاي حليب',output_quantity:1,output_unit:'كوب',manufacturing_recipe_materials:[{material_name:'سكر',standard_quantity:30,standard_unit:'جرام'}]}];
 const catalog=correctedDepartmentRecipes(old,'',true);
 const unsupported=catalog.find(r=>r.product_name==='مثلوث');assert.equal(unsupported.missing_model,true);assert.deepEqual(unsupported.materials,[]);assert.deepEqual(unsupported.manufacturing_recipe_materials,[]);
 const tea=catalog.find(r=>r.product_name==='شاي حليب');assert.equal(tea.source_form,'شاي حليب.pdf');assert.equal(quantity(tea,'سكر'),5);
 assert.ok(catalog.filter(r=>r.materials?.length&&!r.direct_sale).every(r=>r.source_form));
 assert.equal(modelRecipeCatalog.length,75);
 assert.equal(modelRecipeCatalog.filter(r=>r.batch).length,4);
 assert.equal(quantity(importedFormRecipe('الشوايه','دجاج شوايه'),'الغاز'),.2);
});
