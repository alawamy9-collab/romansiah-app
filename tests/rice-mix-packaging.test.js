import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPasteCatalog,parseSalesPaste,matchSalesPaste} from '../src/sales-paste.js';
import {correctedDepartmentRecipes} from '../src/manufacturing-departments.js';
import {buildPackagingSalesIndex,packagingForSale} from '../src/sales-packaging.js';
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

