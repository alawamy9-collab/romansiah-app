import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPasteCatalog,parseSalesPaste,matchSalesPaste,departmentSalesCatalog} from '../src/sales-paste.js';
import {correctedDepartmentRecipes} from '../src/manufacturing-departments.js';
import {buildPosImport} from '../src/pos-sales.js';
import {packagingForSale} from '../src/sales-packaging.js';
const recipe=(department,product_name,output_quantity,output_unit,material_name,standard_unit)=>({department,product_name,output_quantity,output_unit,manufacturing_recipe_materials:[{material_name,standard_quantity:1,standard_unit}]});
const recipes=[recipe('المضغوط','رز مضغوط',5.5,'نفر','رز الديوان','كيلو'),recipe('الرز الأبيض','رز أبيض',5.5,'نفر','رز الفخامة','كيلو'),recipe('المضغوط','دجاج مضغوط',1,'حبة','حبة دجاج','حبة'),recipe('الشواية','دجاج شوايه',1,'وحدة بيع','دجاج','حبة')];
const catalog=buildPasteCatalog(['المضغوط','الرز الأبيض','الشوايه','الخبز'],recipes);
const match=lines=>matchSalesPaste(parseSalesPaste('مجموعة الصنف\tالصنف\tالوحدة\tالكمية الفعلية\n'+lines.join('\n')),catalog,'',{}, {allowNew:true});
test('quarter chicken with rice uses both component recipes exactly once; half doubles ingredients',()=>{
 const rows=match(['المضغوط\tربع دجاج مضغوط مع رز\tوجبة\t12','المضغوط\tنص دجاج مضغوط مع رز\tوجبة\t3','المضغوط\tنفر رز مع ربع دجاج مضغوط\tنفر\t2','المضغوط\tربع دجاج مضغوط\tربع\t4']);
 assert.ok(rows.every(r=>!r.error&&r.selected?.has_standard),JSON.stringify(rows));
 assert.deepEqual(rows.map(r=>r.standardQuantity),[12,3,2,1]);
 const r=correctedDepartmentRecipes(recipes).find(r=>r.product_name==='ربع دجاج مضغوط مع رز');
 assert.equal(r.materials.find(m=>m.material_name==='دجاج'&&m.material_department==='المضغوط').standard_quantity,.25);
 assert.equal(r.materials.find(m=>m.material_name==='أرز الديوان 4*10كجم'&&m.material_department==='المضغوط').standard_quantity,200);
 const half=correctedDepartmentRecipes(recipes).find(r=>r.product_name==='نصف دجاج مضغوط مع رز');
 assert.equal(half.materials.find(m=>m.material_name==='دجاج').standard_quantity,.5);assert.equal(half.materials.find(m=>m.material_name==='أرز الديوان 4*10كجم').standard_quantity,400);
 assert.deepEqual(half.materials.map(m=>m.standard_quantity),r.materials.map(m=>2*m.standard_quantity));
});
test('grill rice draws from white-rice department and one physical tray per order',()=>{
 const rows=match(['الدجاج الشوايه\tربع دجاج الشواية مع رز أبيض\tربع\t8','الشوايه\tنصف دجاج شوايه مع رز\tوجبة\t3']);
 assert.ok(rows.every(r=>!r.error&&r.selected?.has_standard),JSON.stringify(rows));
 const r=departmentSalesCatalog('الشوايه',recipes).find(r=>r.product_name==='ربع دجاج شوايه مع رز');
 assert.equal(r.materials.find(m=>m.material_name==='دجاج'&&m.material_department==='الشوايه').standard_quantity,.25);
 assert.equal(r.materials.find(m=>m.material_name==='أرز الربان 4*10كجم'&&m.material_department==='الرز الأبيض').standard_quantity,180);
 assert.equal(packagingForSale({department:'الشوايه',product_name:r.product_name,quantity:8,source_kind:'manual'})[0].quantity,8);
});
test('five pieces of bread equal one bag, while Arabic bread is never silently matched',()=>{
 const rows=match(['الخبز\tخبز عيش\tحبة\t15','الخبز\tخبز عيش\tكيس\t2','الخبز\tحبة خبز عيش\t\t5','الخبز\tخبز عربي\tحبة\t7']);
 assert.ok(rows.slice(0,3).every(r=>!r.error&&r.selected?.has_standard),JSON.stringify(rows));
 assert.deepEqual(rows.slice(0,3).map(r=>r.standardQuantity),[3,2,1]);assert.ok(rows[3].newItem&&!rows[3].selected);
 const payload=buildPosImport(rows.slice(0,3),[],'','2026-12-30');
 assert.equal(payload.reduce((q,r)=>q+r.mapped_quantity,0),6);
});
test('explicit wrong rice type or portion is never silently changed',()=>{
 const rows=match(['المضغوط\tربع دجاج مضغوط مع رز أبيض\tوجبة\t2','المضغوط\tنصف دجاج مضغوط مع نفر رز\tوجبة\t2']);
 assert.ok(rows.every(r=>r.error),JSON.stringify(rows));
});
test('manual entry includes real fractional sales, while paste still uses base units',()=>{
 const manual=departmentSalesCatalog('المضغوط',recipes,true);
 const quarter=manual.find(r=>r.product_name==='ربع دجاج مضغوط');
 assert.equal(quarter.materials[0].standard_quantity,.25);
 const rice=manual.find(r=>r.product_name==='نصف نفر رز مضغوط');
 assert.equal(rice.materials.find(m=>m.material_name==='أرز الديوان 4*10كجم').standard_quantity,100);
 const combo=manual.find(r=>r.product_name==='ربع دجاج مضغوط مع رز');
 assert.equal(combo.materials.find(m=>m.material_name==='دجاج').standard_quantity,.25);assert.equal(combo.materials.find(m=>m.material_name==='أرز الديوان 4*10كجم').standard_quantity,200);
 assert.ok(departmentSalesCatalog('الشوايه',recipes,true).some(r=>r.product_name==='ربع دجاج شوايه'));
 assert.equal(departmentSalesCatalog('الخبز',recipes,true).find(r=>r.product_name==='حبة خبز عيش').materials[0].standard_unit,'حبة');
 assert.equal(match(['المضغوط\tربع دجاج مضغوط\tربع\t12'])[0].standardQuantity,3);
});
test('every chicken ingredient scales by actual fraction, using the whole bird standard in both sections',()=>{
 for(const [department,product] of [['الشوايه','دجاج شوايه'],['المضغوط','دجاج مضغوط']]){
  const full={...recipe(department,product,1,'وحدة بيع','دجاج','حبة'),manufacturing_recipe_materials:[{material_name:'دجاج',standard_quantity:1,standard_unit:'حبة'},{material_name:'بهارات',standard_quantity:40,standard_unit:'جرام'}]};
  const outdated={...recipe(department,'ربع حبة '+product,1,'حبة','دجاج','حبة')};
  const source=[full,outdated];
  const manual=departmentSalesCatalog(department,source,true);
  assert.equal(manual.find(r=>r.product_name===product).output_unit,'حبة');
  for(const [label,fraction] of [['ربع',.25],['نصف',.5],['ثلاثة أرباع',.75]]){
   const portion=manual.find(r=>r.product_name===label+' '+product);
   const base=manual.find(r=>r.product_name===product);
   assert.deepEqual(portion.materials.map(m=>m.standard_quantity),base.materials.map(m=>m.standard_quantity*fraction));
  }
  const cat=buildPasteCatalog([department],source);
  for(const [name,unit,factor] of [[product,'ربع حبة',.25],[product,'نصف حبة',.5],['ربع حبة '+product,'حبة',.25],['ربع حبة','حبة',.25],['نصف حبة','حبة',.5],[product,'حبة',1]]){
   const [row]=matchSalesPaste(parseSalesPaste('مجموعة الصنف\tالصنف\tالوحدة\tالكمية الفعلية\n'+department+'\t'+name+'\t'+unit+'\t20'),cat,'',{}, {allowNew:true});
   assert.equal(row.error,'',JSON.stringify(row));assert.equal(row.selected?.product_name,product);assert.equal(row.standardQuantity,20*factor);
  }
 }
});
test('grill POS group aliases, parenthesized portions and unknown group with explicit product recognize the approved standard',()=>{
 for(const [group,name,unit,expected] of [
 ['الدجاج شوايه','دجاج شوايه','حبة',10],
 ['دجاج مشوي','دجاج شوايه','حبة',10],
 ['دجاج','ربع دجاج شوايه','حبة',2.5],
 ['الشوايه','دجاج شوايه (ربع)','حبة',2.5],
 ['الشواية','دجاج شوايه (نص)','عدد',5],
 ['الشوايه','ربع حبة دجاج شواية','نفر',2.5],
 ['الشوايه','دجاج شوايه','صحن',10],
 ['الدجاج مضغوط','دجاج مضغوط (ربع)','حبة',2.5],
 ]){
  const [r]=match([group+'\t'+name+'\t'+unit+'\t10']);
  assert.equal(r.error,'',JSON.stringify(r));assert.equal(r.selected?.has_standard,true,JSON.stringify(r));assert.equal(r.standardQuantity,expected,JSON.stringify(r));
 }
 const [unknown]=match(['قسم غير معروف\tدجاج\tحبة\t10']);
 assert.equal(unknown.newItem,true);
 const [other]=match(['الشوايه\tشاورما دجاج\tحبة\t10']);
 assert.equal(other.newItem,true);
});
test('white and pressure rice portion aliases use the base serving instead of missing standards',()=>{
 for(const [group,name,unit,expected,department] of [
 ['الرز المضغوط','رز مضغوط (نص نفر)','نفر',6,'المضغوط'],
 ['الأرز الأبيض','رز أبيض (نصف نفر)','نفر',6,'الرز الأبيض'],
 ['رز','نص نفر رز أبيض','نفر',6,'الرز الأبيض'],
 ['المضغوط','رز مضغوط','نص نفر',6,'المضغوط'],
 ['الأرز الأبيض','نصف نفر','نفر',6,'الرز الأبيض'],
 ['الرز الأبيض','رز أبيض سفري','نفر',12,'الرز الأبيض'],
 ['الرز الأبيض','رز أبيض (نص نفر) سفري','صحن',6,'الرز الأبيض'],
 ['الأرز المضغوط','أرز مضغوط','نفر',12,'المضغوط'],
 ]){
  const [r]=match([group+'\t'+name+'\t'+unit+'\t12']);
  assert.equal(r.error,'',JSON.stringify(r));assert.equal(r.selected?.department,department,JSON.stringify(r));assert.equal(r.selected?.has_standard,true);assert.equal(r.standardQuantity,expected);
 }
 const [different]=match(['الأرز الأبيض\tرز أبيض مع دجاج\tنفر\t12']);
 assert.equal(different.newItem,true);
});
test('the exact supplied plain pressure chicken report maps all three units, prices and total correctly',()=>{
 const rows=matchSalesPaste(parseSalesPaste('الاجمالي\tسعر التجزئة\tالكمية الفعلية\tكمية المردود\tكمية البيع\tالوحدة\tالصنف\tمجموعة الصنف\n2000\t2000\t1\t0\t1\tحبه\tدجاج مضغوط ساده\tالمضغوط\n14000\t500\t28\t0\t28\tربع\tدجاج مضغوط ساده\tالمضغوط\n11000\t1000\t11\t0\t11\tنص\tدجاج مضغوط ساده\tالمضغوط'),catalog,'',{}, {allowNew:true});
 assert.ok(rows.every(r=>!r.error&&r.selected?.has_standard&&r.selected.product_name==='دجاج مضغوط'),JSON.stringify(rows));
 assert.deepEqual(rows.map(r=>r.standardQuantity),[1,7,5.5]);
 const payload=buildPosImport(rows,[],'','2026-12-31');
 assert.equal(payload.reduce((n,r)=>n+r.mapped_quantity,0),13.5);
 assert.equal(payload.reduce((n,r)=>n+r.line_total,0),27000);
});
test('plain grill and rice aliases match; different combinations are not silently collapsed',()=>{
 for(const [line,expected] of [
 ['الشوايه\tدجاج شوايه ساده\tربع\t10',2.5],
 ['المضغوط\tدجاج مضغوط بدون رز\tنص\t10',5],
 ['المضغوط\tرز مضغوط ساده\tنص نفر\t10',5],
 ['الرز الأبيض\tرز أبيض سادة\tنفر\t10',10],
 ]){
  const [r]=match([line]);assert.equal(r.selected?.has_standard,true,JSON.stringify(r));assert.equal(r.standardQuantity,expected);assert.equal(r.error,'');
 }
 const [different]=match(['المضغوط\tدجاج مضغوط سادة مع رز\tحبة\t10']);
 assert.equal(different.newItem,true);
});

