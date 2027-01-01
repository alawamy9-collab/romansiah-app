import React,{useMemo,useState} from 'react';
import {ClipboardPaste} from 'lucide-react';
import {supabase} from './supabase';
import {fetchDepartmentInvoiceFeed,fetchDepartmentInvoicePeriodMatches} from './department-invoice-feed.js';
import {parseDepartmentInvoicePaste,groupDepartmentInvoicePaste,makeDepartmentImportPlan,saveDepartmentImportPlan} from './department-bulk-import.js';

export default function DepartmentBulkImport({day,departments,profile,records,feed,disabled,onSaved,onOpen,onBusy}){
 const [open,Open]=useState(false),[text,Text]=useState(''),[mappings,Mappings]=useState({}),[busy,Busy]=useState(false),[results,Results]=useState([]),[error,ErrorMsg]=useState('');
 const parsed=useMemo(()=>parseDepartmentInvoicePaste(text),[text]);
 const grouped=useMemo(()=>groupDepartmentInvoicePaste(parsed.rows,departments,mappings),[parsed,departments,mappings]);
 const plan=useMemo(()=>makeDepartmentImportPlan(grouped.groups,records,feed||[]),[grouped,records,feed]);
 function changeText(value){Text(value);Results([]);ErrorMsg('')}
 async function save(){
  if(busy||disabled||parsed.errors.length||grouped.unknown.length||!grouped.groups.length)return;
  if(!confirm('حفظ أرقام فواتير '+grouped.groups.length+' قسم بتاريخ '+day+' كمسودات؟ لن تتغير المطابقات المعتمدة أو التي بدأ عدّها.'))return;
  if(onOpen&&onOpen()===false)return;
  Busy(true);onBusy?.(true);Results([]);ErrorMsg('');
  try{
   const [latest,auto]=await Promise.all([fetchDepartmentInvoicePeriodMatches(supabase,profile.branch_id,{from:day,to:day}),fetchDepartmentInvoiceFeed(supabase,day)]);
   const fresh=makeDepartmentImportPlan(grouped.groups,latest,auto);
   const result=await saveDepartmentImportPlan(supabase,day,fresh);
   Results(result);await onSaved();
  }catch(e){ErrorMsg(e.message||'تعذر تحميل بيانات المطابقة؛ لم يبدأ الحفظ')}
  finally{Busy(false);onBusy?.(false)}
 }
 return <div className="dim-bulk-import"><button type="button" className="primary" disabled={disabled||busy} onClick={()=>{if(open)Open(false);else if(!onOpen||onOpen()!==false)Open(true)}}><ClipboardPaste size={18}/> {open?'إغلاق الاستيراد الجماعي':'استيراد فواتير جميع الأقسام'}</button>
 {open&&<div className="dim-import-panel"><h3>لصق فواتير النظام — {day}</h3><small>انسخ عمودي «مجموعة الصنف» و«الرقم» من النظام والصقهما هنا بأي ترتيب. يُحسب الرقم مرة واحدة داخل كل قسم، ويمكن وجوده في أكثر من قسم.</small>
 <textarea rows={6} dir="auto" disabled={busy||disabled} value={text} onChange={e=>changeText(e.target.value)} aria-label="لصق القسم ورقم الفاتورة" placeholder={'مجموعة الصنف\tالرقم\nالأرز\t34\nالأرز\t45\nالبروست\t34\nالشاورما\t55'}/>
 {parsed.errors.length>0&&<div className="alert">راجع {parsed.errors.length} صف غير صالح: {parsed.errors.slice(0,8).map(e=>`الصف ${e.line}: ${e.message}`).join('، ')}{parsed.errors.length>8?'…':''}</div>}
 {grouped.unknown.length>0&&<div className="dim-unmapped"><b>حدد القسم المقابل للأسماء غير المعروفة</b>{grouped.unknown.map(x=><label key={x.key}>{x.name}<select value={mappings[x.key]||''} disabled={busy||disabled} onChange={e=>{Mappings(old=>({...old,[x.key]:e.target.value}));Results([])}}><option value="">اختر القسم</option>{departments.map(d=><option key={d}>{d}</option>)}</select></label>)}</div>}
 {plan.length>0&&<><div className="cashier-summary"><div>الأقسام<b>{plan.length}</b></div><div>فواتير الأقسام الملصقة<b>{plan.reduce((sum,r)=>sum+r.numbers.length,0).toLocaleString('en-US')}</b></div><div>تكرارات مستبعدة<b>{grouped.duplicates.toLocaleString('en-US')}</b></div></div><div className="dim-table"><table><thead><tr><th>القسم</th><th>من اللصق</th><th>إجمالي النظام بعد الدمج</th><th>الحالة</th></tr></thead><tbody>{plan.map(r=><tr key={r.department}><td>{r.department}</td><td>{r.numbers.length}</td><td>{r.reason? '—':r.expected.length}</td><td>{r.reason||`${r.added} رقم جديد`}</td></tr>)}</tbody></table></div></>}
 {error&&<div className="alert">{error}</div>}{results.length>0&&<div className="dim-import-results" role="status"><b>تم حفظ {results.filter(r=>r.status==='saved').length} من {results.length} قسم</b>{results.map(r=><div key={r.department} className={r.status==='error'?'deficit':r.status==='saved'?'balanced':''}>{r.department}: {r.message}</div>)}</div>}
 <div className="team-actions"><button type="button" className="primary" disabled={busy||disabled||!!parsed.errors.length||!!grouped.unknown.length||!plan.some(r=>!r.reason)} onClick={save}>{busy?'جارٍ الحفظ…':'توزيع وحفظ فواتير الأقسام'}</button><button type="button" className="soft" disabled={busy} onClick={()=>{changeText('');Mappings({})}}>مسح اللصق</button></div><small>تُضاف الأرقام إلى المسودات الموجودة مع فواتير التوصيل والتغذية، دون حذف أرقام سابقة أو اعتماد المطابقة تلقائيًا.</small></div>}</div>
}
