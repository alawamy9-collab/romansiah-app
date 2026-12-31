// Daily summary is a read-only view of approved source invoices. Preserve the
// recorded unit price and exact line total; never blend different sale prices.
export const adenToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Aden',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const nameKey=value=>String(value??'').normalize('NFC').trim().replace(/\s+/g,' ');
const number=value=>Number.isFinite(Number(value))?Number(value):0;
const scale=(value,precision)=>Math.round(number(value)*precision);
export function selectDailyInvoices(invoices,date,scope='pending'){
 return invoices.filter(i=>i.status==='printed'&&i.issue_date===date&&(scope==='all'||(scope==='entered'?i.entered:!i.entered)));
}
export function summarizeDailyInvoices(invoices){
 const items=new Map(),seen=new Set();let headerCents=0,invoiceCount=0;
 for(const invoice of invoices){
  if(invoice.id&&seen.has(invoice.id))continue;
  if(invoice.id)seen.add(invoice.id);
  invoiceCount++;headerCents+=scale(invoice.total,100);
  for(const line of invoice.invoice_items||[]){
   const name=nameKey(line.item_name)||'صنف غير مسمى',unit=nameKey(line.unit),price=scale(line.unit_price,10000);
   const key=JSON.stringify([name,unit,price]);
   const item=items.get(key)||{key,name,unit,unitPrice:price/10000,quantityScaled:0,totalCents:0};
   item.quantityScaled+=scale(line.quantity,1000000);
   item.totalCents+=scale(line.line_total??(number(line.quantity)*number(line.unit_price)),100);
   items.set(key,item);
  }
 }
 const rows=[...items.values()].sort((a,b)=>a.name.localeCompare(b.name,'ar')||a.unit.localeCompare(b.unit,'ar')||a.unitPrice-b.unitPrice).map(({quantityScaled,totalCents,...row})=>({...row,quantity:quantityScaled/1000000,total:totalCents/100}));
 return {rows,invoiceCount,total:[...items.values()].reduce((n,r)=>n+r.totalCents,0)/100,invoiceTotal:headerCents/100};
}
