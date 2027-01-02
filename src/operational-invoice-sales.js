import {buildPasteCatalog,matchSalesPaste,salesPasteKey,isServiceSalesGroup} from './sales-paste.js';
import {SALE_DEPARTMENTS} from './pos-sales.js';
import {departmentReportName} from './manufacturing-departments.js';
import {fetchManufacturingPeriodRows} from './manufacturing-period.js';

export const isRecordedSale=s=>s.source_kind==='manual'||s.source_kind==='invoice';
export function fetchOperationalInvoiceSales(supabase,branch,period){
 return fetchManufacturingPeriodRows(()=>supabase.from('manufacturing_operational_invoice_sales').select('id,sale_date,invoice_id,invoice_type,product_name,quantity,unit,category').eq('branch_id',branch),'sale_date',period);
}
const groupAliases={'المشويات':'الشوايه','المشكلات':'المشكلات والملوخية','العصائر الرئيسيه':'العصائر'};
function invoiceDepartment(category,name){
 const g=salesPasteKey(category),n=salesPasteKey(name);
 if(g==='الارز'||g==='الرز')return n.includes('مضغوط')?'المضغوط':n.includes('ابيض')?'الرز الأبيض':'';
 return groupAliases[g]||departmentReportName(category||'');
}
// Each invoice item is a distinct sale, not an upsert into the pasted POS totals.
// Preserve physical serving counts independently from converted standard quantities.
export function operationalInvoiceSales(lines,recipes){
 const catalog=buildPasteCatalog(SALE_DEPARTMENTS,recipes),out=[],seen=new Set();
 for(const line of lines){
  const q=Number(line.quantity);if(!line.id||seen.has(line.id)||!Number.isFinite(q)||q<=0)continue;seen.add(line.id);
  const department=invoiceDepartment(line.category,line.product_name);
  const row={id:line.id,department,name:line.product_name,unit:line.unit,quantity:q};
  const match=matchSalesPaste([row],catalog)[0];
  const service=isServiceSalesGroup(line.category);
  // No guess based merely on similarity (e.g. juice flavors or unrelated sandwiches).
  const selected=!service&&!match.error&&match.selected&&['exact','alias','portion','format'].includes(match.matchType)?match.selected:null;
  const converted=selected?match.standardQuantity:q;
  out.push({id:'invoice-line:'+line.id,source_invoice_id:line.invoice_id,invoice_type:line.invoice_type,sale_date:line.sale_date,
   department:selected?.department||department||'غير مصنف',product_name:selected?.product_name||line.product_name,
   quantity:converted,unit:selected?.unit||line.unit,source_kind:'invoice',physical_quantity:q,
   invoice_unmatched:!selected&&!service,is_service:service});
 }
 return out;
}
