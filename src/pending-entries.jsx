import {enteredLocked,enteredLockMessage} from './entered-lock.js';
import React,{useState,useEffect,useRef} from 'react';
import {supabase} from './supabase';
import {adenToday,selectDailyInvoices,summarizeDailyInvoices} from './daily-invoice-summary.js';
import {Check,RefreshCw,Eye,FileText,ArrowRight,Image as ImageIcon,Layers,CalendarDays} from 'lucide-react';

const types={
 delivery:{name:'فواتير التوصيل التي لم يتم إدخالها',record:'فاتورة التوصيل',table:'invoices',date:'issue_date',child:'invoice_items',kind:'delivery',rpc:'set_operation_invoice_entered',arg:'p_invoice_id',whole:true},
 nutrition:{name:'فواتير التغذية التي لم يتم إدخالها',record:'فاتورة التغذية',table:'invoices',date:'issue_date',child:'invoice_items',kind:'nutrition',rpc:'set_operation_invoice_entered',arg:'p_invoice_id',whole:true},
 purchase:{name:'أصناف المشتريات التي لم يتم إدخالها',record:'فاتورة الشراء',table:'invoices',date:'issue_date',child:'invoice_items',kind:'purchase',rpc:'set_purchase_invoice_item_entered',arg:'p_item_id'},
 goods:{name:'البضاعة الواصلة التي لم يتم إدخالها',record:'بيان البضاعة الواصلة',table:'stock_daily_receipts',date:'receipt_date',child:'stock_daily_receipt_items',rpc:'set_stock_daily_receipt_item_entered',arg:'p_item_id'},
 requested:{name:'البضاعة المطلوبة المتبقية',record:'بيان البضاعة المطلوبة',table:'stock_daily_statements',date:'statement_date',child:'stock_daily_statement_items'},
 receipt:{name:'سندات القبض التي لم يتم إدخالها',record:'سند القبض',table:'financial_vouchers',date:'voucher_date',child:'financial_voucher_lines',voucher:'receipt',rpc:'set_financial_voucher_line_entered',arg:'p_line_id'},
 payment:{name:'سندات الصرف التي لم يتم إدخالها',record:'سند الصرف',table:'financial_vouchers',date:'voucher_date',child:'financial_voucher_lines',voucher:'payment',rpc:'set_financial_voucher_line_entered',arg:'p_line_id'}
};
const manager=role=>['owner','manager','admin','administrator','مدير','المدير'].includes(String(role||'').trim().toLowerCase());
const money=n=>n==null||n===''?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:3});
const remaining=r=>Number(r.requested_quantity||0)-Number(r.received_quantity||0);
const statuses={draft:'مسودة',printed:'مطبوعة',pending:'قيد الانتظار',approved:'معتمد',completed:'مكتمل',cancelled:'ملغي',received:'تم الاستلام',partially_received:'استلام جزئي',delivered:'تم التوصيل',paid:'مدفوع',cash:'نقداً',bank:'بنك',credit:'آجل',breakfast:'فطور',lunch:'غداء',dinner:'عشاء',daily:'يومية',vegetables:'الخضروات',fruits:'الفواكه',dry_goods:'المواد الجافة'};
const label=v=>statuses[v]||v;
const fmtDate=v=>v?String(v).replace('T',' ').slice(0,19):'';
const numberOf=p=>p.invoice_number||p.voucher_number||p.statement_number||p.receipt_number||p.document_number||'';
const nameOf=r=>r.item_name||r.party_name||r.customer_name||r.nutrition_employee||numberOf(r)||'بيان';
const enteredText=r=>r.entered?'تم الإدخال':'غير مدخل';
function Meta({items}){return <dl className="pending-meta">{items.filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}

function PendingDetail({parent,d,type,users,boxes,accounts,branchId,onClose}){
 const [images,Images]=useState(null),[imageError,ImageError]=useState(''),[imageBusy,ImageBusy]=useState(false);
 const lines=parent[d.child]||[];
 const userName=id=>users[id]||'—';
 const imageLoad=async()=>{
  ImageBusy(true);ImageError('');
  try{
   const folder=branchId+'/'+parent.id;
   const list=await supabase.storage.from('purchase-invoices').list(folder,{limit:100,sortBy:{column:'name',order:'asc'}});
   if(list.error)throw list.error;
   const paths=[...new Set([...(list.data||[]).filter(x=>x.name).map(x=>folder+'/'+x.name),parent.purchase_receipt_path].filter(Boolean))];
   if(!paths.length){Images([]);return}
   const result=await supabase.storage.from('purchase-invoices').createSignedUrls(paths,3600);
   if(result.error)throw result.error;
   Images((result.data||[]).filter(x=>x.signedUrl).map(x=>x.signedUrl));
  }catch(e){ImageError('تعذر عرض صور الفاتورة: '+e.message)}finally{ImageBusy(false)}
 };
 const columns=d.kind?['الصنف','الكمية','الوحدة','السعر','الإجمالي','الملاحظات',...(d.whole?[]:['الإدخال'])]:d.voucher?['المستفيد','الحساب','البيان','طريقة الدفع','المبلغ','الإدخال']:type==='requested'?['الصنف','الوحدة','المطلوب','الواصل','المتبقي','ملاحظات الطلب','ملاحظات الاستلام']:['الصنف','الوحدة','الكمية','الملاحظات','الإدخال'];
 const values=r=>d.kind?[r.item_name,money(r.quantity),r.unit,money(r.unit_price),money(r.line_total),r.notes,...(d.whole?[]:[enteredText(r)])]:d.voucher?[r.party_name,accounts[r.account_id],r.description,label(r.payment_method),money(r.amount),enteredText(r)]:type==='requested'?[r.item_name,r.unit,money(r.requested_quantity),money(r.received_quantity),money(Math.max(0,remaining(r))),r.requested_notes,r.received_notes]:[r.item_name,r.unit,money(r.quantity),r.notes,enteredText(r)];
 return <section className="pending-detail records" aria-label={'تفاصيل '+d.record}>
  <div className="records-head"><h3><FileText size={18}/> {d.record} {numberOf(parent)}</h3><button type="button" className="soft" onClick={onClose}><ArrowRight size={16}/> إغلاق التفاصيل</button></div>
  <Meta items={[
   ['التاريخ',parent[d.date]],['وقت الإنشاء',fmtDate(parent.created_at)],['المستخدم',userName(parent.created_by)],['الحالة',label(parent.status)],['الصندوق',boxes[parent.cash_box_id]],['طريقة الدفع',label(parent.payment_method)],['القسم',label(parent.category)],
   ['اسم '+(type==='purchase'?'المورد':'العميل'),parent.customer_name],['الهاتف',parent.delivery_phone],['العنوان',parent.delivery_address],['العامل',parent.nutrition_employee],['الوجبة',label(parent.nutrition_meal)],['حالة التوصيل',label(parent.delivery_status)],['وقت التوصيل',fmtDate(parent.delivered_at)],['رقم الطلب',parent.daily_order_number],['نوع الشراء',label(parent.purchase_kind)],
   ['المستفيد',parent.party_name],['البيان',parent.description],['الملاحظات',parent.notes],['إجمالي المبلغ',parent.total!=null?money(parent.total):parent.amount!=null?money(parent.amount):null],['الإدخال',d.whole?enteredText(parent):null],['تاريخ الإدخال',fmtDate(parent.entered_at)],['أدخله',parent.entered_by?userName(parent.entered_by):null]
  ]}/>
  <h4>جميع البنود · {lines.length}</h4>
  <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr>{columns.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{lines.map((r,i)=><tr key={r.id||i}>{values(r).map((v,j)=><td key={j}>{v??'—'}</td>)}</tr>)}</tbody></table></div>
  {type==='purchase'&&<><button type="button" className="soft" disabled={imageBusy} onClick={imageLoad}><ImageIcon size={16}/> {imageBusy?'جارٍ تحميل الصور…':'عرض الصور الأصلية للفاتورة'}</button>{imageError&&<div className="alert">{imageError}</div>}{images&&<div className="pending-images">{images.length?images.map(url=><a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="صورة الفاتورة الأصلية"/></a>):<p>لا توجد صور مرفقة.</p>}</div>}</>}
 </section>
}
export default function PendingEntries({profile,type,onChanged}){
 const d=types[type]||types.delivery,[parents,Parents]=useState([]),[users,Users]=useState({}),[boxes,Boxes]=useState({}),[accounts,Accounts]=useState({}),[error,ErrorMsg]=useState(''),[busy,Busy]=useState(false),[showEntered,ShowEntered]=useState(false),[detail,Detail]=useState(null);
 const request=useRef(0);
 const [dailyMode,DailyMode]=useState(false),[dailyDate,DailyDate]=useState(adenToday),[dailyScope,DailyScope]=useState('pending');
 async function load(){
  if(!manager(profile.role))return;
  const token=++request.current;Busy(true);ErrorMsg('');
  try{
   let all=[];
   for(let off=0;;off+=500){
    let q=supabase.from(d.table).select('*, '+d.child+'(*)').eq('branch_id',profile.branch_id).order(d.date,{ascending:false}).order('id').range(off,off+499);
    if(d.kind)q=q.eq('invoice_type',d.kind);
    if(d.whole)q=q.eq('status','printed');
    if(d.kind==='purchase')q=q.not('status','in','(draft,cancelled)');
    if(d.voucher)q=q.eq('voucher_type',d.voucher).neq('status','cancelled');
    if(type==='requested')q=q.neq('status','cancelled');
    const r=await q;if(r.error)throw r.error;
    all.push(...(r.data||[]));if((r.data||[]).length<500)break;
   }
   if(token===request.current)Parents(all);
  }catch(e){if(token===request.current)ErrorMsg(e.message)}finally{if(token===request.current)Busy(false)}
 }
 useEffect(()=>{Parents([]);Detail(null);ShowEntered(false);DailyMode(false);DailyDate(adenToday());DailyScope('pending');load();return()=>{request.current++}},[type,profile.id,profile.branch_id]);
 useEffect(()=>{
  if(!manager(profile.role))return;
  let live=true;
  Promise.all([supabase.from('profiles').select('id,full_name').eq('branch_id',profile.branch_id),supabase.from('cash_boxes').select('id,name').eq('branch_id',profile.branch_id),supabase.from('chart_of_accounts').select('id,account_name').eq('branch_id',profile.branch_id)]).then(([u,b,a])=>{
   if(!live)return;
   Users(Object.fromEntries((u.data||[]).map(x=>[x.id,x.full_name])));Boxes(Object.fromEntries((b.data||[]).map(x=>[x.id,x.name])));Accounts(Object.fromEntries((a.data||[]).map(x=>[x.id,x.account_name])));
  });
  return()=>{live=false};
 },[profile.id,profile.branch_id]);
 async function toggle(row){
  if(!d.rpc||!manager(profile.role)||busy||enteredLocked(profile.role,row))return;
  Busy(true);ErrorMsg('');
  try{const r=await supabase.rpc(d.rpc,{[d.arg]:row.id,p_entered:!row.entered});if(r.error)throw r.error;await load();onChanged?.()}catch(e){ErrorMsg(e.message);Busy(false)}
 }
 const matching=r=>type==='requested'?remaining(r)>0:showEntered?!!r.entered:!r.entered;
 const dailyInvoices=d.whole&&dailyMode?selectDailyInvoices(parents,dailyDate,dailyScope):[];
 const summary=dailyMode&&d.whole?summarizeDailyInvoices(dailyInvoices):null;
 const groups=dailyMode&&d.whole?dailyInvoices.map(parent=>({parent,lines:[parent]})):parents.map(p=>({parent:p,lines:(d.whole?[p]:p[d.child]||[]).filter(matching)})).filter(g=>g.lines.length);
 const selected=parents.find(p=>p.id===detail);
 if(!manager(profile.role))return null;
 return <div className="team-cashier">
  <div className="page-title"><div><h1>{d.name}</h1><p>{dailyMode&&d.whole?dailyDate:'جميع الأيام'} — {d.voucher?groups.length:groups.reduce((n,g)=>n+g.lines.length,0)} {d.voucher?'سند':d.whole?'فاتورة':'بند'}</p></div><button className="soft" disabled={busy} onClick={load}><RefreshCw/> تحديث</button></div>
  {error&&<div className="alert">{error}</div>}
  {d.whole&&<section className="records daily-invoice-controls"><div className="team-actions" role="group" aria-label="طريقة عرض الفواتير"><button type="button" className={dailyMode?'soft':'primary'} aria-pressed={!dailyMode} onClick={()=>{DailyMode(false);Detail(null)}}><FileText size={18}/> الفواتير منفردة</button><button type="button" className={dailyMode?'primary':'soft'} aria-pressed={dailyMode} onClick={()=>{DailyMode(true);DailyScope(showEntered?'entered':'pending');Detail(null)}}><Layers size={18}/> فاتورة اليوم المجمعة</button></div>
   {dailyMode&&<div className="report-filters"><label>التاريخ<input aria-label="تاريخ الفاتورة المجمعة" type="date" value={dailyDate} onChange={e=>{DailyDate(e.target.value||adenToday());Detail(null)}}/></label><label>الفواتير<select aria-label="نطاق الفواتير المجمعة" value={dailyScope} onChange={e=>{DailyScope(e.target.value);Detail(null)}}><option value="pending">غير المدخلة فقط</option><option value="all">كل فواتير اليوم المعتمدة</option><option value="entered">المدخلة فقط</option></select></label></div>}
  </section>}
  {d.rpc&&!(d.whole&&dailyMode)&&<label className="inline-check"><input type="checkbox" checked={showEntered} onChange={e=>{ShowEntered(e.target.checked);Detail(null)}}/> عرض ما تم إدخاله (إلغاء العلامة)</label>}
  {summary&&<section className="records daily-invoice-summary" aria-label="الفاتورة المجمعة"><div className="records-head"><div><h3><CalendarDays size={19}/> {type==='delivery'?'فاتورة التوصيل المجمعة':'فاتورة التغذية المجمعة'}</h3><small>{dailyDate} · {summary.invoiceCount} فاتورة · {dailyScope==='all'?'جميع المعتمدة':dailyScope==='entered'?'المدخلة':'غير المدخلة'}</small></div><strong className="daily-invoice-total">{money(summary.total)}</strong></div>
    <div className="stocktake-table-wrap"><table className="stocktake-table daily-invoice-table"><thead><tr><th>الكمية</th><th>الصنف</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>{summary.rows.map(row=><tr key={row.key}><td>{money(row.quantity)}</td><td><b>{row.name}</b>{row.unit&&<small className="daily-invoice-unit">{row.unit}</small>}</td><td>{money(row.unitPrice)}</td><td>{money(row.total)}</td></tr>)}</tbody><tfoot><tr><td colSpan={3}><b>إجمالي الأصناف</b></td><td><b>{money(summary.total)}</b></td></tr>{Math.abs(summary.total-summary.invoiceTotal)>0.005&&<tr><td colSpan={3}>إجمالي الفواتير الأصلية</td><td>{money(summary.invoiceTotal)}</td></tr>}</tfoot></table></div>
    {!summary.rows.length&&!busy&&<p className="report-empty">لا توجد أصناف في الفواتير المحددة.</p>}
    <p className="daily-invoice-note">تُجمع كميات الصنف ذي الوحدة والسعر نفسيهما. ويظهر الصنف بسطر مستقل عند اختلاف السعر أو الوحدة. لا يغيّر العرض حالة الإدخال أو الفواتير الأصلية.</p>
   </section>}
  {selected&&<PendingDetail key={selected.id} parent={selected} d={d} type={type} users={users} boxes={boxes} accounts={accounts} branchId={profile.branch_id} onClose={()=>Detail(null)}/>}
  <section className="pending-groups">
   {summary&&groups.length>0&&<h4 className="daily-source-title">الفواتير الأصلية ({groups.length})</h4>}
   {groups.map(({parent,lines})=><article className="records pending-group" key={parent.id}><div className="records-head"><div><b>{d.record} {numberOf(parent)}</b><small>{parent[d.date]} · {users[parent.created_by]||'—'}</small></div><button type="button" className="soft" aria-expanded={detail===parent.id} onClick={()=>{Detail(detail===parent.id?null:parent.id);if(detail!==parent.id)requestAnimationFrame(()=>document.querySelector('.pending-detail')?.scrollIntoView({block:'start',behavior:'smooth'}))}}><Eye size={16}/> عرض التفاصيل</button></div>
    {lines.map(r=><div className="record" key={r.id}><div><b>{nameOf(r)}</b><small>{r.description||r.notes||''}</small><small>{type==='requested'?'المتبقي: '+money(remaining(r))+' '+(r.unit||''):r.quantity!=null?money(r.quantity)+' '+(r.unit||''):money(r.total??r.amount??r.line_total)}</small></div>{d.rpc&&<button type="button" disabled={busy||enteredLocked(profile.role,r)} title={enteredLocked(profile.role,r)?enteredLockMessage:undefined} className={r.entered?'soft':'primary'} onClick={()=>toggle(r)}><Check size={16}/>{r.entered?'إلغاء الإدخال':'تم الإدخال'}</button>}</div>)}
   </article>)}
   {!busy&&!groups.length&&<p className="report-empty">لا توجد بيانات.</p>}{busy&&<p role="status">جارٍ تحديث البيانات…</p>}
  </section>
 </div>
}
