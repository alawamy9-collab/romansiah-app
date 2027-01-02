import {salesPasteKey,isServiceSalesGroup} from './sales-paste.js';
import {departmentNames,departmentStorageName,departmentProductName} from './manufacturing-departments.js';
import {isFalafelDepartment,falafelProductKey} from './manufacturing-standards.js';

export const isServiceSale=row=>row.is_service===true||isServiceSalesGroup(row.group_key||row.group_name);
export const posSalesStatus=row=>isServiceSale(row)?'سلعة خدمية — لا تتطلب معياراً':row.has_standard?'له معيار استهلاك':'ليس له معايير استهلاك';
export const SALE_DEPARTMENTS=['المضغوط','الرز الأبيض','المشكلات والملوخية','الطعميه','الفلافل','المطبق','الشوايه','الشاورما','المشروبات الساخنه','الكاونتر','المقبلات','العصائر','المشروبات البارده','البروست','المحروقات','الإضافات والنكهات','الخبز'];
const nameKey=(department,name)=>salesPasteKey(isFalafelDepartment(department)?falafelProductKey(name):departmentProductName(department,name));
const sumKnown=(a,b)=>a===null||b===null?null:a+b;
const finite=n=>n===null||Number.isFinite(n)&&n>=0;
export function buildPosImport(matched,existing,scope,date){
 const grouped=new Map();
 for(const r of matched){
  if(r.error||(!r.selected&&!r.newItem))throw Error('راجع جميع الأسطر قبل الحفظ');
  const group=r.department||r.selected?.department||scope,item=isServiceSalesGroup(group)?null:r.selected;
  if(!group||!r.name||!date)throw Error('حدد مجموعة الصنف والتاريخ');
  const unit=r.sourceUnit||r.unit||item?.unit||'غير محدد';
  const groupKey=salesPasteKey(group),itemKey=salesPasteKey(r.name),unitKey=salesPasteKey(unit);
  if(![r.quantity,r.grossQuantity,r.returnedQuantity,r.unitPrice,r.lineTotal].every(finite))throw Error('قيمة عددية غير صحيحة');
  const key=JSON.stringify([groupKey,itemKey,unitKey]);
  let mappedDepartment=null,mappedProduct=null,mappedUnit=null,mappedQuantity=null;
  if(item){
   const old=existing.filter(x=>x.source_kind==='manual'&&x.sale_date===date&&departmentNames(item.department).includes(x.department)&&nameKey(item.department,x.product_name)===nameKey(item.department,item.product_name));
   if(old.length>1)throw Error('يوجد أكثر من سجل سابق للصنف '+item.product_name+'؛ راجع البيان أولاً');
   mappedDepartment=old[0]?.department||departmentStorageName(item.department);mappedProduct=old[0]?.product_name||item.product_name;mappedUnit=item.unit||'غير محدد';mappedQuantity=r.standardQuantity??r.quantity;
   if(!Number.isFinite(mappedQuantity)||mappedQuantity<0)throw Error('كمية معيار غير صحيحة');
  }
  const detail={product_name:r.name,unit,actual_quantity:r.quantity,gross_quantity:r.grossQuantity,returned_quantity:r.returnedQuantity,unit_price:r.unitPrice,line_total:r.lineTotal};
  const row={group_key:groupKey,item_key:itemKey,unit_key:unitKey,group_name:group,product_name:r.name,unit,actual_quantity:r.quantity,gross_quantity:r.grossQuantity,returned_quantity:r.returnedQuantity,unit_price:r.unitPrice,line_total:r.lineTotal,has_standard:!!item?.has_standard,mapped_department:mappedDepartment,mapped_product:mappedProduct,mapped_unit:mappedUnit,mapped_quantity:mappedQuantity,details:[detail]};
  const prior=grouped.get(key);
  if(!prior){grouped.set(key,row);continue;}
  if(prior.mapped_department!==row.mapped_department||prior.mapped_product!==row.mapped_product||prior.mapped_unit!==row.mapped_unit)throw Error('مطابقات متعددة للصنف نفسه؛ راجع الأسطر المكررة');
  prior.actual_quantity+=row.actual_quantity;prior.gross_quantity=sumKnown(prior.gross_quantity,row.gross_quantity);prior.returned_quantity=sumKnown(prior.returned_quantity,row.returned_quantity);prior.line_total=sumKnown(prior.line_total,row.line_total);prior.mapped_quantity=sumKnown(prior.mapped_quantity,row.mapped_quantity);if(prior.unit_price!==row.unit_price)prior.unit_price=null;prior.details.push(detail);
 }
 return [...grouped.values()];
}
export const summarizePos=rows=>{
 const totals={actual:0,revenue:0,unknownPrice:0,missingStandard:0,serviceCount:0,groups:new Map()};
 for(const row of rows){
  const q=Number(row.actual_quantity)||0;
  const details=row.details?.length?row.details:[row],priced=details.filter(d=>d.line_total!==null&&d.line_total!==undefined);
  const amount=priced.reduce((n,d)=>n+Number(d.line_total),0),incomplete=priced.length!==details.length;
  const group=totals.groups.get(row.group_name)||{name:row.group_name,quantity:0,revenue:0,unknownPrice:0,count:0};
  totals.actual+=q;group.quantity+=q;group.count++;
  if(incomplete){totals.unknownPrice++;group.unknownPrice++;}totals.revenue+=amount;group.revenue+=amount;
  if(isServiceSale(row))totals.serviceCount++;else if(!row.has_standard)totals.missingStandard++;
  totals.groups.set(row.group_name,group);
 }
 return {...totals,groups:[...totals.groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'ar'))};
};
