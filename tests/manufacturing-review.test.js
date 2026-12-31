import test from 'node:test';
import assert from 'node:assert/strict';
import {manufacturingForms,baseManufacturingForms,importedFormRecipe,applyManufacturingFormReviews} from '../src/manufacturing-form-catalog.js';
import {correctedDepartmentRecipes} from '../src/manufacturing-departments.js';
import {getFalafelStandard} from '../src/manufacturing-standards.js';
import {reviewCopy,confirmReviewMaterial,reviewApproval,reviewIssueCount,newReviewTemplate,reviewGraphHasCycle} from '../src/manufacturing-review-core.js';
const material=(r,name)=>r.materials.find(m=>m.material_name===name);
const base=name=>reviewCopy(baseManufacturingForms.find(f=>f.product_name===name&&!f.duplicate));
test('drafts never change consumption; approved models replace the precise source standard and retain original',()=>{
 const f=base('شاي حليب'),original=material(importedFormRecipe(f.department,f.product_name),'سكر').standard_quantity;
 try{
  f.rows.find(r=>r[4]==='سكر')[5]=7.1256;
  assert.ok(reviewApproval(f,manufacturingForms).errors.length>0);
  const zero=f.rows.findIndex(r=>Number(r[5])===0);
  f.rows[zero]=confirmReviewMaterial(f.rows[zero],[],manufacturingForms).row;
  const result=reviewApproval(f,manufacturingForms);assert.deepEqual(result.errors,[]);
  applyManufacturingFormReviews([{form_key:f.file,draft:result.model,approved:null}]);
  assert.equal(material(importedFormRecipe(f.department,f.product_name),'سكر').standard_quantity,original);
  applyManufacturingFormReviews([{form_key:f.file,draft:result.model,approved:result.model}]);
  assert.equal(material(importedFormRecipe(f.department,f.product_name),'سكر').standard_quantity,7.1256);
  assert.equal(material(correctedDepartmentRecipes().find(r=>r.product_name===f.product_name),'سكر').standard_quantity,7.1256);
  assert.equal(baseManufacturingForms.find(x=>x.file===f.file).rows.find(r=>r[4]==='سكر')[5],original);
  assert.equal(reviewIssueCount(manufacturingForms.find(x=>x.file===f.file),manufacturingForms),0);
  // Saving another draft after approval does not replace the previous approved quantity.
  const draft=reviewCopy(f);draft.rows.find(r=>r[4]==='سكر')[5]=99;
  applyManufacturingFormReviews([{form_key:f.file,draft,approved:result.model}]);
  assert.equal(material(importedFormRecipe(f.department,f.product_name),'سكر').standard_quantity,7.1256);
 }finally{applyManufacturingFormReviews([]);}
});
test('one approved blend yield unlocks every dependent model without changing its printed quantities',()=>{
 const blend=base('خلطة الشبس');
 try{
  assert.ok(!material(importedFormRecipe('الإضافات والنكهات','نفر شبس ابو500'),'بطاط'));
  blend.output_quantity=800;const r=reviewApproval(blend,manufacturingForms);assert.deepEqual(r.errors,[]);
  applyManufacturingFormReviews([{form_key:blend.file,draft:r.model,approved:r.model}]);
  const chips=importedFormRecipe('الإضافات والنكهات','نفر شبس ابو500');
  assert.equal(material(chips,'بطاط'),undefined);
  assert.equal(material(chips,'خلطة الشبس').standard_quantity,700);
  assert.equal(material(chips,'خلطة الشبس').manufactured_output,true);
  assert.ok(material(importedFormRecipe('الطعميه','خلطة الشبس'),'بطاط').standard_quantity>0);
  assert.ok(!chips.form_review.some(x=>x.name==='خلطة الشبس'));
 }finally{applyManufacturingFormReviews([]);}
});
test('raw material review rejects missing conversion and normalizes the known package size, and validates zero separately',()=>{
 const f=base('شاي حليب'),row=[...f.rows[2]],item={item_code:'1604068',name:row[4],small_unit:'جرام',large_unit:'علبة',conversion_factor:170};
 row[5]='٠٫٢';row[6]='علبة';row[9]='تعديل غير مؤكد';
 const confirmed=confirmReviewMaterial(row,[item],manufacturingForms);
 assert.equal(confirmed.row[5],34);assert.equal(confirmed.row[6],'جرام');assert.equal(confirmed.row[9],'');
 row[6]='حبة';assert.ok(confirmReviewMaterial(row,[item],manufacturingForms).error);
 row[5]='';assert.ok(confirmReviewMaterial(row,[item],manufacturingForms).error);
});
test('new model, falafel calculation refresh, and cycle protection',()=>{
 const f=base('طعمية');
 try{
  for(const r of f.rows){if(r[9]){r[5]=0;r[9]='';}}
  f.rows.find(r=>r[4]==='دال')[5]=4;const r=reviewApproval(f,manufacturingForms);assert.deepEqual(r.errors,[]);
  applyManufacturingFormReviews([{form_key:f.file,draft:r.model,approved:r.model}]);
  assert.equal(material(getFalafelStandard({department:'الفلافل',product_name:'طعمية (حبة)'}),'طعمية').standard_quantity,1);
  assert.equal(material(importedFormRecipe('الطعميه','طعمية'),'دال').standard_quantity,4);
  const a=newReviewTemplate('البروست','خلطة أ','جرام',true),b=newReviewTemplate('البروست','خلطة ب','جرام',true);
  a.output_quantity=b.output_quantity=1;a.rows=[['',1,'جرام','','خلطة ب',1,'جرام','البروست',null,'','intermediate']];b.rows=[['',1,'جرام','','خلطة أ',1,'جرام','البروست',null,'','intermediate']];
  assert.equal(reviewGraphHasCycle(a,[b]),true);assert.ok(reviewApproval(a,[b]).errors.some(x=>x.includes('نفسه')));
 }finally{applyManufacturingFormReviews([]);}
});
