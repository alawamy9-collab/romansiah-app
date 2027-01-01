import React,{useEffect,useRef,useState} from 'react';
import {Printer} from 'lucide-react';
import {supabase} from './supabase';
import {getOperationalPrintState,printableTickets,ticketName,ticketStateLabel} from './operational-print-once.js';
import {openManagerDraftBrowserPrint} from './manager-draft-print.js';
export default function ManagerDraftPrint({row,onClose,onDone}){
 const [plan,Plan]=useState(null),[error,ErrorMsg]=useState(''),[batch,Batch]=useState(null),[confirmed,Confirmed]=useState([]),[busy,Busy]=useState(false),[complete,Complete]=useState(false);
 const gate=useRef(false);
 useEffect(()=>{let active=true;getOperationalPrintState(supabase,row.id).then(p=>{if(active)Plan(p)}).catch(e=>{if(active)ErrorMsg(e.message)});return()=>{active=false}},[row.id]);
 const eligible=plan?.status==='draft'&&(!plan.tickets.length||printableTickets(plan.tickets).length>0)&&!plan.tickets.some(t=>t.state==='sending');
 async function begin(){
  if(gate.current||batch||!eligible)return;
  if(!confirm('تأكد من أن الفواتير المطلوبة لم تخرج من الطابعة سابقًا. ستُحجز التذاكر لمنع التكرار. هل تريد المتابعة؟'))return;
  gate.current=true;Busy(true);ErrorMsg('');
  try{const token=crypto.randomUUID();const {data,error}=await supabase.rpc('manager_claim_draft_print',{p_invoice_id:row.id,p_token:token});if(error)throw error;
   Batch({...data,token});await openManagerDraftBrowserPrint(data);
  }catch(e){ErrorMsg(e.message||'تعذر الطباعة؛ لا تكرر الإرسال إذا لم تكن النتيجة مؤكدة.')}
  finally{Busy(false);gate.current=false;}
 }
 async function finish(){
  if(gate.current||!batch||complete)return;
  if(!confirm('هل أنت متأكد من أن التذاكر المحددة خرجت من الطابعة؟ ستُقفل التذاكر الأخرى كإرسال غير مؤكد لمنع التكرار.'))return;
  gate.current=true;Busy(true);ErrorMsg('');
  try{const {error}=await supabase.rpc('manager_finish_draft_print',{p_invoice_id:row.id,p_token:batch.token,p_printed_keys:confirmed});if(error)throw error;Complete(true);}
  catch(e){ErrorMsg(e.message||'تعذر حفظ النتيجة. يمكن إعادة محاولة حفظها دون إعادة الطباعة.')}
  finally{Busy(false);gate.current=false}
 }
 return <div className="overlay" role="dialog" aria-modal="true"><section className="modal" dir="rtl"><div className="modal-head"><div><small>طباعة المسودات — المدير العام</small><h2>فاتورة رقم {row.invoice_number}</h2></div>{!busy&&(!batch||complete)&&<button className="soft" onClick={complete?onDone:onClose}>إغلاق</button>}</div>
 {error&&<div className="alert">{error}</div>}{!plan&&!error&&<p>جارٍ التحقق من سجل الطباعة…</p>}
 {!batch&&plan&&<>{plan.tickets.length>0?<div className="print-ticket-status">{plan.tickets.map(t=><div key={t.key}><b>{ticketName(t.key)}</b><span>{ticketStateLabel(t.state)}</span></div>)}</div>:<p>لا توجد تذاكر مسجلة لهذه المسودة. تحقق من الورق قبل الإرسال، خاصة المسودات القديمة.</p>}{eligible?<button className="primary" disabled={busy} onClick={begin}><Printer size={18}/> {busy?'جارٍ تجهيز التذاكر…':'طباعة الفاتورة والتذاكر غير المرسلة'}</button>:<p className="alert">لا توجد تذاكر متاحة للطباعة دون احتمال التكرار.</p>}</>}
 {batch&&!complete&&<><p>بعد إغلاق نافذة الطباعة، حدد فقط التذاكر التي خرجت فعليًا من الطابعة. لن يعاد إرسال أي تذكرة غير مؤكدة.</p><div className="print-ticket-status">{batch.tickets.map(key=><label key={key} style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" disabled={busy} checked={confirmed.includes(key)} onChange={e=>Confirmed(old=>e.target.checked?[...old,key]:old.filter(k=>k!==key))}/>{ticketName(key)}</label>)}</div><button className="soft" disabled={busy} onClick={()=>Confirmed([...batch.tickets])}>تحديد الكل (خرجت جميع التذاكر)</button><button className="primary" disabled={busy} onClick={finish}>حفظ نتيجة الطباعة</button></>}
 {complete&&<><div className="auto-note">تم حفظ نتيجة الطباعة. تم قفل جميع تذاكر هذه العملية لمنع تكرارها.</div><button className="primary" onClick={onDone}>العودة إلى التقارير</button></>}
 </section></div>
}
