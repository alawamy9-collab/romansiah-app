import test from 'node:test';
import assert from 'node:assert/strict';
import {correctedDepartmentRecipes} from '../src/manufacturing-departments.js';
import {deriveFuelHalfRecipe,findFuelSaleRecipe,fuelRecipeIdentity,isFuelShakshuka} from '../src/fuel-portions.js';
import {departmentSalesCatalog,buildPasteCatalog,matchSalesPaste,parseSalesPaste,salesPastePayload} from '../src/sales-paste.js';
const department='المحروقات';
const recipes=correctedDepartmentRecipes([],department,true);
const byName=name=>recipes.find(r=>r.product_name===name);
const amount=(r,name)=>r.materials.filter(m=>m.material_name===name).reduce((n,m)=>n+m.standard_quantity,0);
test('every approved fuel full serving or can derives exactly one matching half and retains the original',()=>{
 const full=recipes.filter(r=>r.source_form&&['نفر','علبة'].includes(r.output_unit));
 assert.ok(full.length>10);
 for(const base of full){
  const half=deriveFuelHalfRecipe(base);
  if(isFuelShakshuka(base.product_name)){assert.equal(half,null);continue;}
  assert.ok(half);
  assert.equal(recipes.filter(r=>fuelRecipeIdentity(r)===fuelRecipeIdentity(half)).length,1);
  assert.equal(byName(half.product_name).output_quantity,1);
  for(const m of base.materials){
   const h=byName(half.product_name).materials.find(x=>x.material_name===m.material_name&&x.standard_unit===m.standard_unit);
   assert.ok(h);
   assert.equal(h.standard_quantity,m.material_name==='البيض'&&m.standard_quantity>0?1:m.standard_quantity*.5);
   assert.equal(h.material_department,m.material_department);
  }
 }
});
test('half serving and half can retain one egg and use their own respective half ingredient quantities',()=>{
 const products=['نفر فاصوليا مع البيض','نص نفر فاصوليا مع البيض','علبة فاصوليا مع البيض','نصف علبة فاصوليا مع البيض'];
 const [full,half,can,halfCan]=products.map(byName);
 assert.deepEqual(products.map(n=>amount(byName(n),'البيض')),[1,1,1,1]);
 assert.equal(amount(full,'فاصوليا بيضاء سكبه'),100);assert.equal(amount(half,'فاصوليا بيضاء سكبه'),50);
 assert.equal(amount(can,'فاصوليا حمراء الهناء 24*400جرام'),1);assert.equal(amount(halfCan,'فاصوليا حمراء الهناء 24*400جرام'),.5);
 assert.equal(amount(byName('علبة فول مع البيض'),'البيض'),1);
 assert.equal(amount(byName('نصف علبة فول مع البيض'),'البيض'),1);
 assert.equal(amount(byName('نفر شكشوكة'),'البيض'),3);
 assert.equal(byName('نص نفر شكشوكة'),undefined);
 assert.equal(amount(byName('سداسي'),'البيض'),1);assert.equal(amount(byName('نص نفر سداسي'),'البيض'),1);
 assert.equal(amount(byName('ماكس'),'البيض'),1);assert.equal(amount(byName('نص نفر ماكس'),'البيض'),1);
 assert.equal(amount(byName('نص نفر فاصوليا سادة'),'البيض'),0);
});
test('actual container remains whole, ingredient can and manufactured materials still halve',()=>{
 const raw=(material_name,standard_quantity,standard_unit,extra={})=>({material_name,standard_quantity,standard_unit,...extra});
 const materials=[raw('البيض',2,'حبة'),raw('صحون سفري',2,'حبة'),raw('فاصوليا حمراء',2,'علبة'),raw('خلطة',80,'جرام',{manufactured_output:true,material_department:'الخلطات'})];
 const base={department,product_name:'علبة اختبار',output_quantity:2,output_unit:'علبة',source_form:'test.pdf',materials};
 const half=deriveFuelHalfRecipe(base);
 assert.deepEqual(half.materials.map(m=>m.standard_quantity),[1,1,.5,20]);
 assert.equal(half.materials[3].manufactured_output,true);
 assert.equal(half.materials[3].material_department,'الخلطات');
 assert.equal(deriveFuelHalfRecipe({...base,source_form:null}),null);
 assert.equal(deriveFuelHalfRecipe({...base,batch:true}),null);
 const explicit={...half,id:'explicit',source_form:'half.pdf',product_name:'نص علبه اختبار',materials:[raw('البيض',2,'حبة')],manufacturing_recipe_materials:[raw('البيض',2,'حبة')]};
 const catalog=correctedDepartmentRecipes([base,explicit],department);
 const matching=catalog.filter(r=>fuelRecipeIdentity(r)===fuelRecipeIdentity(half));
 assert.equal(matching.length,1);assert.equal(matching[0].source_form,'half.pdf');assert.equal(amount(matching[0],'البيض'),1);
});
test('POS, manual options and report lookup use distinct physical counts without halving whole eggs',()=>{
 const catalog=buildPasteCatalog([department],[]);
 assert.ok(departmentSalesCatalog(department,[],true).some(r=>r.product_name==='نصف علبة فاصوليا مع البيض'));
 const rows=matchSalesPaste(parseSalesPaste('الصنف\tالوحدة\tالكمية\nفاصوليا مع البيض\tنص نفر\t10\nفاصوليا مع البيض نصف علبه\tعلبة\t8\nنفر فاصوليا مع البيض\tنفر\t3\nعلبة فاصوليا مع البيض\tعلبة\t4'),catalog,department);
 assert.ok(rows.every(r=>!r.error&&r.selected.has_standard),JSON.stringify(rows));
 const saved=salesPastePayload(rows,[],{id:'u',branch_id:'b'},'2026-12-31');
 assert.equal(saved.length,4);
 const eggs=saved.reduce((sum,sale)=>sum+Number(sale.quantity)*amount(findFuelSaleRecipe(recipes,sale),'البيض'),0);
 assert.equal(eggs,25);
 assert.equal(findFuelSaleRecipe(recipes,{product_name:'فاصوليا مع البيض',unit:'نصف النفر'}).product_name,'نص نفر فاصوليا مع البيض');
 assert.equal(findFuelSaleRecipe(recipes,{product_name:'فاصوليا مع البيض نصف علبه',unit:'علبة'}).product_name,'نصف علبة فاصوليا مع البيض');
 assert.equal(findFuelSaleRecipe(recipes,{product_name:'فاصوليا مع البيض'}),undefined);
});

test('shakshuka is full-only even with old half catalog rows or POS create-new mode',()=>{
 const old={department,product_name:'نص نفر شكشوكة',output_unit:'نص نفر',output_quantity:1,is_active:true,source_form:'old',materials:[{material_name:'البيض',standard_quantity:1,standard_unit:'حبة'}]};
 const c=buildPasteCatalog([department],[old]);
 assert.equal(c.some(r=>r.product_name==='نص نفر شكشوكة'),false);
 assert.ok(c.some(r=>r.product_name==='نفر شكشوكة'));
 const rows=matchSalesPaste(parseSalesPaste('الصنف\tالوحدة\tالكمية\nشكشوكة\tنص نفر\t3\nنص نفر شكشوكة\tنفر\t2\nشكشوكة (نصف نفر)\tنفر\t4\nنص شكشوكة\tنفر\t1\nنفر شكشوكة\tنفر\t5'),c,department,{}, {allowNew:true});
 assert.ok(rows.slice(0,4).every(r=>r.error&&!r.newItem&&!r.selected));
 assert.equal(rows[4].selected.product_name,'نفر شكشوكة');
 assert.equal(findFuelSaleRecipe(recipes,{product_name:'شكشوكة',unit:'نصف نفر'}),undefined);
});
