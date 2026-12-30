import {departmentReportName,departmentNames,departmentStorageName,departmentProductName,correctedDepartmentRecipes,isAddonsDepartment,isColdDrinksDepartment,flavorAddonSales,coldDrinksSales} from './manufacturing-departments.js';
import {isFalafelDepartment,falafelRecipeCatalog,falafelProductKey} from './manufacturing-standards.js';

const digits=s=>String(s??'').replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c));
export const salesPasteKey=s=>digits(s).normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640\u200e\u200f]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/\s+/g,' ').trim().toLowerCase();
function nameKey(dept,name){
 return salesPasteKey(isFalafelDepartment(dept)?falafelProductKey(name):departmentProductName(dept,name));
}
export function departmentSalesCatalog(department,recipes=[]){
 const rows=recipes.filter(r=>r.is_active!==false&&departmentNames(department).includes(r.department));
 const ready=isFalafelDepartment(department)?falafelRecipeCatalog(rows):department==='الخبز'?[{id:'bread-sales-item',department,product_name:'خبز عيش',output_quantity:1,output_unit:'كيس',is_active:true}]:department==='الكاونتر'?[{id:'counter-yogurt-sales-item',department,product_name:'زبادي صغير',output_quantity:1,output_unit:'حبة',is_active:true}]:isAddonsDepartment(department)?flavorAddonSales:isColdDrinksDepartment(department)?coldDrinksSales:rows;
 return correctedDepartmentRecipes(ready,department);
}
export function buildPasteCatalog(departments,recipes){
 return departments.flatMap(department=>departmentSalesCatalog(department,recipes).map(r=>({department,product_name:r.product_name,unit:r.output_unit||''})));
}
const quantityValue=s=>{
 const v=digits(s).trim().replace(/٬/g,'').replace(/٫/g,'.').replace(/^(\d+),(\d{1,2})$/,'$1.$2').replace(/,(?=\d{3}(?:[,.]|$))/g,'');
 return /^\d+(?:\.\d+)?$/.test(v)&&Number.isFinite(Number(v))&&Number(v)>0?Number(v):null;
};
const nameHeaders=['الصنف','اسم الصنف','اسم المنتج','المنتج','البيان','item','item name','product','product name'].map(salesPasteKey);
const qtyHeaders=['الكمية','كمية البيع','كمية المبيعات','الكمية المباعة','عدد','العدد','المبيعات','quantity','qty','sales quantity'].map(salesPasteKey);
const deptHeaders=['القسم','اسم القسم','department'].map(salesPasteKey);
const splitLine=line=>{
 if(line.includes('\t'))return line.split('\t').map(s=>s.trim());
 if(/[;؛|]/.test(line))return line.split(/[;؛|]/).map(s=>s.trim());
 if(/[,،]/.test(line))return line.split(/[,،]/).map(s=>s.trim());
 return line.trim().split(/\s{2,}/);
};
const unquote=s=>String(s??'').trim().replace(/^"(.*)"$/,'$1').replace(/""/g,'"');
export function parseSalesPaste(text){
 let header=null;const results=[];
 for(const [index,raw] of String(text??'').split(/\r?\n/).entries()){
  const line=raw.trim();if(!line)continue;
  let columns=splitLine(line).map(unquote);
  const keys=columns.map(salesPasteKey),n=keys.findIndex(k=>nameHeaders.includes(k)),q=keys.findIndex(k=>qtyHeaders.includes(k));
  if(n>=0&&q>=0){header={n,q,d:keys.findIndex(k=>deptHeaders.includes(k))};continue;}
  let name='',amount='',department='';
  if(header){name=columns[header.n]||'';amount=columns[header.q]||'';department=columns[header.d]||'';}
  else if(columns.length===2){[name,amount]=columns;if(quantityValue(name)!==null&&quantityValue(amount)===null)[name,amount]=[amount,name];}
  else if(columns.length===3){[department,name,amount]=columns;}
  else if(columns.length===1){const match=line.match(/^(.*?)\s+([\d٠-٩۰-۹.,٫٬]+)$/);if(match){name=match[1];amount=match[2];}else name=line;}
  else name=line;
  const quantity=quantityValue(amount);
  results.push({id:index+1,name,quantity,department,error:!name||quantity===null?'أدخل اسم الصنف وكمية صحيحة أكبر من صفر':''});
 }
 return results;
}
export function matchSalesPaste(rows,catalog,scope='',choices={}){
 return rows.map(row=>{
  const dept=row.department&&catalog.find(c=>departmentNames(c.department).some(d=>salesPasteKey(d)===salesPasteKey(row.department)))?.department;
  const candidates=catalog.filter(c=>(!scope||c.department===scope)&&(!row.department||c.department===dept)&&nameKey(c.department,c.product_name)===nameKey(c.department,row.name));
  const unique=[...new Map(candidates.map(c=>[c.department+'\0'+c.product_name,c])).values()];
  const selected=unique.length===1?unique[0]:unique.find(c=>c.department+'\0'+c.product_name===choices[row.id]);
  return {...row,candidates:unique,selected,error:row.error||(selected?'':unique.length?'حدد الصنف والقسم الصحيح':'الصنف غير موجود في قائمة المبيعات المحددة')};
 });
}
export function salesPastePayload(matched,existing,profile,date){
 const grouped=new Map();
 for(const row of matched){
  if(row.error||!row.selected)throw Error('راجع جميع الأسطر قبل الحفظ');
  const item=row.selected,key=item.department+'\0'+item.product_name;
  const current=grouped.get(key);
  if(current){current.quantity+=row.quantity;continue;}
  const old=existing.filter(x=>x.source_kind==='manual'&&x.sale_date===date&&departmentNames(item.department).includes(x.department)&&nameKey(item.department,x.product_name)===nameKey(item.department,item.product_name));
  if(old.length>1)throw Error('يوجد أكثر من سجل سابق للصنف '+item.product_name+' في '+item.department+'؛ راجع البيان أولاً');
  grouped.set(key,{branch_id:profile.branch_id,created_by:profile.id,sale_date:date,department:old[0]?.department||departmentStorageName(item.department),product_name:old[0]?.product_name||item.product_name,unit:item.unit,quantity:row.quantity,source_kind:'manual'});
 }
 const payload=[...grouped.values()];
 if(payload.some(p=>!Number.isFinite(p.quantity)))throw Error('الكمية الإجمالية غير صحيحة');
 return payload;
}
