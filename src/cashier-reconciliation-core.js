export const cashFields=[['cash','فلوس نقداً'],['jeeb','فلوس محفظة جيب'],['jawali','فلوس محفظة جوالي'],['flousak','فلوس محفظة فلوسك'],['haseb','فلوس محفظة حاسب'],['onecash','فلوس محفظة ون كاش'],['returns','إجمالي فواتير مردود المبيعات']];
export const blankAmounts=()=>Object.fromEntries(cashFields.map(([key])=>[key,'']));
export function parseMoney(value){
 const text=String(value??'').trim().replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[,٬]/g,'').replace(/٫/g,'.');
 if(!text)return 0;
 if(!/^\d+(\.\d{1,2})?$/.test(text))throw Error('أدخل مبلغاً صحيحاً لا يقل عن صفر (منزلتان عشريتان بحد أقصى)');
 const number=Number(text);
 if(!Number.isFinite(number)||number>9999999999.99)throw Error('المبلغ أكبر من الحد المسموح');
 return number;
}
export function calculateSettlement(sales,values,extraRows){
 const due=parseMoney(sales),amounts=Object.fromEntries(cashFields.map(([k])=>[k,parseMoney(values[k])]));
 const extras=extraRows.filter(x=>String(x.description||'').trim()||String(x.amount??'').trim()).map(x=>{
  if(!String(x.description||'').trim()||!String(x.amount??'').trim())throw Error('أكمل البيان والمبلغ في كل بند إضافي');
  return {description:x.description.trim(),amount:parseMoney(x.amount)};
 });
 const cents=x=>Math.round(x*100);
 const total=(Object.values(amounts).reduce((n,x)=>n+cents(x),0)+extras.reduce((n,x)=>n+cents(x.amount),0));
 if(total>999999999999)throw Error('إجمالي المبالغ أكبر من الحد المسموح');
 return {sales:due,amounts,extras,total:total/100,difference:(total-cents(due))/100};
}
export const settlementStatus=n=>n===0?'مطابقة':n<0?'عجز':'زيادة';
