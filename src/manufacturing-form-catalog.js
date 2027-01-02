import forms from './manufacturing-form-data.js';
import {formKey} from './form-key.js';
import {modelMaterialIdentity,modelMaterialKey,modelMaterialName} from './model-material-identity.js';
import {applyFuelEggRule} from './fuel-portions.js';
import {applyServingContainerRule} from './serving-containers.js';

// Source row tuple: printed name, printed quantity, printed unit, printed store,
// canonical material, converted quantity, canonical unit, owner department,
// inventory item code, review reason, row kind, printed total, printed unit price.
export const baseManufacturingForms=forms;
export let manufacturingForms=forms;
export {formKey} from './form-key.js';
const key=(department,product)=>formKey(department)+'¦'+formKey(product);
let unique=[],index=new Map();
let producedNames=new Set(),productionInputs=new Set(),directInputs=new Set();
const materialAliases=new Map();
const aliasKey=name=>formKey(name).replace(/[^\p{L}\p{N}]/gu,'');
function rebuildAliases(){
 materialAliases.clear();
for(const f of manufacturingForms)for(const r of f.rows)if(r[8]&&r[10]==='raw')materialAliases.set(aliasKey(r[0]),modelMaterialKey(r[7],r[4],r[8]));
for(const [name,canonical] of [['دجاج حجم 1100 جرام','دجاج'],['الدجاج','دجاج'],['دال اصفر','دال'],['حمص استرالي','حمص'],['خبز عربي','الخبز العربي'],['الخبز العيش','خبز عيش'],['جبنة سالم 1*24*24','الجبن'],['حليب ممتاز صغير','حليب الممتاز علب صغير 48*170 جرام'],['حليب الممتاز علب صغير 48*170 جرام','حليب الممتاز علب صغير 48*170 جرام'],['قلاصات سفري عادي','قلاصات عادي سفري'],['قلاصات كرتوني سفري','قلاصات سفري كرتوني'],['سكر السعيد 25 كيلوا','سكر'],['شاهي الكبوس كبير 20*500 جرام','شاي'],['تونه صغير','تونه راقي صغير 48*100 جرام'],['تونه كبير','تونه الراقي فاخر كبير 160جرام'],['غاز','الغاز']])materialAliases.set(aliasKey(name),canonical);
}
export function canonicalFormMaterial(name,unit,quantity,department='',code=''){
 const resolved=modelMaterialKey(department,name,code);
 const n=materialAliases.get(aliasKey(resolved))||resolved;
 const u=formKey(unit);let amount=Number(quantity)||0;
 if(n==='حليب الممتاز علب صغير 48*170 جرام'&&u==='علبه')return {name:n,unit:'جرام',quantity:amount*170};
 if(n==='تونه راقي صغير 48*100 جرام'&&u==='حبه')return {name:n,unit:'جرام',quantity:amount*100};
 if(n==='قشطة الذواق اليمني 48*155'&&u==='حبه')return {name:n,unit:'جرام',quantity:amount*155};
 if(n==='صلصه راقي شهبين 12*1000جرام'&&u==='علبه')return {name:n,unit:'جرام',quantity:amount*1000};
 // Catalog units approved 2026-12-31. Preserve original historical quantities,
 // convert only where the pack size or an approved serving gives a known ratio.
 if(n==='شطه جلوريا دبات 4*5 لتر'){
  if(u==='دبه')return {name:n,unit:'لتر',quantity:amount*5};
  if(['جرام','غرام','جم','g'].includes(u))return {name:n,unit:'لتر',quantity:amount/1000};
  if(['مل','مليلتر','ml'].includes(u))return {name:n,unit:'لتر',quantity:amount/1000};
  if(['كيلو','كيلوا','كجم','كغ','kg'].includes(u))return {name:n,unit:'لتر',quantity:amount};
 }
 if(n==='كاتشب جالوريا دبات 4*5 كيلوا'&&u==='دبه')return {name:n,unit:'جرام',quantity:amount*5000};
 if(n==='تونه الراقي فاخر كبير 160جرام'&&['جرام','غرام','جم','g'].includes(u))return {name:n,unit:'حبة',quantity:amount/160};
 if(n==='كبده مخزن'){
  if(['جرام','غرام','جم','g'].includes(u))return {name:n,unit:'نفر',quantity:amount/200};
  if(['كيلو','كيلوا','كجم','كغ','kg'].includes(u))return {name:n,unit:'نفر',quantity:amount*5};
 }
 return {name:n,unit:unit==='حبه'?'حبة':unit==='علبه'?'علبة':unit==='شده'?'شدة':unit,quantity:amount};
}
function expand(form,factor=1,ancestors=new Set()){
 const k=key(form.department,form.product_name);
 if(ancestors.has(k))return {materials:[],review:[{name:form.product_name,department:form.department,reason:'ارتباط دائري بين نماذج التصنيع'}]};
 const past=new Set(ancestors).add(k),materials=[],review=[];
 if(!form.output_quantity){return {materials,review:[{name:form.product_name,reason:'الناتج غير محدد'}]};}
 const scale=factor/form.output_quantity;
 for(const r of form.rows){
  const [printedName,printedQuantity,printedUnit,,sourceName,quantity,unit,department,code,,kind,total]=r;const name=kind==='raw'?modelMaterialKey(department,sourceName,code):sourceName;const reason=effectiveFormRowReason(r);
  if(reason||!(quantity>0)){
   if(reason)review.push({name:printedName,quantity:printedQuantity,unit:printedUnit,reason,department});
   continue;
  }
  if(kind==='intermediate'){
   const child=index.get(key(department,name));
   if(!child||!(child.output_quantity>0)||formKey(child.output_unit)!==formKey(unit)){
    review.push({name,quantity,unit,department,reason:'معيار ناتج المكون الوسيط غير مؤكد'});continue;
   }
   // A manufactured batch is a separate inventory output, not a raw ingredient of a customer sale.
   if(child.batch){materials.push({material_name:child.product_name,standard_quantity:quantity*scale,standard_unit:child.output_unit,material_department:department,inventory_item_code:null,manufactured_output:true});continue;}
   const nested=expand(child,quantity*scale,past);materials.push(...nested.materials);review.push(...nested.review);continue;
  }
  materials.push({material_name:name,standard_quantity:quantity*scale,standard_unit:unit,material_department:department,inventory_item_code:code,catalog_name:kind==='raw'?modelMaterialName(department,sourceName,code):name});
 }
 return {materials,review};
}
function mergeMaterials(materials){
 const grouped=new Map();
 for(const m of materials){const k=[m.material_department,m.material_name,m.standard_unit,!!m.manufactured_output].join('¦');const old=grouped.get(k);if(old)old.standard_quantity+=m.standard_quantity;else grouped.set(k,{...m});}
 return [...grouped.values()];
}
function compile(form,department=form.department,product_name=form.product_name){
 const {materials,review}=expand(form);
 const merged=mergeMaterials(materials);
 return applyServingContainerRule(applyFuelEggRule({id:'form-standard-'+formKey(form.department)+'-'+formKey(form.product_name),department,product_name,output_quantity:1,output_unit:form.output_unit,is_active:true,source_form:form.file,form_review:review,materials:merged,manufacturing_recipe_materials:merged}));
}
export let importedFormRecipes=[],modelProductionRecipes=[],modelRecipeCatalog=[],formReviewCount=0;
let importedIndex=new Map(),appliedReviewSignature='';
export const isBatchFormProduct=(department,product)=>unique.some(f=>f.batch&&key(f.department,f.product_name)===key(department,product)&&formKey(product)!=='طعميه');
export function effectiveFormRowReason(row,available=manufacturingForms){
 const reason=row[9]||'';
 if(row[10]!=='intermediate'||!(Number(row[5])>0))return reason;
 if(reason&&reason!=='ناتج الخلطة بحاجة إلى اعتماد'&&reason!=='معيار ناتج المكون الوسيط غير مؤكد')return reason;
 const child=available.find(f=>!f.duplicate&&key(f.department,f.product_name)===key(row[7],row[4]));
 return child&&Number(child.output_quantity)>0&&formKey(child.output_unit)===formKey(row[6])?'':'معيار ناتج المكون الوسيط غير مؤكد';
}
const productionName=name=>{const n=formKey(name);return ['طعميه','الطعميه','طعميه (حبه)'].includes(n)?'طعميه':n;};
const materialRoleKey=(department,name)=>key(department,canonicalFormMaterial(name,'',0).name);
// Inputs dedicated to batches do not belong in the sales variance table. Shared inputs
// cannot be compared until the production-use portion is measured separately.
export function productionReportRole(department,name){
 if(producedNames.has(productionName(name)))return 'output';
 const k=materialRoleKey(department,name);
 return productionInputs.has(k)?(directInputs.has(k)?'shared':'input'):'';
}
function rebuildCatalog(){
 unique=manufacturingForms.filter(f=>!f.duplicate);
 index=new Map(unique.map(f=>[key(f.department,f.product_name),f]));
 rebuildAliases();
 importedFormRecipes=unique.filter(f=>!f.batch).map(f=>compile(f));
 modelProductionRecipes=unique.filter(f=>f.batch&&f.output_quantity>0).map(f=>({...compile(f),batch:true}));
 const taamiya=index.get(key('الطعميه','طعمية'));
 if(taamiya){const output={material_name:taamiya.product_name,standard_quantity:1,standard_unit:taamiya.output_unit,material_department:taamiya.department,inventory_item_code:null,manufactured_output:true};importedFormRecipes.push({...compile(taamiya,'الفلافل','طعمية (حبة)'),form_review:[],materials:[output],manufacturing_recipe_materials:[output]});}
 // Retain the actual production ingredients for production and stock, but not for sales variance.
 producedNames=new Set(unique.filter(f=>f.batch).map(f=>productionName(f.product_name)));
 productionInputs=new Set(modelProductionRecipes.flatMap(r=>r.materials.filter(m=>!m.manufactured_output).map(m=>materialRoleKey(m.material_department||r.department,m.material_name))));
 directInputs=new Set(importedFormRecipes.flatMap(r=>r.materials.filter(m=>!m.manufactured_output).map(m=>materialRoleKey(m.material_department||r.department,m.material_name))));
 modelRecipeCatalog=[...importedFormRecipes,...modelProductionRecipes];
 importedIndex=new Map(modelRecipeCatalog.map(r=>[key(r.department,r.product_name),r]));
 formReviewCount=unique.reduce((sum,f)=>sum+f.rows.filter(r=>effectiveFormRowReason(r)).length,0);
}
export function applyManufacturingFormReviews(records=[]){
 const approved=records.filter(r=>r?.approved&&r.form_key===r.approved.file&&Array.isArray(r.approved.rows)&&Number(r.approved.output_quantity)>0);
 const signature=JSON.stringify(approved.map(r=>[r.form_key,r.approved]).sort((a,b)=>a[0].localeCompare(b[0])));
 if(signature===appliedReviewSignature)return false;
 const byFile=new Map(approved.map(r=>[r.form_key,r.approved]));
 const current=forms.map(f=>{
  const r=byFile.get(f.file);byFile.delete(f.file);
  // PDF identity and source text always stay available in baseManufacturingForms.
  return r&&!f.duplicate?{...f,product_name:f.file==='فلافل أبو 100.pdf'&&formKey(r.product_name)==='فلافل ابو 150'?r.product_name:f.product_name,output_quantity:Number(r.output_quantity),output_unit:r.output_unit,rows:r.rows}:f;
 });
 for(const [file,r] of byFile)if(file.startsWith('review:')&&!current.some(f=>!f.duplicate&&key(f.department,f.product_name)===key(r.department,r.product_name)))current.push({...r,duplicate:false});
 manufacturingForms=current;appliedReviewSignature=signature;rebuildCatalog();return true;
}
rebuildCatalog();
function aliasProduct(dept,name){
 let n=formKey(name);
 if(dept==='المشكلات والملوخية'){
  if(n==='مشكل عادي')return 'مشكل';
  if(n==='مشكل فرن مع الملوخيه')return 'مشكل فرن مع ملوخية';
  if(n==='مشكل عادي مع الملوخيه')return 'مشكل عادي مع ملوخية';
 }
 if(dept==='الفلافل'&&['فلافل ابو 100','فلافل ابو 150'].includes(n))return importedIndex.has(key(dept,'فلافل أبو 150'))?'فلافل أبو 150':'فلافل أبو 100';
 if(dept==='الفلافل'&&['طعمية','طعميه','طعميه (حبه)','الطعميه','طعميه (حبه )'].includes(n))return 'طعمية (حبة)';
 if(dept==='الشاورما'&&n==='صحن شاورما')return 'شاورما';
 if(dept==='المحروقات'){
  if(n==='لحم صغار')return 'نفر – لحم صغار';
  if(n==='شكشوكه')return 'نفر شكشوكة';
 }
 if(dept==='الإضافات والنكهات'&&/^(شبس|شيبس)/.test(n))return 'نفر '+name;
 return name;
}
export function importedFormRecipe(department,product){
 return importedIndex.get(key(department,aliasProduct(department,product)));
}
// Keep unmatched product names available for sale, but never keep their old ingredients.
export function withoutLegacyStandard(r){
 if(r.source_form)return r;
 return {...r,output_quantity:1,materials:[],manufacturing_recipe_materials:[],missing_model:true};
}
export function mergeFormRecipes(recipes,department=''){
 const result=new Map(recipes.map(r=>[key(r.department,r.product_name),withoutLegacyStandard(r)]));
 for(const r of modelRecipeCatalog){
  if(department&&r.department!==department&&!(department==='الشوايه'&&r.department==='الرز الأبيض'))continue;
  const k=key(r.department,r.product_name);const old=result.get(k);
  result.set(k,{...old,...r,id:old?.id||r.id,product_name:r.product_name==='شاورما عربي ابو 500'?'شاورما عربي أبو 500':r.product_name,missing_model:false});
 }
 return [...result.values()];
}
export function formIncomingMaterials(department){
 const map=new Map();
 for(const f of unique)for(const r of f.rows){
  if(r[7]!==department||r[10]!=='raw'||!r[8])continue;
  const issue=effectiveFormRowReason(r);if(issue&&issue!=='كمية صفرية'&&issue!=='كمية صفرية مطبوعة')continue;
  const {name,unit}=canonicalFormMaterial(r[4],r[6],r[5],department,r[8]);
  if(name==='خبز عيش'){map.set(name,{item_name:name,unit:'كيس',printed_name:r[0],catalog_name:modelMaterialName(department,r[4],r[8]),inventory_item_code:r[8]});continue;}
  if(!map.has(name))map.set(name,{item_name:name,unit,printed_name:r[0],catalog_name:modelMaterialName(department,r[4],r[8]),inventory_item_code:r[8]});
 }
 return [...map.values()];
}
export const isFormRecipe=r=>!!r?.source_form;
