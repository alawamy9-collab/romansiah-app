import {formKey,effectiveFormRowReason,baseManufacturingForms} from './manufacturing-form-catalog.js';
export const reviewCopy=value=>JSON.parse(JSON.stringify(value));
export const reviewNumber=value=>{
 if(value===null||value===undefined||String(value).trim()==='')return null;
 const s=String(value).trim().replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/٫/g,'.');
 if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))return null;
 const n=Number(s);return Number.isFinite(n)&&n>=0?n:null;
};
export const reviewUnitKey=value=>{
 const n=formKey(value);
 if(['جرام','غرام','جم','g'].includes(n))return 'جرام';
 if(['كيلو','كيلوا','كجم','كغ','kg'].includes(n))return 'كيلو';
 if(['حبه','قطعه','عدد'].includes(n))return 'حبه';
 return n;
};
export const catalogUnit=item=>item?.small_unit||item?.unit||item?.warehouse_issue_unit||'';
export const reviewMaterialsUnits=item=>[...new Set([catalogUnit(item),item?.large_unit].filter(Boolean))];
export const reviewFormIdentity=f=>formKey(f.department)+'¦'+formKey(f.product_name);
export function newReviewTemplate(department,product_name,output_unit='',batch=false){
 return {file:'review:'+department+'¦'+product_name,department,product_name,output_quantity:null,output_unit,batch,duplicate:false,rows:[]};
}
export const reviewBlendTemplates=[
 newReviewTemplate('البروست','خلطة الثوم','جرام',true),
 newReviewTemplate('البروست','خلطة الصوص','جرام',true)
];
export const blankReviewMaterial=department=>['',null,'','', '',null,'',department,null,'مادة غير مؤكدة','raw',null,null];
export function selectReviewItem(row,item){
 const next=[...row];next[4]=String(row[8])===String(item.item_code)&&row[4]?row[4]:item.name;next[6]=catalogUnit(item);next[8]=String(item.item_code);next[9]='راجع كمية المادة ووحدتها ثم أكدها';next[10]='raw';return next;
}
export function confirmReviewMaterial(row,items,available){
 const next=[...row],quantity=reviewNumber(row[5]);
 if(quantity===null)return {error:'أدخل كمية رقمية غير سالبة'};
 if(quantity===0){next[5]=0;next[9]='';return {row:next};}
 if(!String(row[4]||'').trim()||!String(row[6]||'').trim()||!String(row[7]||'').trim())return {error:'حدد المادة والوحدة وقسم الصرف'};
 if(row[10]==='intermediate'){
  const child=available.find(f=>!f.duplicate&&reviewFormIdentity(f)===reviewFormIdentity({department:row[7],product_name:row[4]}));
  if(!child||!(Number(child.output_quantity)>0))return {error:'اعتمد نموذج المكون الوسيط وناتجه أولاً'};
  if(reviewUnitKey(row[6])!==reviewUnitKey(child.output_unit))return {error:'وحدة المكون يجب أن تكون '+child.output_unit};
  next[6]=child.output_unit;next[8]=null;
 }else{
  const item=items.find(i=>String(i.item_code)===String(row[8]));
  if(!item&&row[4]!=='خبز عيش')return {error:'اربط المادة بصنف فعّال من دليل المواد'};
  if(item){
   const base=catalogUnit(item),u=reviewUnitKey(row[6]),b=reviewUnitKey(base);
   if(u!==b){
    if(item.large_unit&&u===reviewUnitKey(item.large_unit)&&Number(item.conversion_factor)>0){next[5]=quantity*Number(item.conversion_factor);}
    else if(u==='كيلو'&&b==='جرام')next[5]=quantity*1000;
    else if(u==='جرام'&&b==='كيلو')next[5]=quantity/1000;
    else return {error:'الوحدة لا تطابق دليل المواد؛ اختر '+base+' أو وحدة كبرى ذات معامل تحويل'};
   }
   next[6]=base;next[4]=row[4]||item.name;next[8]=String(item.item_code);
  }
 }
 if(typeof next[5]!=='number'||next[5]===row[5])next[5]=quantity;
 next[9]='';return {row:next};
}
export function reviewGraphHasCycle(form,available){
 const table=new Map(available.filter(f=>!f.duplicate).map(f=>[reviewFormIdentity(f),f]));table.set(reviewFormIdentity(form),form);
 const active=new Set(),done=new Set();
 function visit(f){
  const k=reviewFormIdentity(f);if(active.has(k))return true;if(done.has(k))return false;active.add(k);
  for(const r of f.rows||[])if(r[10]==='intermediate'&&Number(r[5])>0){const child=table.get(reviewFormIdentity({department:r[7],product_name:r[4]}));if(child&&visit(child))return true;}
  active.delete(k);done.add(k);return false;
 }
 return visit(form);
}
export function reviewApproval(form,available){
 const result=reviewCopy(form),out=reviewNumber(result.output_quantity),errors=[];
 if(out===null||out<=0||!String(result.output_unit||'').trim())errors.push('أدخل الناتج الفعلي للنموذج ووحدته');
 result.output_quantity=out;
 const all=available.filter(f=>f.file!==form.file).concat(result);
 let positive=0;
 result.rows=result.rows.map((r,i)=>{
  const row=[...r],q=reviewNumber(row[5]),issue=effectiveFormRowReason(row,all);
  if(q===null||issue)errors.push('سطر '+(i+1)+': '+(issue||'الكمية غير محددة'));
  else if(q>0){
   positive++;
   if(!String(row[4]||'').trim()||!String(row[6]||'').trim()||!String(row[7]||'').trim()||!['raw','intermediate'].includes(row[10]))errors.push('سطر '+(i+1)+': المادة أو الوحدة أو القسم غير محدد');
   if(row[10]==='raw'&&!row[8]&&row[4]!=='خبز عيش')errors.push('سطر '+(i+1)+': المادة غير مرتبطة بالدليل');
  }
  row[5]=q;row[9]=issue;return row;
 });
 if(!positive)errors.push('يجب أن يحتوي النموذج على مادة واحدة على الأقل بكمية موجبة');
 if(result.rows.length>150)errors.push('الحد الأقصى 150 مادة للنموذج');
 if(reviewGraphHasCycle(result,all))errors.push('لا يمكن اعتماد نموذج يعتمد على نفسه بصورة مباشرة أو غير مباشرة');
 return {model:result,errors};
}
export function reviewIssueCount(form,available){
 return (!Number(form.output_quantity)||!form.output_unit?1:0)+(form.rows||[]).filter(r=>!!effectiveFormRowReason(r,available)||reviewNumber(r[5])===null).length;
}
export function sourceMaterialRow(file,i){
 return baseManufacturingForms.find(f=>f.file===file)?.rows?.[i];
}
