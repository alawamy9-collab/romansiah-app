import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPasteCatalog,parseSalesPaste,matchSalesPaste} from '../src/sales-paste.js';
import {correctedDepartmentRecipes,departmentProductName} from '../src/manufacturing-departments.js';
import {buildPackagingSalesIndex,packagingForSale,modelMaterialConsumption} from '../src/sales-packaging.js';
import {buildPosImport} from '../src/pos-sales.js';
const dept='المشكلات والملوخية',date='2026-12-30';
const recipe=(department,product_name,output_quantity,material_name,standard_unit)=>({department,product_name,output_quantity,output_unit:'نفر',manufacturing_recipe_materials:[{material_name,standard_quantity:1,standard_unit}]});
const recipes=[recipe('المضغوط','رز مضغوط',5.5,'رز الديوان','كيلو'),recipe('الرز الأبيض','رز أبيض',5.5,'رز الفخامة','كيلو'),recipe(dept,'مشكل',3.5,'بطاط','كيلو'),recipe(dept,'ملوخية',2,'ملوخية','حبة')];
const catalog=buildPasteCatalog(['المضغوط','الرز الأبيض',dept],recipes);
const match=lines=>matchSalesPaste(parseSalesPaste('مجموعة الصنف\tالصنف\tالوحدة\tالكمية الفعلية\n'+lines.join('\n')),catalog,'',{}, {allowNew:true});
test('rice aliases and half servings use the existing full recipe',()=>{
 const rows=match(['الرز المضغوط\tالرز المضغوط\tنص نفر\t12','الأرز الأبيض\tنص نفر الأرز الأبيض\tنفر\t4','المضغوط\tرز مضغوط\tنفر\t3']);
 assert.ok(rows.every(r=>!r.error&&r.selected?.has_standard),JSON.stringify(rows));assert.deepEqual(rows.map(r=>r.standardQuantity),[6,2,3]);
});
test('mix combinations use half of each approved recipe, and half combo is half again',()=>{
 const rows=match(['المشكلات\tنفر مشكل فرن مع نفر ملوخيه\tنفر\t4','المشكلات والملوخية\tنص نفر مشكل فرن مع نص نفر ملوخية\tنفر\t6','المشكلات والملوخية\tمشكل عادي\tنص نفر\t2']);
 assert.ok(rows.every(r=>!r.error&&r.selected?.has_standard),JSON.stringify(rows));assert.deepEqual(rows.map(r=>r.standardQuantity),[4,3,1]);
 const r=correctedDepartmentRecipes(recipes).find(r=>r.product_name==='مشكل فرن مع ملوخية');
 assert.equal(r.output_quantity,1);assert.equal(r.materials.find(m=>m.material_name==='بطاط').standard_quantity,175);assert.equal(r.materials.find(m=>m.material_name==='ملوخيه').standard_quantity,.15);
 assert.equal(correctedDepartmentRecipes(recipes).filter(x=>x.product_name==='مشكل فرن مع ملوخية').length,1);
});
test('packaging follows actual order count, not normalized servings',()=>{
 const rows=match(['الرز المضغوط\tالرز المضغوط\tنص نفر\t12','المضغوط\tرز مضغوط\tنفر\t3','المشكلات\tمشكل فرن مع ملوخيه\tنص نفر\t4']);
 const payload=buildPosImport(rows,[],'',date).map(r=>({...r,sale_date:date}));
 const index=buildPackagingSalesIndex(payload);
 const rice={sale_date:date,department:'المضغوط',product_name:'رز مضغوط',quantity:9,source_kind:'manual'};
 assert.equal(packagingForSale(rice,index)[0].quantity,15);
 const mix={sale_date:date,department:dept,product_name:'مشكل فرن مع ملوخية',quantity:2,source_kind:'manual'};
 assert.deepEqual(packagingForSale(mix,index).map(p=>[p.material_name,p.quantity]),[['صحون سفري',4],['علب ملوخيه',4]]);
 assert.equal(packagingForSale({...rice,source_kind:'remaining'},index).length,0);
 assert.equal(packagingForSale({...rice,sale_date:'2026-12-29'},index)[0].quantity,9);
});


test('food ingredients halve but each actual model container stays whole for every manual half',()=>{
 const all=correctedDepartmentRecipes([],'',true);
 const by=(d,p)=>all.find(r=>r.department===d&&r.product_name===p);
 const amount=(r,n)=>r.materials.filter(m=>m.material_name===n).reduce((v,m)=>v+m.standard_quantity,0);
 for(const [d,p,food,full,pack] of [
  ['الرز الأبيض','رز أبيض','أرز الربان 4*10كجم',180,'صحون فلين رقم 2 نفر'],
  ['المضغوط','رز مضغوط','أرز الديوان 4*10كجم',200,'صحون فلين رقم 2 نفر'],
  [dept,'مشكل','بطاط',300,'علب ملوخية ابو غطاء'],
  [dept,'مشكل فرن','بطاط',350,'صحون فلين رقم 2 نفر'],
  [dept,'ملوخية','ملوخيه',.3,'علب ملوخية ابو غطاء'],
  [dept,'مشكل عادي مع ملوخية','بطاط',150,'علب ملوخية ابو غطاء'],
  [dept,'مشكل فرن مع ملوخية','بطاط',175,'صحون فلين رقم 2 نفر']
 ]){
  const a=by(d,p),b=by(d,'نصف نفر '+p);
  assert.ok(a&&b,d+' '+p);
  assert.equal(amount(a,food),full);
  assert.equal(amount(b,food),full/2);
  assert.equal(amount(a,pack),1);
  assert.equal(amount(b,pack),1);
  const row=b.materials.find(m=>m.material_name===pack);
  assert.equal(row.material_department,'الكاونتر');
  assert.equal(modelMaterialConsumption(b,row,{quantity:8,source_kind:'manual'}),8);
 }
 const combo=by(dept,'نصف نفر مشكل فرن مع ملوخية');
 assert.equal(amount(combo,'علب ملوخية ابو غطاء'),1);
 assert.equal(amount(combo,'ملوخيه'),.075);
 assert.equal(amount(by('الرز الأبيض','نصف نفر رز أبيض'),'صفار البيض'),.35);
 assert.equal(departmentProductName(dept,'مشكل عادي','نص نفر'),'نصف نفر مشكل');
 assert.equal(departmentProductName('المحروقات','نص نفر ماكس'),'نص نفر ماكس');
});
test('report counts actual model packaging from pasted half and full sales without doubling food quantities',()=>{
 const rows=match(['الرز المضغوط\tرز مضغوط\tنص نفر\t12','المضغوط\tرز مضغوط\tنفر\t3','المشكلات\tمشكل فرن مع ملوخيه\tنص نفر\t4']);
 const index=buildPackagingSalesIndex(buildPosImport(rows,[],'',date).map(r=>({...r,sale_date:date})));
 const catalog=correctedDepartmentRecipes([],'',true);
 const model=catalog.find(r=>r.department==='المضغوط'&&r.product_name==='رز مضغوط');
 const sale={sale_date:date,department:model.department,product_name:model.product_name,quantity:9,source_kind:'manual'};
 const pack=model.materials.find(m=>m.material_name==='صحون فلين رقم 2 نفر');
 const rice=model.materials.find(m=>m.material_name==='أرز الديوان 4*10كجم');
 assert.equal(modelMaterialConsumption(model,pack,sale,index),15);
 assert.equal(modelMaterialConsumption(model,rice,sale,index),1800);
 const combo=catalog.find(r=>r.department===dept&&r.product_name==='مشكل فرن مع ملوخية');
 const mixSale={...sale,department:dept,product_name:combo.product_name,quantity:2};
 for(const n of ['صحون فلين رقم 2 نفر','علب ملوخية ابو غطاء'])assert.equal(modelMaterialConsumption(combo,combo.materials.find(m=>m.material_name===n),mixSale,index),4);
 assert.equal(modelMaterialConsumption(combo,combo.materials.find(m=>m.material_name==='بطاط'),mixSale,index),350);
});
