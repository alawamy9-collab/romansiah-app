import React,{useEffect,useMemo,useState}from'react';
import{createRoot}from'react-dom/client';
import{SpeechRecognition}from'@capacitor-community/speech-recognition';
import{configured,supabase}from'./supabase';
import{Home,UserRound,ChartNoAxesCombined,Bike,UtensilsCrossed,PackageOpen,ShieldCheck,ReceiptText,LogOut,LockKeyhole,ArrowUpLeft,Plus,Search,ChevronLeft,Boxes,ClipboardList,CheckCircle2,RefreshCw,Bell,FileText,X,Mic,Trash2,Wallet}from'lucide-react';
import Operations from './operations';
import'./style.css';
const localDate=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const modules=[{id:'delivery',title:'التوصيل',desc:'طلبات وفواتير التوصيل',icon:Bike,color:'red'},{id:'nutrition',title:'التغذية',desc:'طلبات وعمليات التغذية',icon:UtensilsCrossed,color:'orange'},{id:'warehouse',title:'البضاعة',desc:'البضاعة المطلوبة والواصلة',icon:PackageOpen,color:'blue'},{id:'violations',title:'المخالفات',desc:'التسجيل والمتابعة والمعالجة',icon:ShieldCheck,color:'green'},{id:'documents',title:'الأستاذ العام',desc:'فواتير وسندات القبض والصرف والقيود المالية',icon:ReceiptText,color:'gold'}];
const labels={draft:'مسودة',pending:'قيد الانتظار',approved:'معتمد',completed:'مكتمل',cancelled:'ملغي',partially_received:'استلام جزئي',received:'تم الاستلام',rejected:'مرفوض',open:'مفتوحة',reviewing:'قيد المراجعة',resolved:'تمت المعالجة',dismissed:'مغلقة'};

function FileCenter({profile}){
 const [section,Section]=useState('home'),[users,Users]=useState([]),[boxes,BoxesList]=useState([]),[accounts,Accounts]=useState([]),[permissions,Permissions]=useState([]),[editing,Editing]=useState(null),[receipt,Receipt]=useState({restaurant_name:'الرومانسية',restaurant_phone:'',restaurant_address:'',paper_width:'80mm'}),[newBox,NewBox]=useState(''),[newCode,NewCode]=useState(''),[newAccount,NewAccount]=useState(''),[accountType,AccountType]=useState('expenses'),[busy,Busy]=useState(false),[error,ErrorMsg]=useState(''),[success,Success]=useState('');
 const manager=['owner','manager'].includes(profile.role);
 const sections=[['delivery','التوصيل'],['nutrition','التغذية'],['warehouse','البضاعة'],['violations','المخالفات'],['documents','الأستاذ العام'],['settings','الإعدادات']];
 async function refresh(){
  const [u,b,a,p,r]=await Promise.all([
   supabase.from('profiles').select('id,full_name,role,is_active,department_id,cash_box_id').eq('branch_id',profile.branch_id).order('full_name'),
   supabase.from('cash_boxes').select('id,name,department_id,is_active').eq('branch_id',profile.branch_id).order('name'),
   supabase.from('chart_of_accounts').select('id,account_code,account_name,account_type,parent_id,is_active').eq('branch_id',profile.branch_id).order('account_code'),
   supabase.from('user_section_permissions').select('user_id,section_key,can_access').eq('branch_id',profile.branch_id),
   supabase.from('branch_receipt_settings').select('restaurant_name,restaurant_phone,restaurant_address,paper_width').eq('branch_id',profile.branch_id).maybeSingle()
  ]);
  if(u.error||b.error||a.error||p.error)ErrorMsg((u.error||b.error||a.error||p.error).message);
  Users(u.data||[]);BoxesList(b.data||[]);Accounts(a.data||[]);Permissions(p.data||[]);
  if(r.data)Receipt(r.data);
 }
 useEffect(()=>{refresh()},[]);
 async function saveUser(){
  if(!editing)return;Busy(true);ErrorMsg('');Success('');
  const {error}=await supabase.from('profiles').update({full_name:editing.full_name,role:editing.role,is_active:editing.is_active,cash_box_id:editing.cash_box_id||null}).eq('id',editing.id);
  if(error)ErrorMsg(error.message);else{Success('تم تحديث بيانات المستخدم');await refresh()}
  Busy(false);
 }
 async function savePermissions(){
  if(!editing)return;Busy(true);ErrorMsg('');
  const payload=sections.map(([section_key])=>({section_key,can_access:permissions.find(x=>x.user_id===editing.id&&x.section_key===section_key)?.can_access??true}));
  const {error}=await supabase.rpc('save_user_section_permissions',{p_user_id:editing.id,p_permissions:payload});
  if(error)ErrorMsg(error.message);else Success('تم حفظ صلاحيات المستخدم');
  Busy(false);
 }
 async function addBox(e){
  e.preventDefault();if(!newBox.trim())return;Busy(true);const {error}=await supabase.from('cash_boxes').insert({branch_id:profile.branch_id,name:newBox.trim()});
  if(error)ErrorMsg(error.message);else{NewBox('');Success('تمت إضافة الصندوق');await refresh()}Busy(false);
 }
 async function addAccount(e){
  e.preventDefault();if(!newCode.trim()||!newAccount.trim())return;Busy(true);
  const {error}=await supabase.from('chart_of_accounts').insert({branch_id:profile.branch_id,account_code:newCode.trim(),account_name:newAccount.trim(),account_type:accountType});
  if(error)ErrorMsg(error.message);else{NewCode('');NewAccount('');Success('تمت إضافة الحساب إلى الدليل');await refresh()}Busy(false);
 }
 async function saveReceipt(){
  Busy(true);ErrorMsg('');const {error}=await supabase.rpc('save_branch_receipt_settings',{p_restaurant_name:receipt.restaurant_name,p_restaurant_phone:receipt.restaurant_phone,p_restaurant_address:receipt.restaurant_address,p_paper_width:receipt.paper_width});
  if(error)ErrorMsg(error.message);else Success('تم حفظ إعدادات الفاتورة');Busy(false);
 }
 if(!manager)return <section className="empty"><FileText/><b>إعدادات الملف متاحة للمدير فقط</b></section>;
 return <><div className="page-title"><div><small>مركز الإدارة</small><h1>الملف</h1><p>إدارة المستخدمين، إعدادات الفاتورة، ودليل الحسابات والصناديق.</p></div></div>
 {section==='home'?<div className="modules file-center-menu">
  <button className="module" onClick={()=>Section('users')}><span className="module-icon purple"><UserRound/></span><span className="module-text"><b>إدارة المستخدمين</b><small>بيانات المستخدمين وصلاحيات الأقسام وربط الصندوق</small></span><ChevronLeft/></button>
  <button className="module" onClick={()=>Section('invoice')}><span className="module-icon orange"><ReceiptText/></span><span className="module-text"><b>إعدادات الفاتورة</b><small>اسم المطعم ورقمه وعنوانه وعرض الورق</small></span><ChevronLeft/></button>
  <button className="module" onClick={()=>Section('accounts')}><span className="module-icon blue"><Boxes/></span><span className="module-text"><b>تهيئة الحسابات والصناديق</b><small>دليل الحسابات وإضافة الصناديق</small></span><ChevronLeft/></button>
 </div>:<><div className="toolbar"><button className="soft" onClick={()=>{Section('home');Editing(null);ErrorMsg('');Success('')}}><ArrowUpLeft/> رجوع</button><button className="soft" onClick={refresh}><RefreshCw/> تحديث</button></div>
 {section==='users'&&<><section className="records"><div className="records-head"><b>المستخدمون في الفرع</b><small>{users.length} مستخدم</small></div>{users.map(u=><button className="record user-select-row" key={u.id} onClick={()=>Editing({...u})}><UserRound/><div><b>{u.full_name}</b><small>{u.role} · {u.is_active?'نشط':'موقوف'}</small></div><ChevronLeft/></button>)}</section>
 {editing&&<section className="records operation-form"><div className="records-head"><b>تعديل المستخدم: {editing.full_name}</b></div><label>الاسم<input value={editing.full_name} onChange={e=>Editing({...editing,full_name:e.target.value})}/></label><label>الدور<select value={editing.role} onChange={e=>Editing({...editing,role:e.target.value})}><option value="employee">موظف</option><option value="supervisor">مشرف</option><option value="manager">مدير</option><option value="owner">مالك</option></select></label><label>الصندوق<select value={editing.cash_box_id||''} onChange={e=>Editing({...editing,cash_box_id:e.target.value})}><option value="">بدون صندوق</option>{boxes.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><label className="inline-check"><input type="checkbox" checked={editing.is_active} onChange={e=>Editing({...editing,is_active:e.target.checked})}/> حساب نشط</label><button className="primary" disabled={busy} onClick={saveUser}>حفظ بيانات المستخدم</button><div className="section-title"><div><h2>صلاحيات الأقسام</h2><p>حدد الأقسام المسموح للمستخدم بفتحها.</p></div></div>{sections.map(([key,label])=><label className="inline-check" key={key}><input type="checkbox" checked={permissions.find(x=>x.user_id===editing.id&&x.section_key===key)?.can_access??true} onChange={e=>Permissions(old=>[...old.filter(x=>!(x.user_id===editing.id&&x.section_key===key)),{user_id:editing.id,section_key:key,can_access:e.target.checked}])}/>{label}</label>)}<button className="soft" disabled={busy} onClick={savePermissions}>حفظ الصلاحيات</button><p className="hint">إضافة حساب دخول جديد أو حذف حساب وتغيير كلمة مرور مستخدم آخر تحتاج خدمة إدارية آمنة مرتبطة بـ Supabase Auth؛ لم أضع هذه العمليات داخل التطبيق حتى لا تنكشف كلمات المرور أو صلاحيات المدير.</p></section>}</>}
 {section==='invoice'&&<section className="records operation-form"><div className="records-head"><b>بيانات رأس الفاتورة</b></div><label>اسم المطعم<input value={receipt.restaurant_name} onChange={e=>Receipt({...receipt,restaurant_name:e.target.value})}/></label><label>رقم المطعم<input value={receipt.restaurant_phone} onChange={e=>Receipt({...receipt,restaurant_phone:e.target.value})}/></label><label>عنوان المطعم<input value={receipt.restaurant_address} onChange={e=>Receipt({...receipt,restaurant_address:e.target.value})}/></label><label>عرض ورق الطباعة<select value={receipt.paper_width} onChange={e=>Receipt({...receipt,paper_width:e.target.value})}><option value="58mm">58 ملم</option><option value="80mm">80 ملم</option></select></label><button className="primary" disabled={busy} onClick={saveReceipt}>حفظ إعدادات الفاتورة</button></section>}
 {section==='accounts'&&<><section className="records operation-form"><div className="records-head"><b>تهيئة الصناديق</b></div><form onSubmit={addBox}><label>اسم الصندوق<input value={newBox} onChange={e=>NewBox(e.target.value)} placeholder="مثال: صندوق الكاشير"/></label><button className="primary" disabled={busy}>إضافة الصندوق</button></form>{boxes.map(b=><div className="record" key={b.id}><Wallet/><div><b>{b.name}</b><small>{b.is_active?'نشط':'موقوف'}</small></div></div>)}</section><section className="records operation-form"><div className="records-head"><b>تهيئة دليل الحسابات</b></div><form onSubmit={addAccount}><label>رقم الحساب<input value={newCode} onChange={e=>NewCode(e.target.value)} required/></label><label>اسم الحساب<input value={newAccount} onChange={e=>NewAccount(e.target.value)} required/></label><label>نوع الحساب<select value={accountType} onChange={e=>AccountType(e.target.value)}><option value="assets">أصول</option><option value="liabilities">التزامات</option><option value="equity">حقوق ملكية</option><option value="revenue">إيرادات</option><option value="expenses">مصروفات</option></select></label><button className="primary" disabled={busy}>إضافة الحساب</button></form>{accounts.map(a=><div className="record" key={a.id}><FileText/><div><b>{a.account_code} · {a.account_name}</b><small>{a.account_type}</small></div></div>)}</section></>}
 </>}
 {error&&<div className="alert">{error}</div>}{success&&<div className="auto-note">{success}</div>}</>;
}

function Documents({profile}){
 const [kind,K]=useState('delivery'),[party,N]=useState(''),[notes,D]=useState(''),[payMethod,PM]=useState('cash'),[issueDate,ID]=useState(localDate());
 const [items,Items]=useState([{item_name:'',quantity:'1',unit:'حبة',unit_price:'0'}]);
 const [voucherType,VT]=useState('payment'),[amount,AM]=useState(''),[description,DS]=useState(''),[voucherParty,VP]=useState(''),[voucherLines,VoucherLines]=useState([{party_name:'',amount:'',description:''}]),[voiceBusy,VoiceBusy]=useState(false);
 const [records,Records]=useState([]),[busy,Busy]=useState(false),[error,ErrorMsg]=useState(''),[show,Show]=useState(false),[tab,Tab]=useState('vouchers');
 async function refresh(){
   const [i,v]=await Promise.all([
     supabase.from('invoices').select('id,invoice_number,invoice_type,status,customer_name,total,issue_date,created_at').order('created_at',{ascending:false}).limit(40),
     supabase.from('financial_vouchers').select('id,voucher_number,voucher_type,status,party_name,amount,voucher_date,created_at,financial_voucher_lines(id,line_number,party_name,amount,description)').order('created_at',{ascending:false}).limit(40)
   ]);
   if(i.error||v.error) ErrorMsg('تعذر تحميل المستندات. تأكد من تنفيذ تحديث قاعدة البيانات. '+(i.error?.message||v.error?.message));
   Records({invoices:i.data||[],vouchers:v.data||[]});
 }
 useEffect(()=>{refresh()},[]);
 const total=items.reduce((a,x)=>a+(Number(x.quantity)||0)*(Number(x.unit_price)||0),0);
 async function addVoucherVoice(){VoiceBusy(true);ErrorMsg('');try{const {available}=await SpeechRecognition.available();if(!available)throw new Error('التعرف الصوتي غير متاح على هذا الجهاز');const permission=await SpeechRecognition.requestPermissions();if(permission.speechRecognition!=='granted')throw new Error('يجب السماح باستخدام الميكروفون');const result=await SpeechRecognition.start({language:'ar-SA',maxResults:1,popup:true,partialResults:false});const phrase=((result.matches||[])[0]||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫،]/g,'.').trim();const match=phrase.match(/([0-9]+(?:\.[0-9]+)?)/);if(!match)throw new Error('اذكر اسم الطرف ثم المبلغ، مثال: محمد أحمد 5000 نقداً بالمكتب');const amount=Number(match[1]);const party=phrase.slice(0,match.index).trim();const description=phrase.slice(match.index+match[1].length).trim()||'دفعة نقدية';if(!party||amount<=0)throw new Error('لم أستطع تحديد اسم الطرف والمبلغ');const method=/تحويل|بنك|حوالة/.test(description)?'bank':'cash';PM(method);VoucherLines(old=>old.length===1&&!old[0].party_name&&!old[0].amount?[{party_name:party,amount:String(amount),description}]:[...old,{party_name:party,amount:String(amount),description}]);}catch(e){ErrorMsg(e.message||'تعذر تحويل الصوت إلى بند سند')}finally{VoiceBusy(false)}}
 async function submit(e){
   e.preventDefault();Busy(true);ErrorMsg('');
   try{
     const cleanLines=voucherLines.filter(x=>x.party_name.trim()&&Number(x.amount)>0);
     if(!cleanLines.length)throw new Error('أدخل اسم المستفيد والمبلغ على الأقل');
     const {data,error}=await supabase.rpc('append_daily_multi_payment_voucher',{
       p_voucher_date:issueDate,p_payment_method:payMethod,
       p_lines:cleanLines.map(x=>({party_name:x.party_name.trim(),amount:Number(x.amount),description:x.description.trim()||'—',payment_method:payMethod}))
     });
     if(error)throw error;
     ErrorMsg('تمت إضافة '+data.lines_added+' مستفيد إلى سند الصرف اليومي رقم '+data.voucher_number);
     VoucherLines([{party_name:'',amount:'',description:''}]);
     Show(false);await refresh();
   }catch(e){ErrorMsg(e.message||'تعذر حفظ سند الصرف اليومي');}
   finally{Busy(false)}
 }
 function printLedgerList(){document.body.classList.add('print-ledger-list');window.print();document.body.classList.remove('print-ledger-list')}
 const statusText={draft:'مسودة',pending:'بانتظار الاعتماد',approved:'معتمد',completed:'مكتمل',cancelled:'ملغي',rejected:'مرفوض'};
 return <><div className="page-title"><div><small>المستندات المالية والتشغيلية</small><h1>الأستاذ العام</h1><p>سند صرف يومي متعدد المستفيدين.</p></div><button className="primary add" onClick={()=>{ErrorMsg('');VoucherLines([{party_name:'',amount:'',description:''}]);Show(true)}}><Plus/> مستند جديد</button></div>
 <div className="toolbar"><button className="soft selected">سند الصرف اليومي المتعدد</button><button className="soft" onClick={refresh}><RefreshCw/> تحديث</button></div>
 <section className="records ledger-list"><div className="records-head"><b>سندات الصرف اليومية</b><small>{records[tab]?.length||0} مستند</small><button type="button" className="soft pdf-action" onClick={printLedgerList}><FileText/> حفظ / مشاركة PDF</button></div>
 {(records[tab]||[]).length===0?<div className="empty"><FileText/><b>لا توجد مستندات بعد</b><small>ابدأ بإنشاء أول مستند.</small></div>:(records[tab]||[]).map(r=><div className="record" key={r.id}><FileText/><div><b>{r.invoice_number||r.voucher_number} · {r.customer_name||r.party_name}</b><small>{r.invoice_type==='delivery'?'فاتورة توصيل':r.invoice_type==='nutrition'?'فاتورة تغذية':r.invoice_type==='purchase'?'فاتورة مشتريات':r.voucher_type==='receipt'?'سند قبض':'سند صرف'} · {new Date(r.issue_date||r.voucher_date||r.created_at).toLocaleDateString('ar-YE')}</small>{r.financial_voucher_lines?.map(line=><small key={line.id}>{line.party_name} · {Number(line.amount).toLocaleString('en-US')} · {line.description}</small>)}</div><span className="status">{statusText[r.status]||r.status}</span><b>{Number(r.total??r.amount).toLocaleString('en-US')}</b></div>)}
 </section>
 {show&&<div className="overlay" onClick={()=>Show(false)}><form className="modal" onSubmit={submit} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>مستند جديد</small><h2>إضافة مستفيد إلى سند الصرف اليومي</h2></div><button type="button" onClick={()=>Show(false)}><X/></button></div>
 <div className="auto-note"><CheckCircle2/> جميع المستفيدين المضافين في هذا اليوم يُجمعون في سند صرف يومي واحد.</div>
 <label>التاريخ<input type="date" value={issueDate} onChange={e=>ID(e.target.value)} required/></label>
 {tab==='invoices'?<>
 <label>{kind==='purchase'?'اسم المورد':'اسم العميل / الجهة'}<input value={party} onChange={e=>N(e.target.value)} required/></label>
 <div className="section-title"><div><h2>تفاصيل الأصناف</h2><p>أدخل الكمية وسعر الوحدة لكل صنف</p></div><button type="button" className="soft" onClick={()=>Items([...items,{item_name:'',quantity:'1',unit:'حبة',unit_price:'0'}])}><Plus/> صنف</button></div>
 {items.map((it,i)=><div className="doc-line" key={i}><input placeholder="اسم الصنف" value={it.item_name} onChange={e=>Items(items.map((x,j)=>j===i?{...x,item_name:e.target.value}:x))}/><input type="number" min="0.001" step="0.001" placeholder="الكمية" value={it.quantity} onChange={e=>Items(items.map((x,j)=>j===i?{...x,quantity:e.target.value}:x))}/><input placeholder="الوحدة" value={it.unit} onChange={e=>Items(items.map((x,j)=>j===i?{...x,unit:e.target.value}:x))}/><input type="number" min="0" step="0.01" placeholder="السعر" value={it.unit_price} onChange={e=>Items(items.map((x,j)=>j===i?{...x,unit_price:e.target.value}:x))}/>{items.length>1&&<button type="button" className="soft" onClick={()=>Items(items.filter((_,j)=>j!==i))}><X/></button>}</div>)}
 <div className="auto-note">إجمالي الفاتورة: <b>{total.toLocaleString('en-US')}</b></div>
 <label>طريقة الدفع<select value={payMethod} onChange={e=>PM(e.target.value)}><option value="cash">نقداً</option><option value="bank">تحويل بنكي</option><option value="credit">آجل</option></select></label>
 <label>ملاحظات<textarea rows="2" value={notes} onChange={e=>D(e.target.value)}/></label>
 </>:<>
 <div className="section-title"><div><h2>تفاصيل المستفيد والمبلغ والملاحظات</h2><p>يمكن إضافة أكثر من طرف وبند في سند واحد.</p></div><button type="button" className="soft" onClick={()=>VoucherLines(old=>[...old,{party_name:'',amount:'',description:''}])}><Plus/> بند جديد</button></div>
 <button type="button" className="soft voice-voucher" disabled={voiceBusy} onClick={addVoucherVoice}><Mic/> {voiceBusy?'جارٍ الاستماع…':'إضافة بند بالصوت'}</button>
 {voucherLines.map((line,i)=><div className="voucher-line" key={i}><b>البند {i+1}</b><label>اسم المستفيد<input value={line.party_name} onChange={e=>VoucherLines(old=>old.map((x,j)=>j===i?{...x,party_name:e.target.value}:x))} required/></label><label>المبلغ<input type="number" min="0.01" step="0.01" value={line.amount} onChange={e=>VoucherLines(old=>old.map((x,j)=>j===i?{...x,amount:e.target.value}:x))} required/></label><label>ملاحظات<input value={line.description} onChange={e=>VoucherLines(old=>old.map((x,j)=>j===i?{...x,description:e.target.value}:x))} required/></label>{voucherLines.length>1&&<button type="button" className="soft" onClick={()=>VoucherLines(old=>old.filter((x,j)=>j!==i))}><Trash2/> حذف البند</button>}</div>)}
 <label>طريقة الدفع<select value={payMethod} onChange={e=>PM(e.target.value)}><option value="cash">نقداً</option><option value="bank">تحويل بنكي</option></select></label>
 <div className="auto-note">إجمالي السند: <b>{voucherLines.reduce((a,x)=>a+(Number(x.amount)||0),0).toLocaleString('en-US')}</b></div>
 </>}
 <div className="auto-note"><CheckCircle2/> يربط النظام المستند تلقائياً بفرعك وقسمك وصندوقك. تحفظ المستندات بحالة «بانتظار الاعتماد».</div>
 {error&&<div className="alert">{error}</div>}
 <div className="modal-actions"><button type="button" className="soft" onClick={()=>Show(false)}>إلغاء</button><button className="primary" disabled={busy}>{busy?'جارٍ الحفظ…':'حفظ المستند'}</button></div>
 </form></div>}
 </>;
}

function App(){
const[session,S]=useState(null),[profile,P]=useState(null),[sectionPermissions,SetSectionPermissions]=useState([]),[loading,L]=useState(true),[username,E]=useState(''),[password,W]=useState(''),[error,X]=useState(''),[busy,B]=useState(false),[page,T]=useState(()=>localStorage.getItem('romansiah_page')||'home'),[active,A]=useState(()=>localStorage.getItem('romansiah_active')||null),[rows,R]=useState([]),[query,Q]=useState(''),[modal,M]=useState(false),[toast,Z]=useState(''),[form,F]=useState({subject:'',description:'',customer:'',total:'',notes:''}),[violationFile,ViolationFile]=useState(null);
useEffect(()=>{if(session?.user?.id){localStorage.setItem('romansiah_page',page);if(active)localStorage.setItem('romansiah_active',active);else localStorage.removeItem('romansiah_active');}},[page,active,session?.user?.id]);
useEffect(()=>{if(!supabase){L(false);return}supabase.auth.getSession().then(({data})=>{S(data.session);if(data.session)loadProfile(data.session.user.id);else L(false)});const{data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>{S(s);if(s)loadProfile(s.user.id);else{P(null);L(false)}});return()=>subscription.unsubscribe()},[]);
async function loadProfile(id){L(true);const{data,error}=await supabase.from('profiles').select('id,full_name,role,is_active,branch_id,department_id,cash_box_id').eq('id',id).maybeSingle();P(data||null);if(error)X(error.message);const{data:perms}=await supabase.from('user_section_permissions').select('section_key,can_access').eq('user_id',id);SetSectionPermissions(perms||[]);L(false)}
async function auth(e){e.preventDefault();B(true);X('');try{const clean=username.trim().toLowerCase();if(!/^[a-z0-9._-]{3,32}$/.test(clean))throw new Error('اسم المستخدم يجب أن يكون 3 أحرف على الأقل، ويحتوي على أحرف إنجليزية أو أرقام فقط.');const{error}=await supabase.auth.signInWithPassword({email:clean+'@romansiah.app',password});if(error)throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة.')}catch(e){X(e.message)}finally{B(false)}}
async function logout(){await supabase.auth.signOut();T('home');A(null);localStorage.removeItem('romansiah_page');localStorage.removeItem('romansiah_active');['delivery','nutrition'].forEach(k=>{localStorage.removeItem('romansiah_draft_'+k);localStorage.removeItem('romansiah_current_invoice_'+k)})}
async function load(id){if(sectionPermissions.find(x=>x.section_key===id)?.can_access===false){X('ليس لديك صلاحية لاستخدام هذا القسم');return}A(id);T('module');Q('');let table=id==='warehouse'?'stock_requests':id==='violations'?'violations':'invoices';let q=supabase.from(table).select('*').order('created_at',{ascending:false}).limit(50);if(id==='delivery'||id==='nutrition')q=q.eq('invoice_type',id);const{data,error}=await q;R(data||[]);if(error)X('تعذر تحميل السجلات: '+error.message)}
async function save(e){
 e.preventDefault();B(true);X('');
 let common={branch_id:profile.branch_id};let table,payload,uploadedPath=null;
 try{
  if(active==='violations'){
   table='violations';
   if(violationFile){
    const safeName=violationFile.name.replace(/[^a-zA-Z0-9._-]/g,'_');
    uploadedPath=profile.branch_id+'/'+Date.now()+'_'+safeName;
    const {error:uploadError}=await supabase.storage.from('violation-evidence').upload(uploadedPath,violationFile,{upsert:false,contentType:violationFile.type});
    if(uploadError)throw uploadError;
   }
   payload={...common,reported_by:profile.id,subject:form.subject,violator_name:form.subject,description:form.description,attachment_path:uploadedPath};
  }else if(active==='warehouse'){
   table='stock_requests';payload={...common,requested_by:profile.id,notes:form.notes};
  }else{
   table='invoices';payload={...common,created_by:profile.id,invoice_type:active,status:'pending',department_id:profile.department_id,cash_box_id:profile.cash_box_id,customer_name:form.customer||null,total:Number(form.total||0),notes:form.notes||null};
  }
  const {error}=await supabase.from(table).insert(payload);
  if(error){if(uploadedPath)await supabase.storage.from('violation-evidence').remove([uploadedPath]);throw error}
  M(false);Z('تم حفظ العملية');setTimeout(()=>Z(''),2500);
  F({subject:'',description:'',customer:'',total:'',notes:''});ViolationFile(null);load(active);
 }catch(e){X('تعذر الحفظ: '+(e.message||'حدث خطأ'))}
 finally{B(false)}
}
const filtered=useMemo(()=>rows.filter(r=>JSON.stringify(r).toLowerCase().includes(query.toLowerCase())),[rows,query]);
if(loading)return <div className="splash"><div className="mark">ر</div><p>جاري تجهيز النظام…</p></div>;
if(!configured)return <div className="splash"><div className="mark">ر</div><h2>الرومانسية</h2><p>يلزم إعداد اتصال قاعدة البيانات.</p></div>;
if(!session)return <div className="auth-screen"><div className="auth-intro"><div className="mark">ر</div><small>ROMANSIAH WORKSPACE</small><h1>إدارة أكثر<br/>وضوحاً وسهولة.</h1><p>منصة موحدة لمتابعة التشغيل والطلبات والمخزون.</p><Boxes size={88}/></div><form className="auth-card" onSubmit={auth}><div className="mark mini">ر</div><small>مساحة العمل</small><h2>مرحباً بعودتك</h2><p>أدخل اسم المستخدم وكلمة المرور للمتابعة.</p><label>اسم المستخدم<div className="input-icon"><UserRound/><input value={username} onChange={e=>E(e.target.value)} required autoComplete="username" placeholder="اسم المستخدم"/></div></label><label>كلمة المرور<div className="input-icon"><LockKeyhole/><input type="password" value={password} onChange={e=>W(e.target.value)} required autoComplete="current-password" placeholder="••••••••"/></div></label>{error&&<div className="alert">{error}</div>}<button className="primary" disabled={busy}>{busy?'يرجى الانتظار…':'تسجيل الدخول'}</button></form></div>;
if(!profile)return <div className="splash"><div className="mark">ر</div><h2>الحساب بانتظار اعتماد المدير</h2><p>تم تسجيل الدخول، لكن ملف الموظف غير مرتبط بحسابك. اطلب من المدير إضافة ملفك وتحديد الفرع والقسم والصندوق.</p><button className="primary" onClick={logout}>تسجيل الخروج</button></div>;
if(!profile.is_active)return <div className="splash"><h2>الحساب غير مفعّل</h2><button className="primary" onClick={logout}>تسجيل الخروج</button></div>;
const first=(profile.full_name||'المستخدم').split(' ')[0],current=modules.find(x=>x.id===active),canAccess=id=>sectionPermissions.find(x=>x.section_key===id)?.can_access!==false;
return <div className="app"><aside className="sidebar"><div className="sidebrand"><div className="mark mini">ر</div><div><b>الرومانسية</b><small>نظام الإدارة والتشغيل</small></div></div><small className="nav-caption">القائمة الرئيسية</small><button className={page==='home'?'navitem chosen':'navitem'} onClick={()=>{T('home');A(null)}}><Home/>الرئيسية</button>{modules.filter(m=>canAccess(m.id)).map(m=><button key={m.id} className={active===m.id?'navitem chosen':'navitem'} onClick={()=>m.id==='documents'?T('documents'):['delivery','nutrition','warehouse'].includes(m.id)?(A(m.id),T('operations')):load(m.id)}><m.icon/>{m.title}<ChevronLeft className="arr"/></button>)}<small className="nav-caption gap-top">الحساب</small><button className={page==='reports'?'navitem chosen':'navitem'} onClick={()=>T('reports')}><ChartNoAxesCombined/>التقارير</button><button className={page==='profile'?'navitem chosen':'navitem'} onClick={()=>T('profile')}><UserRound/>الملف الشخصي</button><button className={page==='file'?'navitem chosen':'navitem'} onClick={()=>T('file')}><FileText/>الإعدادات والملف</button><div className="side-user"><span>{first[0]}</span><div><b>{profile.full_name}</b><small>{profile.role}</small></div><button onClick={logout}><LogOut/></button></div></aside>
<div className="main"><header><div><small>الرئيسية</small>{current&&<><ChevronLeft/><b>{current.title}</b></>}</div><div className="head-actions"><span>● الفرع الحالي</span><Bell/><i>{first[0]}</i></div></header><main className="content">
{page==='home'&&<><section className="hero"><small>لوحة التحكم</small><h1>أهلاً، {first} 👋</h1><p>اختر القسم الذي تريد العمل عليه.</p><div className="hero-symbol"><Boxes/></div></section><div className="section-title"><div><h2>أقسام النظام</h2><p>عملياتك اليومية في مكان واحد</p></div><span>05 أقسام</span></div><div className="modules">{modules.filter(m=>canAccess(m.id)).map((m,i)=><button className="module" key={m.id} onClick={()=>m.id==='documents'?T('documents'):['delivery','nutrition','warehouse'].includes(m.id)?(A(m.id),T('operations')):load(m.id)}><span className={'module-icon '+m.color}><m.icon/></span><span className="module-text"><b>{m.title}</b><small>{m.desc}</small></span><em>0{i+1}</em><ArrowUpLeft/></button>)}</div><div className="notice"><CheckCircle2/><div><b>مساحة عمل موحدة</b><small>ستظهر هنا ملخصات النشاط بعد تفعيل العمليات والصلاحيات.</small></div></div></>}
{page==='module'&&current&&<><div className="page-title"><div><small>إدارة العمليات</small><h1>{current.title}</h1><p>{current.desc}</p></div><button className="primary add" onClick={()=>M(true)}><Plus/> {active==='violations'?'تسجيل مخالفة':active==='warehouse'?'طلب بضاعة':'إنشاء عملية'}</button></div><div className="toolbar"><div className="search"><Search/><input value={query} onChange={e=>Q(e.target.value)} placeholder="ابحث في السجلات…"/></div><button className="soft" onClick={()=>load(active)}><RefreshCw/> تحديث</button></div><section className="records"><div className="records-head"><b>آخر العمليات</b><small>{filtered.length} سجل</small></div>{filtered.length===0?<div className="empty"><ClipboardList/><b>لا توجد عمليات لعرضها</b><small>ابدأ بإضافة أول عملية في هذا القسم.</small><button className="soft" onClick={()=>M(true)}><Plus/> إضافة عملية</button></div>:filtered.map(r=><div className="record" key={r.id}><FileText/><div><b>{r.subject||r.customer_name||(active==='warehouse'?'طلب مخزون':'عملية '+r.id.slice(0,7))}</b><small>{new Date(r.created_at).toLocaleDateString('ar-YE')} · {r.notes||r.description||'بدون ملاحظات'}</small></div><span className="status">{labels[r.status]||r.status||'جديد'}</span>{r.total>0&&<b>{Number(r.total).toLocaleString('en-US')}</b>}</div>)}</section></>}
{page==='documents'&&canAccess('documents')&&<Documents profile={profile}/>}
{page==='file'&&<FileCenter profile={profile}/>}
{page==='operations'&&canAccess(active)&&<Operations type={active} profile={profile}/>}
{page==='profile'&&<><div className="page-title"><div><small>الحساب</small><h1>الملف الشخصي</h1><p>بيانات حسابك وارتباطك التشغيلي.</p></div></div><section className="profile"><div className="profile-avatar">{first[0]}</div><h2>{profile.full_name}</h2><span>{profile.role}</span><hr/><p>اسم المستخدم: {session.user.email?.split("@")[0]}</p><p>حالة الحساب: نشط</p><button className="soft" onClick={logout}><LogOut/> تسجيل الخروج</button></section></>}
{page==='reports'&&<><div className="page-title"><div><small>مؤشرات الأداء</small><h1>التقارير</h1><p>ملخصات وتقارير العمليات حسب صلاحياتك.</p></div></div><section className="empty report"><ChartNoAxesCombined/><b>التقارير قيد التجهيز</b><small>ستظهر التقارير بعد تفعيل تسجيل العمليات.</small></section></>}
</main></div><nav className="mobile-nav"><button onClick={()=>{T('home');A(null)}} className={page==='home'?'on':''}><Home/>الرئيسية</button><button onClick={()=>T('file')} className={page==='file'?'on':''}><FileText/>الملف</button><button onClick={()=>T('reports')} className={page==='reports'?'on':''}><ChartNoAxesCombined/>التقارير</button></nav>
{modal&&<div className="overlay" onClick={()=>M(false)}><form className="modal" onSubmit={save} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>إضافة سجل جديد</small><h2>{active==='violations'?'تسجيل مخالفة':active==='warehouse'?'طلب بضاعة':'إنشاء '+current.title}</h2></div><button type="button" onClick={()=>M(false)}><X/></button></div>{active==='violations'?<><label>اسم المخالف<input required value={form.subject} onChange={e=>F({...form,subject:e.target.value})}/></label><label>وصف المخالفة<textarea required rows="4" value={form.description} onChange={e=>F({...form,description:e.target.value})}/></label><label>إرفاق ملف أو صورة أو فيديو<input type="file" accept="image/*,video/mp4,video/quicktime,application/pdf" onChange={e=>ViolationFile(e.target.files?.[0]||null)}/>{violationFile&&<small>{violationFile.name}</small>}</label></>:active==='warehouse'?<label>الأصناف والكميات المطلوبة<textarea rows="4" value={form.notes} onChange={e=>F({...form,notes:e.target.value})} placeholder="اكتب الأصناف والكميات المطلوبة…"/></label>:<><label>اسم المستلم / الجهة<input value={form.customer} onChange={e=>F({...form,customer:e.target.value})}/></label><label>الإجمالي<input type="number" min="0" step=".01" value={form.total} onChange={e=>F({...form,total:e.target.value})}/></label><label>ملاحظات<textarea rows="3" value={form.notes} onChange={e=>F({...form,notes:e.target.value})}/></label><div className="auto-note"><CheckCircle2/> الفرع والقسم والصندوق تؤخذ تلقائياً من ملفك الوظيفي.</div></>}{error&&<div className="alert">{error}</div>}<div className="modal-actions"><button type="button" className="soft" onClick={()=>M(false)}>إلغاء</button><button className="primary" disabled={busy}>{busy?'جارٍ الحفظ…':'حفظ العملية'}</button></div></form></div>}{toast&&<div className="toast">{toast}</div>}</div>
}
createRoot(document.getElementById('root')).render(<App/>);