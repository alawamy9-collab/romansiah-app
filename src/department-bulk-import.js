import {canonicalTicketDepartment,normalizeInvoiceNumber,validInvoiceNumber,manualSystemRows,appSystemRows,mergeSystemInvoiceSources} from './department-invoice-core.js';
import {isProtectedMatch} from './department-match-access.js';

const clean=value=>String(value??'').replace(/[\uFEFF\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().replace(/^"([\s\S]*)"$/,'$1').trim();
const nameKey=value=>clean(value).replace(/[\u0640\u064b-\u065f\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/\s+/g,' ').trim().toLowerCase();
const numHeader=value=>/^(الرقم|رقم|رقم الفاتوره|رقم الفواتير|الفاتوره|invoice(?: number| no\.?)?|number|#)$/.test(nameKey(value));
const depHeader=value=>/^(مجموعه الصنف|مجموعه الاصناف|مجموعه|القسم|اسم القسم|قسم|department|category)$/.test(nameKey(value));
export function parseDepartmentInvoicePaste(text){
 const rows=[],errors=[];let columns=null;
 // Excel may quote a multiline header; normalize just this known header.
 const lines=String(text||'').replace(/"مجموعة\s*\r?\n\s*الصنف"/g,'مجموعة الصنف').split(/\r\n|\n|\r/);
 for(const [index,line] of lines.entries()){
  if(!line.trim())continue;
  const cells=line.split(line.includes('\t')?/\t/:line.includes('|')?/\|/:line.includes(';')?/;/:line.includes(',')?/,/:/\s{2,}/).map(clean);
  if(cells.length!==2||cells.some(c=>!c)){errors.push({line:index+1,message:'يلزم عمودان: القسم ورقم الفاتورة'});continue}
  if(numHeader(cells[0])&&depHeader(cells[1])){columns=[0,1];continue}
  if(depHeader(cells[0])&&numHeader(cells[1])){columns=[1,0];continue}
  const validity=cells.map(c=>validInvoiceNumber(normalizeInvoiceNumber(c)));
  const order=columns|| (validity[0]&&!validity[1]?[0,1]:validity[1]&&!validity[0]?[1,0]:null);
  if(!order||!validity[order[0]]||!cells[order[1]]||! /\p{L}/u.test(cells[order[1]])||cells[order[1]].length>100){errors.push({line:index+1,message:'رقم الفاتورة أو اسم القسم غير واضح'});continue}
  rows.push({number:normalizeInvoiceNumber(cells[order[0]]),department:cells[order[1]]});
 }
 return {rows,errors};
}
export function groupDepartmentInvoicePaste(rows,departments,mappings={}){
 const known=new Map(departments.map(d=>[nameKey(canonicalTicketDepartment(d)),canonicalTicketDepartment(d)]));
 const groups=new Map(),unknown=new Map();let duplicates=0;
 for(const r of rows){
  const key=nameKey(r.department);const canonical=canonicalTicketDepartment(r.department);
  const target=mappings[key]||known.get(nameKey(canonical))||known.get(key);
  if(!target||!departments.includes(target)){unknown.set(key,r.department);continue}
  if(!groups.has(target))groups.set(target,new Set());
  const ids=groups.get(target);if(ids.has(r.number))duplicates++;ids.add(r.number);
 }
 return {groups:[...groups].map(([department,ids])=>({department,numbers:[...ids]})).sort((a,b)=>a.department.localeCompare(b.department,'ar')),unknown:[...unknown].map(([key,name])=>({key,name})),duplicates};
}
// Additive import: never replace stored numbers or invalidate a completed/started count.
export function makeDepartmentImportPlan(groups,records,feed){
 return groups.map(group=>{
  const matches=records.filter(r=>canonicalTicketDepartment(r.department)===group.department);
  const record=matches[0];const manual=manualSystemRows(record?.expected);
  const expected=mergeSystemInvoiceSources([...manual,...group.numbers.map(number=>({number}))],appSystemRows(feed,group.department));
  const added=group.numbers.filter(n=>!manual.some(r=>normalizeInvoiceNumber(r.number)===n)).length;
  let reason='';
  if(matches.length>1)reason='توجد أكثر من مطابقة للقسم؛ راجعها يدويًا';
  else if(isProtectedMatch(record))reason='مطابقة معتمدة أو ملغاة — لن تتغير';
  else if(record&&record.verification_mode==='legacy')reason='مطابقة قديمة — راجعها يدويًا';
  else if(record&&added===0)reason='الأرقام موجودة مسبقًا';
  else if(record&&(record.physical_count!=null||(record.actual||[]).length))reason='بدأ العد الفعلي — راجع الإضافة يدويًا';
  return {...group,record,expected,added,reason};
 });
}
export async function saveDepartmentImportPlan(client,date,plan){
 const results=[];
 for(const row of plan){
  if(row.reason){results.push({department:row.department,status:'skipped',message:row.reason});continue}
  const r=row.record;
  const payload={p_department:r?.department||row.department,p_date:date,p_expected:row.expected,p_actual:[],p_physical_count:null,p_mode:'numbers',p_notes:r?.notes||'',p_manager:r?.manager_name||'',p_status:'draft',p_updated_at:r?.updated_at||null};
  try{
   const response=await client.rpc(r?'edit_department_invoice_match':'save_department_invoice_count_match',r?{...payload,p_id:r.id}:payload);
   if(response.error)throw response.error;
   results.push({department:row.department,status:'saved',message:`تم حفظ ${row.expected.length} فاتورة للنظام`});
  }catch(e){results.push({department:row.department,status:'error',message:e.message||'تعذر الحفظ'})}
 }
 return results;
}
