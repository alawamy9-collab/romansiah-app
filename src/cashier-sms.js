import {cashFields,settlementStatus} from './cashier-reconciliation-core.js';
export function cashierSmsText(r){
 const money=x=>Number(x||0).toLocaleString('en-US',{maximumFractionDigits:2});
 // Deliberately omit the sales field and never interpolate arbitrary row keys.
 return ['مطاعم الرومانسية','الكاشير: '+r.cashier_name,'التاريخ: '+r.reconciliation_date,'رقم المطابقة: '+(r.reconciliation_number??'غير متاح'),...cashFields.map(([key,label])=>label+': '+money(r.amounts?.[key])),...(r.extras||[]).map(x=>x.description+': '+money(x.amount)),'إجمالي المبالغ: '+money(r.total_credits),'العجز: '+money(Math.max(0,-Number(r.difference))),'الزيادة: '+money(Math.max(0,Number(r.difference))),'الحالة: '+settlementStatus(Number(r.difference))].join('\n')
}
