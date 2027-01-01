// Business date is calculated in the restaurant's timezone, independent of the device.
export function invoiceCreationToday(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Aden',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const values=Object.fromEntries(parts.map(p=>[p.type,p.value]));
 return values.year+'-'+values.month+'-'+values.day;
}
export const canChooseInvoiceDate=role=>String(role||'').trim().toLowerCase()==='owner';
export function invoiceCreationDate(role,selected,now=new Date()){
 const today=invoiceCreationToday(now);
 if(!canChooseInvoiceDate(role))return today;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(selected||'')||selected>today)throw new Error('اختر تاريخ فاتورة صحيحاً لا يتجاوز اليوم');
 return selected;
}
