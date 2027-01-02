import test from 'node:test';
import assert from 'node:assert/strict';
import {modelMaterialIdentity,modelMaterialKey,modelMaterialName,modelMaterialReferences} from '../src/model-material-identity.js';
import {canonicalFormMaterial,formIncomingMaterials,importedFormRecipe} from '../src/manufacturing-form-catalog.js';
import {departmentActualUsage,warehouseMaterial} from '../src/stocktake-balances.js';

test('verified PDF codes identify the exact raw item and preserve approved internal standards',()=>{
 assert.equal(modelMaterialReferences.length,209);
 assert.equal(modelMaterialName('المضغوط','حبة دجاج'),'دجاج حجم 1100 جرام');
 assert.equal(modelMaterialName('المضغوط','رز الديوان'),'أرز الديوان 4*10كجم');
 assert.equal(modelMaterialKey('المضغوط','رز الديوان مزه سكبه 40 كيلوا'),'أرز الديوان 4*10كجم');
 assert.equal(modelMaterialIdentity('المضغوط','أرز الديوان 4*10كجم').code,'1604045');
 assert.equal(modelMaterialName('المشروبات الساخنه','سكر'),'سكر السعيد 25 كيلوا');
 assert.equal(modelMaterialIdentity('المضغوط','رز الديوان').code,'1604045');
 assert.equal(modelMaterialIdentity('المطبق','رز الديوان'),null);
 assert.equal(importedFormRecipe('المضغوط','كامل دجاج مضغوط مع رز').materials.find(m=>m.inventory_item_code==='1601001').catalog_name,'دجاج حجم 1100 جرام');
 assert.equal(formIncomingMaterials('المضغوط').find(m=>m.inventory_item_code==='1604045').catalog_name,'أرز الديوان 4*10كجم');
 assert.deepEqual(warehouseMaterial('دجاج حجم 1100 جرام','حبة',8),{key:'chicken',quantity:8});
});
test('historic alias and exact catalogue name aggregate under one model identity; blank balance is not consumed',()=>{
 const dept='المضغوط',date='2026-12-29';
 function normalize(d,name,q,u){const c=canonicalFormMaterial(name,u,q,d);const scale=c.unit==='كيلو'?1000:1,unit=scale!==1?'جرام':c.unit;return {key:d+'|'+c.name+'|'+unit,department:d,name:c.name,unit,amount:c.quantity*scale};}
 const issues=[
  {department:dept,issue_date:date,material_name:'رز الديوان',unit:'كيلو',gross_issued_quantity:10,remaining_quantity:2},
  {department:dept,issue_date:date,material_name:'دجاج حجم 1100 جرام',unit:'حبة',gross_issued_quantity:8,remaining_quantity:null}
 ];
 const rows=departmentActualUsage(issues,[],date,date,normalize);
 const rice=rows.find(r=>r.material_name==='أرز الديوان 4*10كجم');
 const bird=rows.find(r=>r.material_name==='دجاج');
 assert.equal(rice.new_quantity,10000);assert.equal(rice.issued_quantity,8000);
 assert.equal(bird.new_quantity,8);assert.equal(bird.issued_quantity,0);assert.equal(bird.unclosed,true);
});
test('renamed catalogue material retains historical internal identity without altering standards',async()=>{
 const {setMaterialCatalog}=await import('../src/model-material-identity.js');
 try{
  setMaterialCatalog([{item_code:'1601001',name:'دجاج رسمي جديد',warehouse_aliases:['دجاج مخزن']}]);
  assert.equal(modelMaterialName('الشوايه','دجاج'),'دجاج رسمي جديد');
  assert.equal(modelMaterialKey('الشوايه','دجاج رسمي جديد'),'دجاج');
  assert.equal(modelMaterialIdentity('الشوايه','دجاج مخزن').code,'1601001');
  assert.equal(modelMaterialIdentity('المطبق','دجاج مخزن'),null);
 }finally{setMaterialCatalog([])}
});

test('new warehouse department links unify opening balances and approved issues by item code',async()=>{
 const {setMaterialCatalog}=await import('../src/model-material-identity.js');
 const dept='المضغوط',name='قرفه مواصير',date='2027-01-01';
 try{
  const row={item_code:'1610006',name,warehouse_aliases:['قرفة مواصير'],warehouse_links:[{department:dept,material_name:name,unit:'جرام',factor:1}]};
  assert.equal(setMaterialCatalog([row]),true);
  assert.equal(modelMaterialIdentity(dept,name).code,'1610006');
  assert.equal(modelMaterialIdentity(dept,'قرفة مواصير','1610006').department,dept);
  assert.equal(modelMaterialIdentity('المطبق',name),null);
  const normalize=(d,n,q,u,code)=>{
   const internal=modelMaterialKey(d,n,code),ref=modelMaterialIdentity(d,internal,code);
   return {key:d+'|'+(ref?.code||internal)+'|'+u,department:d,name:internal,unit:u,amount:Number(q)};
  };
  const rows=departmentActualUsage([{department:dept,issue_date:date,material_name:name,inventory_item_code:'1610006',unit:'جرام',entered_gross_quantity:100,remaining_quantity:80}],
   [{department:dept,balance_date:'2026-12-31',material_name:name,unit:'جرام',quantity:50}],date,date,normalize);
  assert.equal(rows.length,1);
  assert.equal(rows[0].opening_quantity,50);
  assert.equal(rows[0].new_quantity,100);
  assert.equal(rows[0].remaining_quantity,80);
  assert.equal(rows[0].issued_quantity,70);
  assert.equal(normalize(dept,rows[0].material_name,0,'جرام').key,normalize(dept,name,0,'جرام','1610006').key);
  assert.equal(setMaterialCatalog([{...row,warehouse_links:[]}]),true);
  assert.equal(modelMaterialIdentity(dept,name),null);
 }finally{setMaterialCatalog([])}
});
