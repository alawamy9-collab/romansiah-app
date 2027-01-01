import React,{useEffect,useMemo,useState,useRef} from 'react';
import {Search,CheckCircle2,AlertCircle,Check,Undo2,Pencil,Trash2,ArrowRight} from 'lucide-react';
import {supabase} from './supabase';
import {departmentNames} from './manufacturing-departments';
import {compareInvoices,parseSystemInvoiceNumbers,normalizeInvoiceNumber,validInvoiceNumber,countInvoiceResult,canonicalTicketDepartment,manualSystemRows,appSystemRows,mergeSystemInvoiceSources,systemSourceKey} from './department-invoice-core';
import {fetchDepartmentInvoiceFeed,fetchDepartmentInvoicePeriodFeed,fetchDepartmentInvoicePeriodMatches} from './department-invoice-feed.js';
import ManufacturingPeriodFilter from './manufacturing-period-filter.jsx';
import {makeManufacturingPeriod} from './manufacturing-period.js';
import {departmentPeriodBounds,departmentPeriodEntryDay,departmentPeriodRows} from './department-invoice-period.js';
import './department-invoice-matches.css';
import DepartmentInvoiceReport from './department-invoice-report.jsx';
import DepartmentBulkImport from './department-bulk-import.jsx';
import {useDepartmentMatchAccess,deleteDepartmentMatch} from './department-match-access.jsx';
import {isProtectedMatch} from './department-match-access.js';
const now=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Aden',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const fallback=['الأرز','الشوايه','المضغوط','البروست','الفلافل','الخبز','الطعمية','المشروبات الساخنة','المشروبات البارده','الشاورما','الإضافات والنكهات','المقبلات','الملوخيه/المشكلات','المطبق','المحروقات'];
const numbersText=rows=>[...new Set((rows||[]).map(r=>normalizeInvoiceNumber(r.number)))].join('\n');
const formatCount=n=>n==null?'—':Number(n).toLocaleString('en-US');
const statusLabel=r=>r?.status==='approved'?(r.verification_mode!=='legacy'&&r.physical_count!==new Set((r.expected||[]).map(x=>x.number)).size?'معتمدة بفروقات':'معتمدة'):r?.status==='cancelled'?'ملغاة':r?'مسودة':'بانتظار المطابقة';
export default function DepartmentInvoiceMatches({profile,initialRecord=null,onBack=null}){
 const {canEdit,canDelete}=useDepartmentMatchAccess(profile);
 const [editing,Editing]=useState(false),[editDept,EditDept]=useState(''),[editDate,EditDate]=useState('');
 const pendingOpen=useRef(initialRecord);
 const [showReport,ShowReport]=useState(false),[feeds,Feeds]=useState({}),[feedRevision,FeedRevision]=useState(0);
 useEffect(()=>{Feeds({})},[profile.id,profile.branch_id]);
 const [day,Day]=useState(()=>initialRecord?.match_date||now()),[dept,Dept]=useState(''),[records,Records]=useState([]),[expected,Expected]=useState(''),[physical,Physical]=useState(''),[checked,Checked]=useState([]),[search,SearchNumber]=useState(''),[notes,Notes]=useState(''),[manager,Manager]=useState(''),[record,Record]=useState(null),[error,ErrorMsg]=useState(''),[notice,Notice]=useState(''),[busy,Busy]=useState(false),[filter,Filter]=useState('all'),[numberFilter,NumberFilter]=useState('unchecked');
 const [period,Period]=useState(()=>makeManufacturingPeriod(initialRecord?.match_date||now())),[periodMatches,PeriodMatches]=useState([]),[periodFeed,PeriodFeed]=useState([]),[periodBusy,PeriodBusy]=useState(false),[periodError,PeriodError]=useState(''),[periodRevision,PeriodRevision]=useState(0);
 const bounds=useMemo(()=>departmentPeriodBounds(period,now()),[period]);
 const multiPeriod=period.mode!=='day';
 const periodRows=useMemo(()=>departmentPeriodRows(periodMatches,periodFeed),[periodMatches,periodFeed]);
 const shownPeriodRows=periodRows.filter(r=>filter==='all'||filter==='approved'&&r.status==='approved'||filter==='pending'&&r.status!=='approved');
 function changePeriod(next){
  Period(next);
  const nextDay=next.mode==='day'?next.day:departmentPeriodEntryDay(next,day,now());
  if(nextDay!==day){Dept('');Record(null);Editing(false);Day(nextDay)}
 }
 function moveToDay(date){
  if(multiPeriod&&bounds.valid&&(!bounds.from||date>=bounds.from)&&date<=bounds.to)Day(date);
  else{Period(makeManufacturingPeriod(date));Day(date)}
 }
 useEffect(()=>{
  let live=true;PeriodMatches([]);PeriodFeed([]);PeriodError('');PeriodBusy(false);
  if(!multiPeriod||!bounds.valid)return;
  PeriodBusy(true);
  Promise.all([fetchDepartmentInvoicePeriodMatches(supabase,profile.branch_id,bounds),fetchDepartmentInvoicePeriodFeed(supabase,bounds)]).then(([matches,auto])=>{if(live){PeriodMatches(matches);PeriodFeed(auto)}}).catch(e=>{if(live)PeriodError(e.message||'تعذر تحميل المطابقات خلال الفترة')}).finally(()=>{if(live)PeriodBusy(false)});
  return()=>{live=false};
 },[multiPeriod,bounds.valid,bounds.from,bounds.to,profile.id,profile.branch_id,periodRevision]);
 const report=useRef(null),searchInput=useRef(null),loadGeneration=useRef(0);
 const departments=[...new Set([...fallback,...(Array.isArray(departmentNames)?departmentNames:[]),...records.map(r=>canonicalTicketDepartment(r.department)),...(feeds[day]?.rows||[]).map(r=>r.department)])];
 async function load(){const generation=++loadGeneration.current;if(!day||day>now())return;const r=await supabase.from('department_invoice_matches').select('*').eq('branch_id',profile.branch_id).eq('match_date',day).order('department');if(generation!==loadGeneration.current)return;if(r.error){ErrorMsg(r.error.message);return}const list=r.data||[];Records(list);if(pendingOpen.current?.match_date===day){const pending=pendingOpen.current;const target=pending.id?list.find(x=>x.id===pending.id):list.find(x=>canonicalTicketDepartment(x.department)===canonicalTicketDepartment(pending.department));pendingOpen.current=null;if(target)selectRecord(target.department,target,pending.edit!==false);else if(!pending.id)selectRecord(pending.department,null);else ErrorMsg('المطابقة غير موجودة أو لا تملك صلاحية عرضها')}}
 useEffect(()=>{Dept('');Record(null);Editing(false);Records([]);load()},[day,profile.branch_id]);
 function selectRecord(d,r,edit=false){Dept(d);Record(r||null);Editing(!r||edit);EditDept(d);EditDate(r?.match_date||day);Expected(numbersText(manualSystemRows(r?.expected)));Physical(r?.physical_count==null?'':String(r.physical_count));Checked([...new Set((r?.actual||[]).map(x=>normalizeInvoiceNumber(x.number)))]);SearchNumber('');NumberFilter('unchecked');Notes(r?.notes||'');Manager(r?.manager_name||'');ErrorMsg('');Notice('');requestAnimationFrame(()=>report.current?.scrollIntoView({block:'start',behavior:'smooth'}))}
 function select(d){const r=records.find(x=>x.department===d)||records.find(x=>canonicalTicketDepartment(x.department)===d);selectRecord(r?.department||d,r||null)}
 function beginEdit(row){if(!row||!canEdit(row))return;if(isProtectedMatch(row)&&!confirm('تعديل مطابقة '+row.department+' المعتمدة أو الملغاة؟ ستُراجع النتيجة وتحفظ من جديد.'))return;Editing(true);EditDept(row.department);EditDate(row.match_date)}
 function openFromReport(row){pendingOpen.current={...row,edit:true};ShowReport(false);if(day===row.match_date)load();else moveToDay(row.match_date)}
 function openPeriodRow(row){pendingOpen.current={id:row.record?.id,match_date:row.match_date,department:row.department,edit:false};if(day===row.match_date)load();else Day(row.match_date)}
 const locked=!!(record&&(!editing||!canEdit(record)));
 const legacyLocked=record?.verification_mode==='legacy'&&locked;
 const liveSystem=!record||record.status==='draft'||(editing&&!locked);
 const systemDay=editing?editDate:day,systemDept=editing?editDept:dept;
 const feed=feeds[systemDay];
 const feedReady=!liveSystem||!!feed?.ready&&!feed.error;
 const automatic=useMemo(()=>liveSystem?appSystemRows(feed?.rows,systemDept):(record?.expected||[]).filter(r=>r.source==='app'||r.source==='both'),[liveSystem,feed,systemDept,record]);
 useEffect(()=>{
  let live=true,generation=0;
  const dates=[...new Set([day,systemDay].filter(d=>d&&d<=now()))];
  async function refresh(){const seq=++generation;await Promise.all(dates.map(async date=>{
   try{const rows=await fetchDepartmentInvoiceFeed(supabase,date);if(live&&seq===generation)Feeds(old=>({...old,[date]:{ready:true,rows,error:''}}))}
   catch(e){if(live&&seq===generation)Feeds(old=>({...old,[date]:{...old[date],ready:false,error:e.message||'تعذر تحميل فواتير التطبيق'}}))}
  }))}
  refresh();const timer=setInterval(()=>{if(document.visibilityState==='visible')refresh()},12000);
  const focus=()=>{if(document.visibilityState==='visible')refresh()};
  document.addEventListener('visibilitychange',focus);window.addEventListener('focus',focus);
  return()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',focus);window.removeEventListener('focus',focus)};
 },[day,systemDay,profile.id,profile.branch_id,feedRevision]);
 const parsed=useMemo(()=>{try{
  return {rows:liveSystem?mergeSystemInvoiceSources(parseSystemInvoiceNumbers(expected),automatic):parseSystemInvoiceNumbers(numbersText(record?.expected)),error:''};
 }catch(e){return {rows:[],error:e.message}}},[expected,automatic,record,liveSystem]);
 const physicalCount=physical===''?null:/^\d+$/.test(physical)&&Number.isSafeInteger(Number(physical))&&Number(physical)<=2147483647?Number(physical):null;
 const actual=useMemo(()=>checked.map(number=>({number,item:'',quantity:null})),[checked]);
 const result=useMemo(()=>countInvoiceResult(parsed.rows,actual,physicalCount),[parsed.rows,actual,physicalCount]);
 const legacyResult=legacyLocked?compareInvoices(record.expected||[],record.actual||[]):null;
 const searchValue=normalizeInvoiceNumber(search);
 const numberRows=useMemo(()=>{
  const map=new Map(parsed.rows.map(r=>[r.number,checked.includes(r.number)?'matched':'unchecked']));
  checked.forEach(n=>{if(!map.has(n))map.set(n,'extra')});
  return [...map.entries()].map(([number,state])=>({number,state}));
 },[parsed.rows,checked]);
 const visibleNumbers=numberRows.filter(r=>(searchValue?r.number.includes(searchValue):numberFilter==='all'||r.state===numberFilter));
 const existsExact=numberRows.some(r=>r.number===searchValue);
 const canCheck=feedReady&&physicalCount!==null&&checked.length<physicalCount&&!locked;
 function mark(number){if(!canCheck){ErrorMsg('تم تحديد كامل العدد الفعلي؛ عدّل العدد أو ألغ تحديد فاتورة.');return}Checked(old=>old.includes(number)?old:[...old,number]);SearchNumber('');ErrorMsg('');searchInput.current?.focus()}
 function unmark(number){if(locked)return;Checked(old=>old.filter(n=>n!==number));ErrorMsg('')}
 async function save(status){
  if(!dept||busy)return;ErrorMsg('');Notice('');
  if(record&&status!=='cancelled'&&!canEdit(record))return ErrorMsg('لا تملك صلاحية التعديل');
  if(record&&status==='cancelled'&&!canDelete(record))return ErrorMsg('لا تملك صلاحية إلغاء المطابقة');
  try{
   if(status!=='cancelled'){
    if(!editDept||!editDate||editDate>now())throw Error('حدد القسم والتاريخ الصحيحين');
    if(!feedReady)throw Error('انتظر تحميل فواتير التطبيق قبل الحفظ.');
    if(parsed.error)throw Error(parsed.error);
    if(physical!==''&&physicalCount===null)throw Error('أدخل عدداً فعلياً صحيحاً.');
    if(result.mode==='numbers'&&physicalCount!==null&&checked.length>physicalCount)throw Error('عدد الفواتير المحددة أكبر من العدد الفعلي.');
    if(status==='approved'&&!result.complete)throw Error('أكمل العد وفحص الفواتير الفعلية قبل الاعتماد.');
   }
   if(status!=='draft'&&!confirm(status==='approved'?(result.mode==='count'?'اعتماد مطابقة '+dept+' بالعدد؟':'اعتماد نتيجة الفحص بالفروقات الموضحة؟'):'إلغاء المطابقة المعتمدة؟'))return;
   Busy(true);
   if(status!=='cancelled'){
    const fresh=await fetchDepartmentInvoiceFeed(supabase,editDate);
    Feeds(old=>({...old,[editDate]:{rows:fresh,ready:true,error:''}}));
    if(systemSourceKey(appSystemRows(fresh,editDept))!==systemSourceKey(automatic))throw Error('تغيرت فواتير التطبيق؛ راجع عدد فواتير النظام من جديد قبل الحفظ.');
   }
   const base={p_department:status==='cancelled'?dept:editDept,p_date:status==='cancelled'?day:editDate,p_notes:notes,p_manager:manager,p_status:status,p_updated_at:record?.updated_at||null};
   const payload={...base,p_expected:parsed.rows,p_actual:result.mode==='count'?[]:actual,p_physical_count:physicalCount,p_mode:result.mode};
   const r=record&&status!=='cancelled'?await supabase.rpc('edit_department_invoice_match',{...payload,p_id:record.id}):
     legacyLocked?await supabase.rpc('save_department_invoice_match',{...base,p_expected:record.expected,p_actual:record.actual}):await supabase.rpc('save_department_invoice_count_match',payload);
   if(r.error)throw r.error;
   if(onBack&&status!=='cancelled'){onBack(editDate);return}
   Dept('');Record(null);Editing(false);Notice(status==='approved'?'تم اعتماد المطابقة':status==='cancelled'?'تم إلغاء المطابقة':'تم حفظ المسودة');
   PeriodRevision(n=>n+1);if(status!=='cancelled'&&editDate!==day)moveToDay(editDate);else await load();
  }catch(e){ErrorMsg(e.message)}finally{Busy(false)}
 }
 async function remove(row=record){
  if(!row||!canDelete(row)||busy)return;
  if(!confirm('حذف مطابقة '+row.department+' بتاريخ '+row.match_date+' نهائياً؟'))return;
  Busy(true);ErrorMsg('');Notice('');
  try{await deleteDepartmentMatch(row);if(onBack){onBack(row.match_date);return}if(record?.id===row.id){Dept('');Record(null);Editing(false)}Notice('تم حذف المطابقة');PeriodRevision(n=>n+1);await load()}catch(e){ErrorMsg(e.message)}finally{Busy(false)}
 }
 function csv(){
  if(parsed.error&&!legacyLocked)return;
  const escape=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const details=legacyLocked?legacyResult.rows.map(r=>[r.number,r.status]):result.mode==='count'?[]:numberRows.map(r=>[r.number,r.state==='matched'?'مطابقة':r.state==='extra'?'زائدة':result.complete?'مفقودة':'لم تُراجع']);
  const data=[['القسم',dept],['التاريخ',day],['عدد النظام',legacyLocked?legacyResult.expected:result.expected],['العدد الفعلي',legacyLocked?legacyResult.actual:physicalCount],['طريقة المطابقة',legacyLocked?'الطريقة السابقة':result.mode==='count'?'بالعدد فقط':'فحص الأرقام'],[],['رقم الفاتورة','الحالة'],...details].map(r=>r.map(escape).join(',')).join('\n');
  const url=URL.createObjectURL(new Blob(['\ufeff'+data],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='مطابقة-'+dept+'-'+day+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 if(showReport)return <DepartmentInvoiceReport profile={profile} initialDay={day} initialPeriod={period} onBack={()=>{ShowReport(false);load();PeriodRevision(n=>n+1)}} onEdit={openFromReport}/>;
 return <div dir="rtl" className="team-cashier dim-page"><div className="page-title"><div><h1>مطابقة فواتير الأقسام</h1><p>عدّ الفواتير اليومية، وفحص أرقامها عند وجود فرق.</p></div><div className="team-actions">{onBack&&<button className="soft" onClick={()=>onBack(day)}><ArrowRight size={16}/> العودة للتقرير</button>}<button className="soft" disabled={busy} onClick={()=>{load();FeedRevision(n=>n+1);PeriodRevision(n=>n+1)}}>تحديث</button></div></div>{error&&<div className="alert" role="alert">{error}</div>}{notice&&<div className="auto-note">{notice}</div>}
 <div className="section-report-link"><button className="soft section-report-button" onClick={()=>ShowReport(true)}>تقارير مطابقة فواتير الأقسام</button></div>
 <section className="records operation-form"><ManufacturingPeriodFilter period={period} onChange={changePeriod} disabled={busy}/><label>الحالة<select value={filter} onChange={e=>Filter(e.target.value)}><option value="all">الكل</option><option value="approved">معتمدة</option><option value="pending">بانتظار المطابقة</option></select></label>
 {(!bounds.valid)&&<p className="alert">حدد فترة صحيحة لا تتجاوز تاريخ اليوم.</p>}
 {multiPeriod&&bounds.valid&&<><div className="cashier-summary"><div>أيام بها فواتير أو مطابقات<b>{formatCount(new Set(periodRows.map(r=>r.match_date)).size)}</b></div><div>المعتمدة خلال الفترة<b>{formatCount(periodRows.filter(r=>r.status==='approved').length)}</b></div><div>قيد المطابقة<b>{formatCount(periodRows.filter(r=>r.status==='draft'||r.status==='pending').length)}</b></div></div>
 {periodError&&<p className="alert">{periodError}</p>}
 <div className="dim-period-results"><h3>مطابقات الأقسام خلال الفترة</h3><div className="dim-table"><table><thead><tr><th>التاريخ</th><th>القسم</th><th>فواتير النظام</th><th>الفعلي</th><th>الحالة</th><th>فتح</th></tr></thead><tbody>{shownPeriodRows.map(row=><tr key={row.key}><td dir="ltr">{row.match_date}</td><td>{row.department}</td><td>{formatCount(row.systemCount)}{row.appCount>0&&<small className="dim-source-count">{formatCount(row.appCount)} من التطبيق</small>}</td><td>{formatCount(row.physicalCount)}</td><td>{statusLabel(row.record)}</td><td><button type="button" className="soft" disabled={busy||periodBusy} onClick={()=>openPeriodRow(row)}>فتح</button></td></tr>)}</tbody></table>{!shownPeriodRows.length&&<p className="dim-empty">{periodBusy?'جارٍ تحميل المطابقات…':'لا توجد فواتير أو مطابقات ضمن الفترة المحددة.'}</p>}</div></div>
 <label>يوم المطابقة<input type="date" min={bounds.from||undefined} max={bounds.to} value={day} disabled={busy} onChange={e=>{const d=e.target.value;if(d&&(!bounds.from||d>=bounds.from)&&d<=bounds.to)Day(d)}}/></label><h3>أقسام يوم {day}</h3></>}
 {bounds.valid&&day&&<><DepartmentBulkImport key={profile.branch_id+'|'+day} day={day} departments={departments} profile={profile} records={records} feed={feeds[day]?.rows} disabled={busy} onBusy={Busy} onOpen={()=>{if(dept&&editing&&!confirm('إغلاق المطابقة المفتوحة دون حفظ التعديلات والانتقال للاستيراد الجماعي؟'))return false;Dept('');Record(null);Editing(false);return true}} onSaved={async()=>{Dept('');Record(null);Editing(false);await load();FeedRevision(n=>n+1);PeriodRevision(n=>n+1)}}/><div className="cashier-summary"><div>الأقسام<b>{departments.length}</b></div><div>المعتمدة<b>{records.filter(r=>r.status==='approved').length}</b></div><div>قيد المطابقة<b>{departments.length-records.filter(r=>r.status==='approved').length}</b></div></div><div className="dim-departments">{departments.filter(d=>filter==='all'||(filter==='approved')===(records.find(r=>canonicalTicketDepartment(r.department)===d)?.status==='approved')).map(d=>{const r=records.find(x=>canonicalTicketDepartment(x.department)===d);const app=appSystemRows(feeds[day]?.rows,d);const systemCount=r&&['approved','cancelled'].includes(r.status)?new Set((r.expected||[]).map(x=>x.number)).size:new Set([...manualSystemRows(r?.expected),...app].map(x=>normalizeInvoiceNumber(x.number))).size;return <button className={dept===d?'primary':'soft'} key={d} disabled={busy} onClick={()=>select(d)}>{d}<small>{statusLabel(r)}</small>{(r||app.length>0)&&<small>{formatCount(systemCount)} نظام{r?.physical_count!=null?' · '+formatCount(r.physical_count)+' فعلي':''}</small>}{app.length>0&&<small>{formatCount(app.length)} من التطبيق</small>}</button>})}</div></>}</section>
 {bounds.valid&&dept&&<section className="records operation-form" ref={report}><h2>{dept} — {day}</h2>{record&&<div className="team-actions">{canEdit(record)&&!editing&&<button className="soft" disabled={busy} onClick={()=>beginEdit(record)}><Pencil size={16}/> تعديل المطابقة</button>}{canDelete(record)&&!editing&&<button className="soft danger-soft" disabled={busy} onClick={()=>remove(record)}><Trash2 size={16}/> حذف المطابقة</button>}{editing&&<button className="soft" disabled={busy} onClick={()=>selectRecord(record.department,record,false)}>إلغاء التعديل</button>}{isProtectedMatch(record)&&!canEdit(record)&&<small>المطابقة مقفلة — التعديل والحذف للمدير العام فقط.</small>}</div>}{record&&editing&&!locked&&<div className="cashier-field-grid"><label>القسم<select value={editDept} disabled={busy} onChange={e=>EditDept(e.target.value)}>{[...new Set([...departments,record.department])].map(d=><option key={d}>{d}</option>)}</select></label><label>تاريخ المطابقة<input type="date" value={editDate} max={now()} disabled={busy} onChange={e=>EditDate(e.target.value)}/></label></div>}{record?.verification_mode==='legacy'&&editing&&!locked&&<p className="auto-note">سيُحفظ التعديل بطريقة المطابقة الجديدة. أدخل العدد الفعلي قبل إعادة الاعتماد.</p>}<label>مسؤول القسم<input disabled={locked||busy} value={manager} onChange={e=>Manager(e.target.value)}/></label>
 {legacyLocked?<><div className="cashier-summary"><div>المسجلة<b>{legacyResult.expected}</b></div><div>الفعلية<b>{legacyResult.actual}</b></div></div><p>مطابقة محفوظة بالطريقة السابقة</p><div className="dim-table"><table><thead><tr><th>رقم الفاتورة</th><th>الحالة</th></tr></thead><tbody>{legacyResult.rows.map(r=><tr key={r.number}><td>{r.number}</td><td>{r.status}</td></tr>)}</tbody></table></div></>:<>
 {liveSystem?<><label>أرقام فواتير النظام (النسخ واللصق)<textarea disabled={locked||busy} rows={5} value={expected} onChange={e=>Expected(e.target.value)} placeholder={'الصق أرقام الفواتير من النظام هنا، كل رقم في سطر\n1001\n1002\n1003'}/></label>
 <label>فواتير التوصيل والتغذية — تلقائيًا <textarea readOnly rows={Math.max(2,Math.min(5,automatic.length))} dir="ltr" value={numbersText(automatic)} placeholder={feedReady?'لا توجد فواتير تطبيق مطبوعة لهذا القسم':'جارٍ تحميل فواتير التطبيق…'}/></label>
 {feed?.error?<div className="alert">{feed.error} <button className="soft" disabled={busy} onClick={()=>FeedRevision(n=>n+1)}>إعادة المحاولة</button></div>:!feedReady?<small>جارٍ تحميل أرقام الفواتير من التطبيق…</small>:<small>عدد فواتير التطبيق: {formatCount(automatic.length)} — تُدمج مع الأرقام الملصقة دون تكرار.</small>}
 </>:<label>أرقام فواتير النظام (المحفوظة)<textarea readOnly rows={5} value={numbersText(record?.expected)}/>{automatic.length>0&&<small>من فواتير التطبيق: {formatCount(automatic.length)}</small>}</label>}
 {parsed.error&&<div className="alert">{parsed.error}</div>}
 <div className="dim-count-grid"><div className="dim-count-card"><span>عدد فواتير النظام</span><strong>{parsed.error||!feedReady?'—':formatCount(result.expected)}</strong></div><label>عدد الفواتير على أرض الواقع<input type="text" inputMode="numeric" value={physical} disabled={locked||busy||!feedReady} onChange={e=>Physical(normalizeInvoiceNumber(e.target.value).replace(/[,٬ ]/g,''))} placeholder="أدخل العدد بعد العدّ"/></label><div className={'dim-count-card '+(result.difference===0?'balanced':result.difference!==null?'deficit':'')}><span>{result.difference===null?'الفرق':result.difference<0?'نقص في العدد':result.difference>0?'زيادة في العدد':'مطابق'}</span><strong>{result.difference===null?'—':formatCount(Math.abs(result.difference))}</strong></div></div>
 {feedReady&&!parsed.error&&physicalCount!==null&&(result.mode==='count'?<div className="dim-status dim-ok"><CheckCircle2/><div><b>العدد مطابق</b><small>تمت مطابقة العدد؛ لا يلزم فحص الأرقام منفردة.</small></div></div>:<>
 <div className="dim-status dim-warning"><AlertCircle/><div><b>{result.complete?'اكتمل فحص الفواتير الفعلية':'يوجد فرق في العدد — افحص أرقام الفواتير'}</b><small>{formatCount(result.checkedCount)} من {formatCount(physicalCount)} تم تحديدها فعليًا</small></div></div>
 <div className="dim-check-stats"><span>المتطابقة <b>{formatCount(result.matched)}</b></span><span>{result.complete?'المفقودة':'غير المفحوصة'} <b>{formatCount(result.missing.length)}</b></span><span>الزائدة <b>{formatCount(result.extra.length)}</b></span></div>
 <div className="dim-progress"><div style={{width:(physicalCount===0?100:Math.min(100,100*checked.length/physicalCount))+'%'}}/></div>
 {!locked&&<div className="dim-search"><Search size={20}/><input ref={searchInput} value={search} onChange={e=>SearchNumber(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();const row=numberRows.find(r=>r.number===searchValue);if(row?.state==='unchecked'&&canCheck)mark(row.number)}}} placeholder="ابحث برقم الفاتورة الموجودة" aria-label="بحث برقم الفاتورة"/></div>}
 {!locked&&searchValue&&!existsExact&&validInvoiceNumber(searchValue)&&<button className="soft" disabled={!canCheck} onClick={()=>{if(confirm('تسجيل الفاتورة '+searchValue+' كفاتورة زائدة غير موجودة في النظام؟'))mark(searchValue)}}>تسجيل {searchValue} كفاتورة زائدة</button>}
 <div className="dim-filters"><label>عرض الفواتير<select value={numberFilter} onChange={e=>NumberFilter(e.target.value)}><option value="unchecked">{result.complete?'المفقودة':'غير المفحوصة'}</option><option value="matched">المطابقة</option><option value="extra">الزائدة</option><option value="all">الكل</option></select></label><small>{formatCount(visibleNumbers.length)} فاتورة</small></div>
 <div className="dim-table"><table><thead><tr><th>رقم الفاتورة</th><th>الحالة</th>{!locked&&<th>الإجراء</th>}</tr></thead><tbody>{visibleNumbers.map(r=><tr key={r.number}><td dir="ltr">{r.number}</td><td className={r.state==='matched'?'balanced':result.complete||r.state==='extra'?'deficit':''}>{r.state==='matched'?'مطابقة':r.state==='extra'?'زائدة':result.complete?'مفقودة':'لم تُراجع'}</td>{!locked&&<td>{r.state==='unchecked'?<button className="soft dim-mark" disabled={!canCheck} onClick={()=>mark(r.number)}><Check size={16}/> مطابق</button>:<button className="soft" onClick={()=>unmark(r.number)}><Undo2 size={16}/> تراجع</button>}</td>}</tr>)}</tbody></table>{!visibleNumbers.length&&<p className="dim-empty">لا توجد فواتير في هذا العرض.</p>}</div>
 </>)}
 </>}
 <label>الملاحظات<textarea disabled={locked||busy} value={notes} onChange={e=>Notes(e.target.value)}/></label><div className="team-actions">{!locked&&<><button className="soft" disabled={busy||!!parsed.error||!feedReady} onClick={()=>save('draft')}>{record?'حفظ التعديل كمسودة':'حفظ مسودة'}</button><button className="primary" disabled={busy||!!parsed.error||!feedReady||!result.complete} onClick={()=>save('approved')}>{result.mode==='numbers'&&result.complete?'اعتماد نتيجة الفحص':'اعتماد المطابقة'}</button></>}{record?.status==='approved'&&!editing&&canDelete(record)&&<button className="soft" disabled={busy} onClick={()=>save('cancelled')}>إلغاء الاعتماد</button>}<button className="soft" onClick={csv}>تصدير CSV (Excel)</button><button className="soft" onClick={()=>window.print()}>طباعة / PDF</button></div></section>}</div>
}
