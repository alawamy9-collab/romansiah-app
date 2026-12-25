import React,{useEffect,useMemo,useState,useRef}from'react';
import{createRoot}from'react-dom/client';
import{SpeechRecognition}from'@capacitor-community/speech-recognition';
import{configured,supabase}from'./supabase';
import{Home,UserRound,ChartNoAxesCombined,Bike,UtensilsCrossed,PackageOpen,ShieldCheck,ReceiptText,LogOut,LockKeyhole,Eye,EyeOff,ArrowUpLeft,Plus,Search,ChevronLeft,Boxes,ClipboardList,CheckCircle2,RefreshCw,Bell,FileText,X,Mic,Trash2,Wallet,Pencil}from'lucide-react';
import Operations from './operations';
import { shareElementAsPdf } from './pdf';
import'./style.css';
const localDate=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
function DeliveryMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 29h23l5-10h5l3 10v5H7z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><path d="M13 29l4-9h11l4 9M9 17h10M12 12h7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/><circle cx="15" cy="35" r="4" fill="none" stroke="currentColor" strokeWidth="2.4"/><circle cx="36" cy="35" r="4" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M33 13h7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg>}
function NutritionMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 24h34c-1 11-8 17-17 17S8 35 7 24Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><path d="M12 19c2-4 5-5 8-3 2-6 8-7 11-2 4-2 7 0 8 5M24 10V6M18 13l-3-3M31 13l3-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/><path d="M14 31h20" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>}
function WarehouseMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="m5 17 19-10 19 10v23H5z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><path d="M5 17h38M15 40V25h18v15M19 29h10M19 34h10M24 7v10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"/><path d="m18 12 6 5 6-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg>}
function ViolationMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5 40 11v11c0 10-6 17-16 21C14 39 8 32 8 22V11z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><path d="M24 15v11M24 32v1" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/><path d="m17 8 7-3 7 3" fill="none" stroke="currentColor" strokeWidth="2"/></svg>}
function LedgerMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 6h22l7 7v29H10z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><path d="M32 6v8h7M17 21h15M17 27h15M17 33h9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/><path d="M6 12v31h26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg>}
const modules=[{id:'delivery',title:'التوصيل',desc:'طلبات وفواتير التوصيل',icon:DeliveryMark,color:'red'},{id:'nutrition',title:'التغذية',desc:'طلبات وعمليات التغذية',icon:NutritionMark,color:'orange'},{id:'warehouse',title:'البضاعة',desc:'البضاعة المطلوبة والواصلة',icon:WarehouseMark,color:'blue'},{id:'violations',title:'المخالفات',desc:'التسجيل والمتابعة والمعالجة',icon:ViolationMark,color:'green'},{id:'documents',title:'الأستاذ العام',desc:'فواتير وسندات القبض والصرف والقيود المالية',icon:LedgerMark,color:'gold'}];
const labels={draft:'مسودة',pending:'قيد الانتظار',approved:'معتمد',completed:'مكتمل',cancelled:'ملغي',partially_received:'استلام جزئي',received:'تم الاستلام',rejected:'مرفوض',open:'مفتوحة',reviewing:'قيد المراجعة',resolved:'تمت المعالجة',dismissed:'مغلقة'};

function FileCenter({profile,logout}){
 const [section,Section]=useState('home'),[users,Users]=useState([]),[boxes,BoxesList]=useState([]),[accounts,Accounts]=useState([]),[permissions,Permissions]=useState([]),[customers,Customers]=useState([]),[customerEdit,CustomerEdit]=useState(null),[customerSearch,CustomerSearch]=useState(''),[editing,Editing]=useState(null),[receipt,Receipt]=useState({restaurant_name:'الرومانسية',restaurant_phone:'',restaurant_address:'',paper_width:'80mm'}),[newBox,NewBox]=useState(''),[newCode,NewCode]=useState(''),[newAccount,NewAccount]=useState(''),[accountType,AccountType]=useState('expenses'),[newUser,NewUser]=useState({full_name:'',username:'',password:'',role:'employee',cash_box_id:''}),[newUserPermissions,NewUserPermissions]=useState(['delivery','nutrition','warehouse','violations','documents','reports']),[addingUser,AddingUser]=useState(false),[busy,Busy]=useState(false),[error,ErrorMsg]=useState(''),[success,Success]=useState('');
 const manager=['owner','manager'].includes(profile.role);
 const sections=[['delivery','التوصيل'],['nutrition','التغذية'],['warehouse','البضاعة'],['violations','المخالفات'],['documents','الأستاذ العام'],['reports','التقارير'],['settings','الإعدادات']];
 async function refresh(){
  const [u,b,a,p,r,c]=await Promise.all([
   supabase.from('profiles').select('id,full_name,phone,role,is_active,department_id,cash_box_id').eq('branch_id',profile.branch_id).order('full_name'),
   supabase.from('cash_boxes').select('id,name,department_id,is_active').eq('branch_id',profile.branch_id).order('name'),
   supabase.from('chart_of_accounts').select('id,account_code,account_name,account_type,parent_id,is_active').eq('branch_id',profile.branch_id).order('account_code'),
   supabase.from('user_section_permissions').select('user_id,section_key,can_access').eq('branch_id',profile.branch_id),
   supabase.from('branch_receipt_settings').select('restaurant_name,restaurant_phone,restaurant_address,paper_width').eq('branch_id',profile.branch_id).maybeSingle(),
   supabase.from('customers').select('id,customer_name,phone,address,created_at').eq('branch_id',profile.branch_id).order('customer_name')
  ]);
  if(u.error||b.error||a.error||p.error||c.error)ErrorMsg((u.error||b.error||a.error||p.error||c.error).message);
  Users(u.data||[]);BoxesList(b.data||[]);Accounts(a.data||[]);Permissions(p.data||[]);Customers(c.data||[]);
  if(r.data)Receipt(r.data);
 }
 useEffect(()=>{refresh()},[]);
 async function saveUser(){
  if(!editing)return;Busy(true);ErrorMsg('');Success('');
  const {error}=await supabase.from('profiles').update({full_name:editing.full_name,phone:editing.phone||null,role:editing.role,is_active:editing.is_active,cash_box_id:editing.cash_box_id||null}).eq('id',editing.id);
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
 async function createUser(e){
  e.preventDefault();Busy(true);ErrorMsg('');Success('');
  try{
   const phoneClean=newUser.username.replace(/[^0-9]/g,'');
   const {data,error}=await supabase.functions.invoke('admin-create-user',{body:{...newUser,username:phoneClean,phone:phoneClean,cash_box_id:newUser.cash_box_id||null}});
   if(error)throw error;
   if(data?.error)throw new Error(data.error);
   const {error:phoneError}=await supabase.from('profiles').update({phone:phoneClean}).eq('id',data.user_id);
   if(phoneError)throw phoneError;
   const permissionPayload=['delivery','nutrition','warehouse','violations','documents','reports','settings'].map(section_key=>({section_key,can_access:newUserPermissions.includes(section_key)}));
   const {error:permissionError}=await supabase.rpc('save_user_section_permissions',{p_user_id:data.user_id,p_permissions:permissionPayload});
   if(permissionError)throw permissionError;
   Success('تم إنشاء المستخدم. اسم الدخول: '+phoneClean);
   NewUser({full_name:'',username:'',password:'',role:'employee',cash_box_id:''});NewUserPermissions(['delivery','nutrition','warehouse','violations','documents','reports']);AddingUser(false);await refresh();
  }catch(e){ErrorMsg(e.message||'تعذر إنشاء المستخدم')}
  finally{Busy(false)}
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
 async function saveCustomer(){
  if(!customerEdit)return;Busy(true);ErrorMsg('');Success('');
  const payload={customer_name:customerEdit.customer_name.trim(),phone:customerEdit.phone.trim()||null,address:customerEdit.address.trim()||null};
  if(!payload.customer_name){ErrorMsg('اسم العميل مطلوب');Busy(false);return}
  const q=customerEdit.id?supabase.from('customers').update(payload).eq('id',customerEdit.id).eq('branch_id',profile.branch_id):supabase.from('customers').insert({...payload,branch_id:profile.branch_id});
  const {error}=await q;if(error)ErrorMsg(error.message);else{Success('تم حفظ بيانات العميل');CustomerEdit(null);await refresh()}Busy(false);
 }
 async function deleteCustomer(row){
  if(!window.confirm('هل تريد حذف العميل من دليل العملاء؟ لن تُحذف فواتيره السابقة.'))return;
  Busy(true);const {error}=await supabase.from('customers').delete().eq('id',row.id).eq('branch_id',profile.branch_id);
  if(error)ErrorMsg(error.message);else{Success('تم حذف العميل من الدليل');await refresh()}Busy(false);
 }
 async function saveReceipt(){
  Busy(true);ErrorMsg('');const {error}=await supabase.rpc('save_branch_receipt_settings',{p_restaurant_name:receipt.restaurant_name,p_restaurant_phone:receipt.restaurant_phone,p_restaurant_address:receipt.restaurant_address,p_paper_width:receipt.paper_width});
  if(error)ErrorMsg(error.message);else Success('تم حفظ إعدادات الفاتورة');Busy(false);
 }
 if(!manager)return <section className="empty"><FileText/><b>إعدادات الملف متاحة للمدير فقط</b></section>;
 return <><div className="page-title"><div><small>مركز الإدارة</small><h1>الملف</h1><p>إدارة المستخدمين، إعدادات الفاتورة، ودليل الحسابات والصناديق.</p></div><button type="button" className="soft" onClick={logout}><LogOut/> تسجيل الخروج</button></div>
 {section==='home'?<div className="modules file-center-menu">
  <button className="module" onClick={()=>Section('users')}><span className="module-icon purple"><UserRound/></span><span className="module-text"><b>إدارة المستخدمين</b><small>بيانات المستخدمين وصلاحيات الأقسام وربط الصندوق</small></span><ChevronLeft/></button>
  <button className="module" onClick={()=>Section('invoice')}><span className="module-icon orange"><ReceiptText/></span><span className="module-text"><b>إعدادات الفاتورة</b><small>اسم المطعم ورقمه وعنوانه وعرض الورق</small></span><ChevronLeft/></button>
  <button className="module" onClick={()=>Section('accounts')}><span className="module-icon blue"><Boxes/></span><span className="module-text"><b>تهيئة الحسابات والصناديق</b><small>دليل الحسابات وإضافة الصناديق</small></span><ChevronLeft/></button>
  <button className="module" onClick={()=>Section('customers')}><span className="module-icon purple"><UserRound/></span><span className="module-text"><b>إدارة العملاء</b><small>عرض وإضافة وتعديل وحذف بيانات العملاء وأرقامهم</small></span><ChevronLeft/></button>
 </div>:<><div className="toolbar"><button className="soft" onClick={()=>{Section('home');Editing(null);ErrorMsg('');Success('')}}><ArrowUpLeft/> رجوع</button><button className="soft" onClick={refresh}><RefreshCw/> تحديث</button></div>
 {section==='users'&&<><section className="records"><div className="records-head"><b>المستخدمون في الفرع</b><small>{users.length} مستخدم</small><button className="primary" onClick={()=>{AddingUser(!addingUser);ErrorMsg('')}}><Plus/> إضافة مستخدم جديد</button></div>{addingUser&&<form className="operation-form" onSubmit={createUser}><label>اسم المستخدم الكامل<input required value={newUser.full_name} onChange={e=>NewUser({...newUser,full_name:e.target.value})}/></label><label>رقم الهاتف (اسم المستخدم)<input required type="tel" inputMode="tel" value={newUser.username} onChange={e=>NewUser({...newUser,username:e.target.value})} placeholder="مثال: 7xxxxxxxx"/></label><label>كلمة المرور<input type="password" required minLength="8" value={newUser.password} onChange={e=>NewUser({...newUser,password:e.target.value})}/></label><label>الدور<select value={newUser.role} onChange={e=>NewUser({...newUser,role:e.target.value})}><option value="employee">موظف</option><option value="supervisor">مشرف</option><option value="manager">مدير</option></select></label><label>ربط المستخدم بصندوق<select value={newUser.cash_box_id} onChange={e=>NewUser({...newUser,cash_box_id:e.target.value})}><option value="">بدون صندوق</option>{boxes.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><div className="section-title"><div><h2>صلاحيات المستخدم الجديد</h2><p>فعّل الأقسام المسموح له بالدخول إليها.</p></div></div>{sections.map(([key,label])=><label className="inline-check" key={key}><input type="checkbox" checked={newUserPermissions.includes(key)} onChange={e=>NewUserPermissions(old=>e.target.checked?[...old,key]:old.filter(x=>x!==key))}/>{label}</label>)}<button className="primary" disabled={busy}>{busy?'جارٍ الإنشاء…':'إنشاء المستخدم'}</button><p className="hint">يسجل المستخدم الدخول برقم الهاتف وكلمة المرور.</p></form>}{users.map(u=><button className="record user-select-row" key={u.id} onClick={()=>Editing({...u})}><UserRound/><div><b>{u.full_name}</b><small>{u.phone||'لا يوجد رقم هاتف'} · {u.role} · {u.is_active?'نشط':'موقوف'}</small></div><ChevronLeft/></button>)}</section>
 {editing&&<section className="records operation-form"><div className="records-head"><b>تعديل المستخدم: {editing.full_name}</b></div><label>الاسم<input value={editing.full_name} onChange={e=>Editing({...editing,full_name:e.target.value})}/></label><label>رقم الهاتف<input type="tel" value={editing.phone||''} onChange={e=>Editing({...editing,phone:e.target.value})}/></label><label>الدور<select value={editing.role} onChange={e=>Editing({...editing,role:e.target.value})}><option value="employee">موظف</option><option value="supervisor">مشرف</option><option value="manager">مدير</option><option value="owner">مالك</option></select></label><label>الصندوق<select value={editing.cash_box_id||''} onChange={e=>Editing({...editing,cash_box_id:e.target.value})}><option value="">بدون صندوق</option>{boxes.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><label className="inline-check"><input type="checkbox" checked={editing.is_active} onChange={e=>Editing({...editing,is_active:e.target.checked})}/> حساب نشط</label><button className="primary" disabled={busy} onClick={saveUser}>حفظ بيانات المستخدم</button><div className="section-title"><div><h2>صلاحيات الأقسام</h2><p>حدد الأقسام المسموح للمستخدم بفتحها.</p></div></div>{sections.map(([key,label])=><label className="inline-check" key={key}><input type="checkbox" checked={permissions.find(x=>x.user_id===editing.id&&x.section_key===key)?.can_access??true} onChange={e=>Permissions(old=>[...old.filter(x=>!(x.user_id===editing.id&&x.section_key===key)),{user_id:editing.id,section_key:key,can_access:e.target.checked}])}/>{label}</label>)}<button className="soft" disabled={busy} onClick={savePermissions}>حفظ الصلاحيات</button><p className="hint">إضافة حساب دخول جديد أو حذف حساب وتغيير كلمة مرور مستخدم آخر تحتاج خدمة إدارية آمنة مرتبطة بـ Supabase Auth؛ لم أضع هذه العمليات داخل التطبيق حتى لا تنكشف كلمات المرور أو صلاحيات المدير.</p></section>}</>}
 {section==='customers'&&<section className="records operation-form"><div className="records-head"><b>دليل العملاء</b><small>{customers.length} عميل</small><button className="primary" onClick={()=>CustomerEdit({customer_name:'',phone:'',address:''})}><Plus/> إضافة عميل</button></div><label>بحث باسم العميل أو رقم الهاتف<input value={customerSearch} onChange={e=>CustomerSearch(e.target.value)} placeholder="ابحث عن عميل…"/></label>{customerEdit&&<div className="operation-form"><h3>{customerEdit.id?'تعديل بيانات العميل':'إضافة عميل جديد'}</h3><label>اسم العميل<input value={customerEdit.customer_name} onChange={e=>CustomerEdit({...customerEdit,customer_name:e.target.value})}/></label><label>رقم الهاتف<input type="tel" value={customerEdit.phone||''} onChange={e=>CustomerEdit({...customerEdit,phone:e.target.value})}/></label><label>العنوان<input value={customerEdit.address||''} onChange={e=>CustomerEdit({...customerEdit,address:e.target.value})}/></label><div className="modal-actions"><button className="soft" onClick={()=>CustomerEdit(null)}>إلغاء</button><button className="primary" disabled={busy} onClick={saveCustomer}>حفظ بيانات العميل</button></div></div>}{customers.filter(c=>(c.customer_name+' '+(c.phone||'')+' '+(c.address||'')).toLowerCase().includes(customerSearch.toLowerCase())).map(c=><div className="record" key={c.id}><UserRound/><div><b>{c.customer_name}</b><small>{c.phone||'بدون رقم هاتف'} · {c.address||'لا يوجد عنوان'}</small></div><button className="soft" onClick={()=>CustomerEdit({...c})}><Pencil/> تعديل</button><button className="soft" disabled={busy} onClick={()=>deleteCustomer(c)}><Trash2/> حذف</button></div>)}</section>}
 {section==='invoice'&&<section className="records operation-form"><div className="records-head"><b>بيانات رأس الفاتورة</b></div><label>اسم المطعم<input value={receipt.restaurant_name} onChange={e=>Receipt({...receipt,restaurant_name:e.target.value})}/></label><label>رقم المطعم<input value={receipt.restaurant_phone} onChange={e=>Receipt({...receipt,restaurant_phone:e.target.value})}/></label><label>عنوان المطعم<input value={receipt.restaurant_address} onChange={e=>Receipt({...receipt,restaurant_address:e.target.value})}/></label><label>عرض ورق الطباعة<select value={receipt.paper_width} onChange={e=>Receipt({...receipt,paper_width:e.target.value})}><option value="58mm">58 ملم</option><option value="80mm">80 ملم</option></select></label><button className="primary" disabled={busy} onClick={saveReceipt}>حفظ إعدادات الفاتورة</button></section>}
 {section==='accounts'&&<><section className="records operation-form"><div className="records-head"><b>تهيئة الصناديق</b></div><form onSubmit={addBox}><label>اسم الصندوق<input value={newBox} onChange={e=>NewBox(e.target.value)} placeholder="مثال: صندوق الكاشير"/></label><button className="primary" disabled={busy}>إضافة الصندوق</button></form>{boxes.map(b=><div className="record" key={b.id}><Wallet/><div><b>{b.name}</b><small>{b.is_active?'نشط':'موقوف'}</small></div></div>)}</section><section className="records operation-form"><div className="records-head"><b>تهيئة دليل الحسابات</b></div><form onSubmit={addAccount}><label>رقم الحساب<input value={newCode} onChange={e=>NewCode(e.target.value)} required/></label><label>اسم الحساب<input value={newAccount} onChange={e=>NewAccount(e.target.value)} required/></label><label>نوع الحساب<select value={accountType} onChange={e=>AccountType(e.target.value)}><option value="assets">أصول</option><option value="liabilities">التزامات</option><option value="equity">حقوق ملكية</option><option value="revenue">إيرادات</option><option value="expenses">مصروفات</option></select></label><button className="primary" disabled={busy}>إضافة الحساب</button></form>{accounts.map(a=><div className="record" key={a.id}><FileText/><div><b>{a.account_code} · {a.account_name}</b><small>{a.account_type}</small></div></div>)}</section></>}
 </>}
 {error&&<div className="alert">{error}</div>}{success&&<div className="auto-note">{success}</div>}</>;
}

function Documents({profile}){
 const [voucherType,VT]=useState('payment'),[issueDate,ID]=useState(localDate()),[party,Party]=useState(''),[amount,Amount]=useState(''),[description,Description]=useState(''),[payMethod,PM]=useState('cash'),[voiceBusy,VoiceBusy]=useState(false);
 const [records,Records]=useState([]),[busy,Busy]=useState(false),[error,ErrorMsg]=useState(''),[success,Success]=useState(''),[show,Show]=useState(false),[editingLine,EditingLine]=useState(null),[cashBoxName,CashBoxName]=useState('');
 async function refresh(){
  const {data,error}=await supabase.from('financial_vouchers')
   .select('id,voucher_number,voucher_type,status,party_name,amount,voucher_date,created_at,cash_box_id,created_by,financial_voucher_lines(id,line_number,party_name,amount,description,payment_method)')
   .eq('voucher_date',issueDate).order('created_at',{ascending:true});
  if(error)ErrorMsg('تعذر تحميل السندات: '+error.message);else Records(data||[]);
 }
 useEffect(()=>{refresh()},[issueDate]);
 useEffect(()=>{if(!profile.cash_box_id){CashBoxName('غير مربوط');return}supabase.from('cash_boxes').select('name').eq('id',profile.cash_box_id).maybeSingle().then(({data})=>CashBoxName(data?.name||'صندوق المستخدم'))},[profile.cash_box_id]);
 async function addVoucherVoice(){
  VoiceBusy(true);ErrorMsg('');
  try{
   const {available}=await SpeechRecognition.available();if(!available)throw new Error('التعرف الصوتي غير متاح على هذا الجهاز');
   const permission=await SpeechRecognition.requestPermissions();if(permission.speechRecognition!=='granted')throw new Error('يجب السماح باستخدام الميكروفون');
   const result=await SpeechRecognition.start({language:'ar-SA',maxResults:1,popup:true,partialResults:false});
   const phrase=((result.matches||[])[0]||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫،]/g,'.').trim();
   const match=phrase.match(/([0-9]+(?:\.[0-9]+)?)/);if(!match)throw new Error('اذكر اسم المستفيد ثم المبلغ ثم البيان');
   const n=Number(match[1]),name=phrase.slice(0,match.index).trim(),desc=phrase.slice(match.index+match[1].length).trim()||'دفعة نقدية';
   if(!name||n<=0)throw new Error('لم أستطع تحديد اسم المستفيد والمبلغ');
   Party(name);Amount(String(n));Description(desc);PM(/تحويل|بنك|حوالة/.test(desc)?'bank':'cash');
  }catch(e){ErrorMsg(e.message||'تعذر تحويل الصوت إلى بيانات')}
  finally{VoiceBusy(false)}
 }
 async function submit(e){
  e.preventDefault();Busy(true);ErrorMsg('');Success('');
  try{
   const rpcName=voucherType==='payment'?'append_daily_multi_payment_voucher':'append_daily_financial_voucher';
   const rpcArgs=voucherType==='payment'?{
    p_voucher_date:issueDate,p_payment_method:payMethod,
    p_lines:[{party_name:party.trim(),amount:Number(amount),description:description.trim(),payment_method:payMethod}]
   }:{
    p_voucher_type:voucherType,p_voucher_date:issueDate,p_party_name:party.trim(),
    p_amount:Number(amount),p_description:description.trim(),p_payment_method:payMethod
   };
   const {data,error}=await supabase.rpc(rpcName,rpcArgs);
   if(error)throw error;
   Success('تمت إضافة المستفيد إلى سند '+(voucherType==='payment'?'الصرف':'القبض')+' اليومي رقم '+data.voucher_number);
   Party('');Amount('');Description('');Show(false);await refresh();
  }catch(e){ErrorMsg(e.message||'تعذر حفظ السند')}
  finally{Busy(false)}
 }
 async function saveEditedLine(e){
  e.preventDefault();if(!editingLine)return;Busy(true);ErrorMsg('');
  const {error}=await supabase.rpc('edit_daily_voucher_line',{p_line_id:editingLine.id,p_party_name:editingLine.party_name,p_amount:Number(editingLine.amount),p_description:editingLine.description,p_payment_method:editingLine.payment_method||'cash'});
  if(error)ErrorMsg(error.message);else{Success('تم تعديل بيانات السند');EditingLine(null);await refresh()}Busy(false);
 }
 async function deleteLine(line){
  if(!window.confirm('هل تريد حذف هذا البند من السند اليومي؟'))return;Busy(true);ErrorMsg('');
  const {error}=await supabase.rpc('delete_daily_voucher_line',{p_line_id:line.id});
  if(error)ErrorMsg(error.message);else{Success('تم حذف البند من السند');await refresh()}Busy(false);
 }
 async function printLedgerList(){try{await shareElementAsPdf(document.querySelector('.ledger-list'),{filename:'ledger-'+issueDate,title:'الأستاذ العام - '+issueDate})}catch(e){ErrorMsg(e.message||'تعذر إنشاء أو مشاركة ملف PDF')}}
 const shown=records.filter(r=>r.voucher_type===voucherType);
 return <><div className="page-title"><div><small>الحركة المالية اليومية</small><h1>الأستاذ العام</h1><p>سند قبض يومي وسند صرف يومي، مرتبطان بصندوقك: {cashBoxName||'جارٍ تحديد الصندوق'}.</p></div><button className="primary add" onClick={()=>{ErrorMsg('');Success('');Party('');Amount('');Description('');Show(true)}}><Plus/> إضافة مستفيد</button></div>
 <div className="ledger-date-bar"><label>تاريخ السندات<input type="date" value={issueDate} onChange={e=>ID(e.target.value)}/></label><button className="soft" onClick={()=>ID(localDate())}>اليوم</button></div>
 <div className="toolbar ledger-type-tabs"><button className={'soft '+(voucherType==='payment'?'selected payment-selected':'')} onClick={()=>VT('payment')}>سند الصرف اليومي</button><button className={'soft '+(voucherType==='receipt'?'selected receipt-selected':'')} onClick={()=>VT('receipt')}>سند القبض اليومي</button><button className="soft" onClick={refresh}><RefreshCw/> تحديث</button></div>
 <section className="records ledger-list"><div className="records-head"><b>{voucherType==='payment'?'بيان سند الصرف':'بيان سند القبض'} · {issueDate}</b><button type="button" className="soft pdf-action" onClick={printLedgerList}><FileText/> حفظ / مشاركة PDF</button></div>
 {shown.length===0?<div className="empty"><FileText/><b>لا توجد بنود لهذا التاريخ</b><small>اختر تاريخاً آخر لعرض سندات الأيام السابقة.</small></div>:shown.map(r=><div className="daily-voucher" key={r.id}><div className="daily-voucher-head"><b>{r.voucher_number}</b><span>{r.voucher_type==='payment'?'سند صرف يومي':'سند قبض يومي'} · صندوق المستخدم</span><b>{Number(r.amount).toLocaleString('en-US')}</b></div><div className="voucher-table-head"><span>اسم المستفيد</span><span>المبلغ</span><span>البيان</span></div>{(r.financial_voucher_lines||[]).sort((a,b)=>a.line_number-b.line_number).map(line=><div className="voucher-table-row" key={line.id}><b>{line.party_name}</b><b>{Number(line.amount).toLocaleString('en-US')}</b><span>{line.description}</span><div className="voucher-line-actions"><button type="button" className="soft" disabled={r.status!=='pending'||(r.created_by!==profile.id&&!['owner','manager'].includes(profile.role))} onClick={()=>EditingLine({...line,payment_method:line.payment_method||'cash'})}><Pencil size={15}/> تعديل</button><button type="button" className="soft danger-soft" disabled={r.status!=='pending'||(r.created_by!==profile.id&&!['owner','manager'].includes(profile.role))} onClick={()=>deleteLine(line)}><Trash2 size={15}/> حذف</button></div></div>)}</div>)}
 </section>
 {success&&<div className="auto-note">{success}</div>}{error&&<div className="alert">{error}</div>}
 {editingLine&&<div className="overlay" onClick={()=>EditingLine(null)}><form className="modal" onSubmit={saveEditedLine} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>تعديل بند السند</small><h2>تعديل بيانات المستفيد</h2></div><button type="button" onClick={()=>EditingLine(null)}><X/></button></div><label>اسم المستفيد<input required value={editingLine.party_name} onChange={e=>EditingLine({...editingLine,party_name:e.target.value})}/></label><label>المبلغ<input required type="number" min="0.01" step="0.01" value={editingLine.amount} onChange={e=>EditingLine({...editingLine,amount:e.target.value})}/></label><label>البيان<input required value={editingLine.description} onChange={e=>EditingLine({...editingLine,description:e.target.value})}/></label><label>طريقة الدفع<select value={editingLine.payment_method} onChange={e=>EditingLine({...editingLine,payment_method:e.target.value})}><option value="cash">نقداً</option><option value="bank">تحويل بنكي</option></select></label><div className="modal-actions"><button type="button" className="soft" onClick={()=>EditingLine(null)}>إلغاء</button><button className="primary" disabled={busy}>حفظ التعديل</button></div></form></div>}
 {show&&<div className="overlay" onClick={()=>Show(false)}><form className="modal" onSubmit={submit} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>{issueDate}</small><h2>{voucherType==='payment'?'إضافة مستفيد لسند الصرف اليومي':'إضافة مستفيد لسند القبض اليومي'}</h2></div><button type="button" onClick={()=>Show(false)}><X/></button></div>
 <div className="auto-note"><CheckCircle2/> كل عملية حفظ تضيف مستفيداً واحداً إلى سند اليوم نفسه، ولا تنشئ سنداً جديداً.</div>
 <label>اسم المستفيد<input value={party} onChange={e=>Party(e.target.value)} required placeholder="اسم المستفيد"/></label>
 <label>المبلغ<input type="number" min="0.01" step="0.01" value={amount} onChange={e=>Amount(e.target.value)} required placeholder="0"/></label>
 <label>البيان / الملاحظات<input value={description} onChange={e=>Description(e.target.value)} required placeholder="مثال: قيمة وقود"/></label>
 <label>طريقة الدفع<select value={payMethod} onChange={e=>PM(e.target.value)}><option value="cash">نقداً</option><option value="bank">تحويل بنكي</option></select></label>
 <button type="button" className="soft voice-voucher" disabled={voiceBusy} onClick={addVoucherVoice}><Mic/> {voiceBusy?'جارٍ الاستماع…':'إدخال بالصوت'}</button>
 {error&&<div className="alert">{error}</div>}
 <div className="modal-actions"><button type="button" className="soft" onClick={()=>Show(false)}>إلغاء</button><button className="primary" disabled={busy}>{busy?'جارٍ الحفظ…':'إضافة إلى السند اليومي'}</button></div>
 </form></div>}
 </>;
}

function Reports({profile}){
 const [mode,Mode]=useState('day'),[from,From]=useState(localDate()),[to,To]=useState(localDate()),[month,Month]=useState(localDate().slice(0,7)),[section,Section]=useState('all');
 const reportFrom=mode==='until'?null:mode==='month'?month+'-01':from;
 const reportTo=mode==='until'?localDate():mode==='month'?month+'-'+String(new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()).padStart(2,'0'):mode==='day'?from:to;
 const reportPeriodLabel=mode==='until'?'حتى اليوم':mode==='month'?'شهر '+month:mode==='day'?from:reportFrom+' — '+reportTo;
 const [data,Data]=useState({invoices:[],vouchers:[],requested:[],received:[],violations:[]}),[busy,Busy]=useState(false),[error,ErrorMsg]=useState(''),[filter,Filter]=useState({customerName:'',customerPhone:'',itemName:'',employee:'',meal:'',category:'',violator:'',userId:'',cashBoxId:'',amount:'all',rank:'all',voucherType:'all'}),[users,Users]=useState([]),[cashBoxes,CashBoxes]=useState([]);
 const fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:3});
 const dateText=x=>x?String(x).slice(0,10):'—';
 const statusText=x=>labels[x]||x||'—';
 const categoryName={vegetables:'الخضروات',fruits:'الفواكه',dry_goods:'المواد الجافة'};
 const sectionNames={all:'التقرير الشامل',delivery:'تقارير التوصيل',nutrition:'تقارير التغذية',warehouse:'تقارير المخازن والبضاعة',finance:'تقارير الأستاذ العام',violations:'تقارير المخالفات',customers:'تقارير العملاء'};
 async function load(){
  if((mode==='day'&&!from)||(mode==='month'&&!month)||(mode==='range'&&(!from||!to))){ErrorMsg('أكمل تحديد التاريخ أو الفترة');return}
  if(mode==='range'&&from>to){ErrorMsg('تاريخ البداية يجب ألا يكون بعد تاريخ النهاية');return}
  Busy(true);ErrorMsg('');
  try{
   const nextData={invoices:[],vouchers:[],requested:[],received:[],violations:[]};
   const jobs=[];
   const wantsInvoices=['all','delivery','nutrition','customers'].includes(section);
   if(wantsInvoices){
    let q=supabase.from('invoices').select('id,invoice_number,invoice_type,status,customer_name,delivery_phone,delivery_address,nutrition_employee,nutrition_meal,total,issue_date,created_at,created_by,cash_box_id,notes,invoice_items(id,item_name,quantity,unit,unit_price,line_total)').eq('branch_id',profile.branch_id).lte('issue_date',reportTo).order('issue_date',{ascending:false}).limit(1000);
    if(reportFrom)q=q.gte('issue_date',reportFrom);
    if(section==='delivery'||section==='customers')q=q.eq('invoice_type','delivery');
    if(section==='nutrition')q=q.eq('invoice_type','nutrition');
    jobs.push(['invoices',q]);
   }
   if(['all','finance'].includes(section)){
    jobs.push(['vouchers',supabase.from('financial_vouchers').select('id,voucher_number,voucher_type,status,party_name,amount,voucher_date,cash_box_id,created_by,description,payment_method,financial_voucher_lines(id,line_number,party_name,amount,description,payment_method)').eq('branch_id',profile.branch_id).lte('voucher_date',reportTo).order('voucher_date',{ascending:false}).limit(1000)]);
    if(reportFrom)jobs[jobs.length-1][1]=jobs[jobs.length-1][1].gte('voucher_date',reportFrom);
   }
   if(['all','warehouse'].includes(section)){
    let rq=supabase.from('stock_daily_statements').select('id,statement_date,category,status,created_by,stock_daily_statement_items(id,item_name,unit,requested_quantity,received_quantity,requested_notes,received_notes)').eq('branch_id',profile.branch_id).lte('statement_date',reportTo).order('statement_date',{ascending:false}).limit(1000);
    let rr=supabase.from('stock_daily_receipts').select('id,receipt_date,category,created_by,stock_daily_receipt_items(id,item_name,unit,quantity,notes)').eq('branch_id',profile.branch_id).lte('receipt_date',reportTo).order('receipt_date',{ascending:false}).limit(1000);
    if(reportFrom){rq=rq.gte('statement_date',reportFrom);rr=rr.gte('receipt_date',reportFrom)}
    jobs.push(['requested',rq]);jobs.push(['received',rr]);
   }
   if(['all','violations'].includes(section)){
    const endDate=new Date(reportTo+'T00:00:00+03:00');endDate.setDate(endDate.getDate()+1);
    let vq=supabase.from('violations').select('id,subject,violator_name,description,status,attachment_path,created_at,reported_by').eq('branch_id',profile.branch_id).lt('created_at',endDate.toISOString()).order('created_at',{ascending:false}).limit(1000);
    if(reportFrom)vq=vq.gte('created_at',new Date(reportFrom+'T00:00:00+03:00').toISOString());
    jobs.push(['violations',vq]);
   }
   const results=await Promise.all(jobs.map(async ([key,query])=>({key,result:await query})));
   const bad=results.find(x=>x.result.error);if(bad)throw bad.result.error;
   results.forEach(({key,result})=>{nextData[key]=result.data||[]});
   Data(nextData);
  }catch(e){ErrorMsg('تعذر تحميل التقارير: '+e.message)}
  finally{Busy(false)}
 }
 useEffect(()=>{load()},[section]);
 useEffect(()=>{Promise.all([supabase.from('profiles').select('id,full_name').eq('branch_id',profile.branch_id).order('full_name'),supabase.from('cash_boxes').select('id,name').eq('branch_id',profile.branch_id).order('name')]).then(([u,b])=>{Users(u.data||[]);CashBoxes(b.data||[])})},[profile.branch_id]);
 const invoices=data.invoices, vouchers=data.vouchers;
 const deliveryBase=invoices.filter(x=>x.invoice_type==='delivery'),nutritionBase=invoices.filter(x=>x.invoice_type==='nutrition');
 const paymentsBase=vouchers.filter(x=>x.voucher_type==='payment'),receiptsBase=vouchers.filter(x=>x.voucher_type==='receipt');
 const sum=(arr,key)=>arr.reduce((a,x)=>a+Number(x[key]||0),0);
 const rankCount=(arr,key)=>{const m=new Map();arr.forEach(x=>{const k=String(x[key]||'').trim();if(k)m.set(k,(m.get(k)||0)+1)});return [...m.entries()].sort((a,b)=>b[1]-a[1])};
 const rankedCustomer=rankCount(deliveryBase,'delivery_phone'),rankedEmployee=rankCount(nutritionBase,'nutrition_employee');
 const itemCounts=arr=>{const m=new Map();arr.forEach(inv=>(inv.invoice_items||[]).forEach(line=>m.set(line.item_name,(m.get(line.item_name)||0)+Number(line.quantity||0))));return [...m.entries()].sort((a,b)=>b[1]-a[1])};
 const deliveryItemsRank=itemCounts(deliveryBase),warehouseRequestedRank=rankCount(requested,'item_name');
 const warehouseReceivedRank=(()=>{const m=new Map();received.forEach(x=>m.set(x.item_name,(m.get(x.item_name)||0)+Number(x.quantity||0)));return [...m.entries()].sort((a,b)=>b[1]-a[1])})();
 const filterInvoices=arr=>arr.filter(x=>{const name=String(x.customer_name||x.nutrition_employee||'').toLowerCase(),phone=String(x.delivery_phone||''),items=(x.invoice_items||[]).map(y=>y.item_name.toLowerCase()).join(' ');if(filter.customerName&&!name.includes(filter.customerName.toLowerCase()))return false;if(filter.customerPhone&&!phone.includes(filter.customerPhone))return false;if(filter.employee&&!String(x.nutrition_employee||'').toLowerCase().includes(filter.employee.toLowerCase()))return false;if(filter.meal&&x.nutrition_meal!==filter.meal)return false;if(filter.itemName&&!items.includes(filter.itemName.toLowerCase()))return false;if(filter.userId&&x.created_by!==filter.userId)return false;if(filter.amount==='lt1000'&&Number(x.total)>=1000)return false;if(filter.amount==='gt1000'&&Number(x.total)<=1000)return false;return true});
 const delivery=filterInvoices(deliveryBase).filter(x=>filter.rank==='topCustomer'?x.delivery_phone===rankedCustomer[0]?.[0]:filter.rank==='lowCustomer'?x.delivery_phone===rankedCustomer.at(-1)?.[0]:filter.rank==='topItem'?x.invoice_items?.some(y=>y.item_name===deliveryItemsRank[0]?.[0]):true);
 const nutrition=filterInvoices(nutritionBase).filter(x=>filter.rank==='topEmployee'?x.nutrition_employee===rankedEmployee[0]?.[0]:filter.rank==='lowEmployee'?x.nutrition_employee===rankedEmployee.at(-1)?.[0]:true);
 const payments=paymentsBase.filter(x=>(!filter.userId||x.created_by===filter.userId)&&(!filter.cashBoxId||x.cash_box_id===filter.cashBoxId)&&(filter.voucherType==='all'||filter.voucherType==='payment'));
 const receipts=receiptsBase.filter(x=>(!filter.userId||x.created_by===filter.userId)&&(!filter.cashBoxId||x.cash_box_id===filter.cashBoxId)&&(filter.voucherType==='all'||filter.voucherType==='receipt'));
 const filteredRequested=requested.filter(x=>(!filter.category||x.category===filter.category)&&(!filter.itemName||x.item_name.toLowerCase().includes(filter.itemName.toLowerCase()))&&(filter.rank==='mostRequested'?x.item_name===warehouseRequestedRank[0]?.[0]:filter.rank==='leastRequested'?x.item_name===warehouseRequestedRank.at(-1)?.[0]:true));
 const filteredReceived=received.filter(x=>(!filter.category||x.category===filter.category)&&(!filter.itemName||x.item_name.toLowerCase().includes(filter.itemName.toLowerCase()))&&(filter.rank==='mostReceived'?x.item_name===warehouseReceivedRank[0]?.[0]:filter.rank==='leastReceived'?x.item_name===warehouseReceivedRank.at(-1)?.[0]:true));
 const violations=data.violations.filter(x=>(!filter.violator||String(x.violator_name||x.subject||'').toLowerCase().includes(filter.violator.toLowerCase()))&&(!filter.userId||x.reported_by===filter.userId));
 const requested=data.requested.flatMap(x=>(x.stock_daily_statement_items||[]).map(y=>({...y,category:x.category,date:x.statement_date,status:x.status})));
 const received=data.received.flatMap(x=>(x.stock_daily_receipt_items||[]).map(y=>({...y,category:x.category,date:x.receipt_date})));
 const invoiceRows=list=>list.map(x=><tr key={x.id}><td>{dateText(x.issue_date)}</td><td>{x.invoice_number||'—'}</td><td>{x.customer_name||x.nutrition_employee||'—'}</td><td>{x.nutrition_meal||'—'}</td><td>{statusText(x.status)}</td><td>{fmt(x.total)}</td><td>{x.status==='printed'?'مطبوعة':'قابلة للتعديل'}</td></tr>);
 const invoiceItemRows=list=>list.flatMap(inv=>(inv.invoice_items||[]).map((line,i)=><tr key={line.id||inv.id+'-'+i}><td>{dateText(inv.issue_date)}</td><td>{inv.invoice_number||'—'}</td><td>{line.item_name}</td><td>{fmt(line.quantity)}</td><td>{line.unit||'—'}</td><td>{fmt(line.unit_price)}</td><td>{fmt(line.line_total)}</td></tr>));
 const table=(headers,rows,empty='لا توجد بيانات في الفترة المحددة')=><div className="report-table-wrap"><table className="report-table"><thead><tr>{headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{rows.length?rows:<tr><td colSpan={headers.length} className="report-empty">{empty}</td></tr>}</tbody></table></div>;
 const card=(name,value,sub)=><div className="report-card" key={name}><small>{name}</small><b>{value}</b><small>{sub}</small></div>;
 const deliveryTotal=sum(delivery,'total'),nutritionTotal=sum(nutrition,'total'),paymentTotal=sum(payments,'amount'),receiptTotal=sum(receipts,'amount');
 const customerMap=new Map();
 delivery.forEach(x=>{const key=x.delivery_phone||x.customer_name||'غير محدد';const old=customerMap.get(key)||{name:x.customer_name||'عميل بدون اسم',phone:x.delivery_phone||'—',count:0,total:0};old.count++;old.total+=Number(x.total||0);customerMap.set(key,old)});
 const customers=[...customerMap.values()].sort((a,b)=>b.count-a.count);
 const voucherRows=vouchers.flatMap(v=>(v.financial_voucher_lines||[]).map(line=><tr key={line.id}><td>{dateText(v.voucher_date)}</td><td>{v.voucher_number}</td><td>{v.voucher_type==='payment'?'صرف':'قبض'}</td><td>{line.party_name}</td><td>{line.description}</td><td>{line.payment_method==='bank'?'تحويل بنكي':'نقداً'}</td><td>{fmt(line.amount)}</td></tr>));
 async function print(){try{await shareElementAsPdf(document.querySelector('.reports-content'),{filename:'reports-'+section+'-'+(reportFrom||'all')+'-'+reportTo,title:sectionNames[section]+' · '+reportPeriodLabel})}catch(e){ErrorMsg(e.message||'تعذر إنشاء أو مشاركة PDF')}}
 function exportCsv(){
  const rows=[...document.querySelectorAll('.reports-content table')].flatMap(t=>[...t.rows].map(r=>[...r.cells].map(c=>'"'+c.innerText.replace(/"/g,'""')+'"').join(',')));
  if(!rows.length){ErrorMsg('لا توجد بيانات للتصدير');return}
  const blob=new Blob(['\\uFEFF'+rows.join('\\n')],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='تقارير-'+section+'-'+(reportFrom||'all')+'-'+reportTo+'.csv';a.click();URL.revokeObjectURL(url);
 }
 const allCards=[card('فواتير التوصيل',delivery.length,'الإجمالي: '+fmt(deliveryTotal)),card('فواتير التغذية',nutrition.length,'الإجمالي: '+fmt(nutritionTotal)),card('سندات الصرف',payments.length,'الإجمالي: '+fmt(paymentTotal)),card('سندات القبض',receipts.length,'الإجمالي: '+fmt(receiptTotal)),card('أصناف مطلوبة',requested.length,'الكميات: '+fmt(sum(requested,'requested_quantity'))),card('أصناف واصلة',received.length,'الكميات: '+fmt(sum(received,'quantity'))),card('المخالفات',data.violations.length,'خلال الفترة المحددة'),card('صافي الحركة المالية',fmt(receiptTotal-paymentTotal),'القبض ناقص الصرف')];
 return <div className="reports-content">
  <div className="reports-hero"><div><small>مركز التحليل والمتابعة</small><h1>التقارير التفصيلية</h1><p>تقارير جميع الأقسام مع تحديد الفترة وعرض التفاصيل والطباعة.</p></div><span className="reports-hero-icon"><ChartNoAxesCombined/></span></div>
  <section className="records report-filters">
   <label>عرض التقارير خلال<select value={mode} onChange={e=>Mode(e.target.value)}><option value="day">يوم</option><option value="month">شهر</option><option value="range">الفترة من - إلى</option><option value="until">حتى اليوم</option></select></label>
   {mode==='day'&&<label>التاريخ<input type="date" value={from} onChange={e=>From(e.target.value)}/></label>}
   {mode==='month'&&<label>الشهر<input type="month" value={month} onChange={e=>Month(e.target.value)}/></label>}
   {mode==='range'&&<><label>من<input type="date" value={from} max={to||undefined} onChange={e=>From(e.target.value)}/></label><label>إلى<input type="date" value={to} min={from||undefined} onChange={e=>To(e.target.value)}/></label></>}
   <label className="report-section-select">القسم المطلوب<select value={section} onChange={e=>Section(e.target.value)}><option value="all">كل الأقسام - تقرير شامل</option><option value="delivery">التوصيل</option><option value="nutrition">التغذية</option><option value="warehouse">المخازن والبضاعة</option><option value="finance">الأستاذ العام - القبض والصرف</option><option value="violations">المخالفات</option><option value="customers">العملاء</option></select></label>
   <button className="primary" disabled={busy} onClick={load}><RefreshCw/> {busy?'جارٍ إعداد التقارير…':'عرض التقارير'}</button>
  </section>
  {error&&<div className="alert">{error}</div>}
  <div className="report-actions"><span>الفترة: {reportPeriodLabel}</span><div><button className="soft pdf-action" onClick={print}><FileText/> طباعة / PDF</button><button className="soft" onClick={exportCsv}>تصدير Excel / CSV</button></div></div>
  {section==='all'&&<><div className="report-grid">{allCards}</div>
   <section className="records report-section"><h2>ملخص الأقسام</h2>{table(['القسم','عدد السجلات','الإجمالي'],[
    <tr key="d"><td>التوصيل</td><td>{delivery.length}</td><td>{fmt(deliveryTotal)}</td></tr>,
    <tr key="n"><td>التغذية</td><td>{nutrition.length}</td><td>{fmt(nutritionTotal)}</td></tr>,
    <tr key="w"><td>المخازن - طلبات</td><td>{data.requested.length}</td><td>{fmt(sum(requested,'requested_quantity'))} كمية</td></tr>,
    <tr key="wr"><td>المخازن - استلام</td><td>{data.received.length}</td><td>{fmt(sum(received,'quantity'))} كمية</td></tr>,
    <tr key="p"><td>سندات الصرف</td><td>{payments.length}</td><td>{fmt(paymentTotal)}</td></tr>,
    <tr key="r"><td>سندات القبض</td><td>{receipts.length}</td><td>{fmt(receiptTotal)}</td></tr>,
    <tr key="v"><td>المخالفات</td><td>{data.violations.length}</td><td>—</td></tr>
   ])}</section>
   <section className="records report-section"><h2>فواتير التوصيل والتغذية</h2>{table(['التاريخ','رقم الفاتورة','العميل / العامل','الوجبة','الحالة','الإجمالي'],invoiceRows(invoices))}</section>
   <section className="records report-section"><h2>حركة المخازن</h2>{table(['التاريخ','القسم','الصنف','الوحدة','المطلوب','المستلم'],requested.map((x,i)=><tr key={x.id||i}><td>{x.date}</td><td>{categoryName[x.category]||x.category}</td><td>{x.item_name}</td><td>{x.unit}</td><td>{fmt(x.requested_quantity)}</td><td>{fmt(x.received_quantity)}</td></tr>))}</section>
   <section className="records report-section"><h2>الأستاذ العام</h2>{table(['التاريخ','رقم السند','النوع','المستفيد','البيان','طريقة الدفع','المبلغ'],voucherRows)}</section>
   <section className="records report-section"><h2>المخالفات</h2>{table(['التاريخ','اسم المخالف','الوصف','الحالة'],data.violations.map(x=><tr key={x.id}><td>{dateText(x.created_at)}</td><td>{x.violator_name||x.subject}</td><td>{x.description}</td><td>{statusText(x.status)}</td></tr>))}</section>
  </>}
  {section==='delivery'&&<><div className="report-grid">{card('عدد الفواتير',delivery.length,'خلال الفترة')}{card('إجمالي التوصيل',fmt(deliveryTotal),'قيمة الفواتير')}{card('عدد العملاء',customers.length,'عملاء لديهم طلبات')}{card('متوسط الفاتورة',fmt(delivery.length?deliveryTotal/delivery.length:0),'متوسط قيمة الطلب')}</div><section className="records report-section"><h2>فواتير التوصيل</h2>{table(['التاريخ','رقم الفاتورة','العميل','الوجبة','الحالة','الإجمالي'],invoiceRows(delivery))}</section><section className="records report-section"><h2>تفاصيل أصناف التوصيل</h2>{table(['التاريخ','الفاتورة','الصنف','الكمية','الوحدة','سعر الوحدة','الإجمالي'],invoiceItemRows(delivery))}</section></>}
  {section==='nutrition'&&<><div className="report-grid">{card('عدد الفواتير',nutrition.length,'خلال الفترة')}{card('إجمالي التغذية',fmt(nutritionTotal),'قيمة الفواتير')}{card('عدد العاملين',new Set(nutrition.map(x=>x.nutrition_employee).filter(Boolean)).size,'عاملون مسجلون')}{card('متوسط الفاتورة',fmt(nutrition.length?nutritionTotal/nutrition.length:0),'متوسط قيمة الطلب')}</div><section className="records report-section"><h2>فواتير التغذية</h2>{table(['التاريخ','رقم الفاتورة','العامل','نوع الوجبة','الحالة','الإجمالي'],invoiceRows(nutrition))}</section><section className="records report-section"><h2>تفاصيل أصناف التغذية</h2>{table(['التاريخ','الفاتورة','الصنف','الكمية','الوحدة','سعر الوحدة','الإجمالي'],invoiceItemRows(nutrition))}</section></>}
  {section==='warehouse'&&<><div className="report-grid">{card('بيانات الطلب',data.requested.length,'كشوف طلب')}{card('أصناف مطلوبة',requested.length,'إجمالي الكميات: '+fmt(sum(requested,'requested_quantity')))}{card('كشوف الاستلام',data.received.length,'كشوف استلام')}{card('أصناف مستلمة',received.length,'إجمالي الكميات: '+fmt(sum(received,'quantity')))}</div><section className="records report-section"><h2>تفاصيل البضاعة المطلوبة</h2>{table(['التاريخ','القسم','الصنف','الوحدة','المطلوب','المستلم','الملاحظات'],requested.map((x,i)=><tr key={x.id||i}><td>{x.date}</td><td>{categoryName[x.category]||x.category}</td><td>{x.item_name}</td><td>{x.unit}</td><td>{fmt(x.requested_quantity)}</td><td>{fmt(x.received_quantity)}</td><td>{x.requested_notes||x.received_notes||'—'}</td></tr>))}</section><section className="records report-section"><h2>تفاصيل البضاعة الواصلة</h2>{table(['التاريخ','القسم','الصنف','الوحدة','الكمية الواصلة','الملاحظات'],received.map((x,i)=><tr key={x.id||i}><td>{x.date}</td><td>{categoryName[x.category]||x.category}</td><td>{x.item_name}</td><td>{x.unit}</td><td>{fmt(x.quantity)}</td><td>{x.notes||'—'}</td></tr>))}</section></>}
  {section==='finance'&&<><div className="report-grid">{card('سندات الصرف',payments.length,'الإجمالي: '+fmt(paymentTotal))}{card('سندات القبض',receipts.length,'الإجمالي: '+fmt(receiptTotal))}{card('صافي الحركة',fmt(receiptTotal-paymentTotal),'القبض ناقص الصرف')}{card('عدد البنود',vouchers.reduce((n,v)=>n+(v.financial_voucher_lines||[]).length,0),'تفاصيل السندات')}</div><section className="records report-section"><h2>تفاصيل سندات القبض والصرف</h2>{table(['التاريخ','رقم السند','النوع','المستفيد','البيان','طريقة الدفع','المبلغ'],voucherRows)}</section></>}
  {section==='violations'&&<><div className="report-grid">{card('عدد المخالفات',data.violations.length,'خلال الفترة')}{card('مفتوحة',data.violations.filter(x=>x.status==='open').length,'تحتاج متابعة')}{card('قيد المراجعة',data.violations.filter(x=>x.status==='reviewing').length,'قيد الإجراء')}{card('تمت معالجتها',data.violations.filter(x=>x.status==='resolved').length,'مغلقة بالمعالجة')}</div><section className="records report-section"><h2>سجل المخالفات التفصيلي</h2>{table(['التاريخ','اسم المخالف','العنوان','التفاصيل','الحالة','المرفق'],data.violations.map(x=><tr key={x.id}><td>{dateText(x.created_at)}</td><td>{x.violator_name||'—'}</td><td>{x.subject}</td><td>{x.description}</td><td>{statusText(x.status)}</td><td>{x.attachment_path?'مرفق محفوظ':'—'}</td></tr>))}</section></>}
  {section==='customers'&&<><div className="report-grid">{card('عدد العملاء',customers.length,'لديهم فواتير توصيل')}{card('عدد الطلبات',delivery.length,'طلبات التوصيل')}{card('إجمالي المشتريات',fmt(deliveryTotal),'قيمة الطلبات المعتمدة')}</div><section className="records report-section"><h2>العملاء وعدد الطلبات وإجمالي المشتريات</h2>{table(['اسم العميل','رقم الهاتف','عدد الطلبات','إجمالي المشتريات'],customers.map((x,i)=><tr key={x.phone+'-'+i}><td>{x.name}</td><td>{x.phone}</td><td>{x.count}</td><td>{fmt(x.total)}</td></tr>))}</section></>}
 </div>;
}

function App(){
const[session,S]=useState(null),[profile,P]=useState(null),[sectionPermissions,SetSectionPermissions]=useState([]),[loading,L]=useState(true),[username,E]=useState(()=>localStorage.getItem('romansiah_last_username')||''),[password,W]=useState(''),[showPassword,ShowPassword]=useState(false),[error,X]=useState(''),[busy,B]=useState(false),[page,T]=useState(()=>localStorage.getItem('romansiah_page')||'home'),[active,A]=useState(()=>localStorage.getItem('romansiah_active')||null),[rows,R]=useState([]),[query,Q]=useState(''),[modal,M]=useState(false),[toast,Z]=useState(''),[form,F]=useState({subject:'',description:'',customer:'',total:'',notes:'',violation_type:'سلوكية',severity:'متوسطة',location:''}),[violationFile,ViolationFile]=useState(null),[notifications,Notifications]=useState([]),[notificationsOpen,NotificationsOpen]=useState(false);
useEffect(()=>{if(session?.user?.id){localStorage.setItem('romansiah_page',page);if(active)localStorage.setItem('romansiah_active',active);else localStorage.removeItem('romansiah_active');}},[page,active,session?.user?.id]);
const suppressHistory=useRef(false);
useEffect(()=>{if(suppressHistory.current){suppressHistory.current=false;return}window.history.pushState({romansiah:true,page,active},'',window.location.pathname+window.location.search+'#'+page+(active?'-'+active:''))},[page,active]);
useEffect(()=>{const onBack=e=>{if(modal){M(false);suppressHistory.current=true;return}suppressHistory.current=true;if(e.state?.romansiah){T(e.state.page||'home');A(e.state.active||null)}else{T('home');A(null)}};window.addEventListener('popstate',onBack);return()=>window.removeEventListener('popstate',onBack)},[modal]);
useEffect(()=>{if(!session?.user?.id||!profile?.id)return;const key='romansiah_greeting_at_'+profile.id;const check=()=>{if(document.visibilityState==='hidden')return;const last=Number(localStorage.getItem(key)||0),now=Date.now();if(!last||now-last>=3600000){const h=new Date().getHours();Z(h>=5&&h<12?'صباح الخير يارومانسي':h>=12&&h<18?'أهلاً يارومانسي':'مساء الخير يارومانسي');localStorage.setItem(key,String(now));setTimeout(()=>Z(''),4500)}};check();const timer=setInterval(check,60000);document.addEventListener('visibilitychange',check);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check)}},[session?.user?.id,profile?.id]);
useEffect(()=>{if(!supabase){L(false);return}supabase.auth.getSession().then(({data})=>{S(data.session);if(data.session)loadProfile(data.session.user.id);else L(false)});const{data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>{S(s);if(s)loadProfile(s.user.id);else{P(null);L(false)}});return()=>subscription.unsubscribe()},[]);
async function loadProfile(id){L(true);const{data,error}=await supabase.from('profiles').select('id,full_name,role,is_active,branch_id,department_id,cash_box_id').eq('id',id).maybeSingle();P(data||null);if(error)X(error.message);const{data:perms}=await supabase.from('user_section_permissions').select('section_key,can_access').eq('user_id',id);SetSectionPermissions(perms||[]);L(false)}
async function auth(e){e.preventDefault();B(true);X('');try{const raw=username.trim();const phone=raw.replace(/[^0-9]/g,'');const clean=/^\d{7,15}$/.test(phone)?phone:raw.toLowerCase();if(!/^\d{7,15}$/.test(clean)&&!/^[a-z0-9._-]{3,32}$/.test(clean))throw new Error('أدخل رقم الهاتف الصحيح.');localStorage.setItem('romansiah_last_username',raw);const{error}=await supabase.auth.signInWithPassword({email:clean+'@romansiah.app',password});if(error)throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة.')}catch(e){X(e.message)}finally{B(false)}}
async function logout(){await supabase.auth.signOut();T('home');A(null);localStorage.removeItem('romansiah_page');localStorage.removeItem('romansiah_active');['delivery','nutrition'].forEach(k=>{localStorage.removeItem('romansiah_draft_'+k);localStorage.removeItem('romansiah_current_invoice_'+k)})}
async function loadNotifications(){if(!profile?.id)return;const {data,error}=await supabase.from('user_notifications').select('id,title,body,created_at,read_at').eq('recipient_id',profile.id).order('created_at',{ascending:false}).limit(30);if(!error)Notifications(data||[])}
async function markNotificationRead(id){const {error}=await supabase.from('user_notifications').update({read_at:new Date().toISOString()}).eq('id',id).eq('recipient_id',profile.id);if(!error)Notifications(old=>old.map(n=>n.id===id?{...n,read_at:new Date().toISOString()}:n))}
async function markAllNotificationsRead(){const {error}=await supabase.from('user_notifications').update({read_at:new Date().toISOString()}).eq('recipient_id',profile.id).is('read_at',null);if(!error)Notifications(old=>old.map(n=>({...n,read_at:n.read_at||new Date().toISOString()})))}
useEffect(()=>{if(!profile?.id||!session?.user?.id)return;loadNotifications();const channel=supabase.channel('user-notifications-'+profile.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'user_notifications',filter:'recipient_id=eq.'+profile.id},payload=>{const n=payload.new;Notifications(old=>[n,...old].slice(0,30));Z(n.title+' · '+n.body);setTimeout(()=>Z(''),4500)}).subscribe();return()=>{supabase.removeChannel(channel)}},[profile?.id,session?.user?.id]);
async function load(id){if(sectionPermissions.find(x=>x.section_key===id)?.can_access===false){X('ليس لديك صلاحية لاستخدام هذا القسم');return}A(id);T('module');Q('');let table=id==='warehouse'?'stock_requests':id==='violations'?'violations':'invoices';let q=supabase.from(table).select('*').eq('branch_id',profile.branch_id).order('created_at',{ascending:false}).limit(100);if(id==='delivery'||id==='nutrition')q=q.eq('invoice_type',id);const{data,error}=await q;R(data||[]);if(error)X('تعذر تحميل السجلات: '+error.message)}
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
   payload={...common,reported_by:profile.id,subject:form.subject,violator_name:form.subject,description:form.description,violation_type:form.violation_type,severity:form.severity,location:form.location||null,attachment_path:uploadedPath};
  }else if(active==='warehouse'){
   table='stock_requests';payload={...common,requested_by:profile.id,notes:form.notes};
  }else{
   table='invoices';payload={...common,created_by:profile.id,invoice_type:active,status:'pending',department_id:profile.department_id,cash_box_id:profile.cash_box_id,customer_name:form.customer||null,total:Number(form.total||0),notes:form.notes||null};
  }
  const {error}=await supabase.from(table).insert(payload);
  if(error){if(uploadedPath)await supabase.storage.from('violation-evidence').remove([uploadedPath]);throw error}
  M(false);Z('تم حفظ العملية');setTimeout(()=>Z(''),2500);
  F({subject:'',description:'',customer:'',total:'',notes:'',violation_type:'سلوكية',severity:'متوسطة',location:''});ViolationFile(null);load(active);
 }catch(e){X('تعذر الحفظ: '+(e.message||'حدث خطأ'))}
 finally{B(false)}
}
async function updateViolationStatus(row,status){const {error}=await supabase.from('violations').update({status,updated_at:new Date().toISOString()}).eq('id',row.id).eq('branch_id',profile.branch_id);if(error)X('تعذر تحديث حالة المخالفة: '+error.message);else{Z('تم تحديث حالة المخالفة');load('violations')}}
const filtered=useMemo(()=>rows.filter(r=>JSON.stringify(r).toLowerCase().includes(query.toLowerCase())),[rows,query]);
if(loading)return <div className="splash"><div className="mark"><img src="./icon.svg?v=6" alt="شعار الرومانسية"/></div><p>جاري تجهيز النظام…</p></div>;
if(!configured)return <div className="splash"><div className="mark"><img src="./icon.svg?v=6" alt="شعار الرومانسية"/></div><h2>الرومانسية</h2><p>يلزم إعداد اتصال قاعدة البيانات.</p></div>;
if(!session)return <div className="login-premium"><div className="login-visual"><div className="login-brand"><div className="login-emblem"><img src="./icon.svg?v=7" alt="الرومانسية"/></div><span>ROMANSIAH</span></div><div className="login-visual-copy"><small>نظام الإدارة والتشغيل</small><h1>إدارة أذكى،<br/>وتجربة أرقى.</h1><p>منصة موحدة لتنظيم عمليات المطعم ومتابعة تفاصيل العمل اليومية بكل وضوح.</p><div className="login-visual-line"><span></span><span></span><span></span></div></div><div className="login-visual-footer">إدارة • تشغيل • متابعة</div></div><div className="login-panel"><form className="login-form-premium" onSubmit={auth}><div className="login-mobile-brand"><div className="login-emblem"><img src="./icon.svg?v=7" alt="الرومانسية"/></div><span>الرومانسية</span></div><div className="login-kicker">مرحباً بعودتك</div><h2>تسجيل الدخول</h2><p className="login-subtitle">أدخل بيانات حسابك للوصول إلى لوحة الإدارة.</p><label>رقم الهاتف / اسم المستخدم<div className="login-input"><UserRound/><input type="tel" inputMode="tel" value={username} onChange={e=>E(e.target.value)} required autoComplete="username" placeholder="أدخل رقم الهاتف"/></div></label><label>كلمة المرور<div className="login-input"><LockKeyhole/><input type={showPassword?"text":"password"} value={password} onChange={e=>W(e.target.value)} required autoComplete="current-password" placeholder="أدخل كلمة المرور"/><button type="button" className="password-toggle" aria-label={showPassword?"إخفاء كلمة المرور":"إظهار كلمة المرور"} onClick={()=>ShowPassword(x=>!x)}>{showPassword?<EyeOff/>:<Eye/>}</button></div></label>{error&&<div className="alert">{error}</div>}<button className="login-submit" disabled={busy}>{busy?'يرجى الانتظار…':'دخول إلى النظام'}<ArrowUpLeft/></button><small className="login-secure">دخول آمن ومخصص لموظفي الرومانسية</small></form><div className="login-copyright">© الرومانسية — نظام الإدارة والتشغيل</div></div></div>
if(!profile)return <div className="splash"><div className="mark"><img src="./icon.svg?v=6" alt="شعار الرومانسية"/></div><h2>الحساب بانتظار اعتماد المدير</h2><p>تم تسجيل الدخول، لكن ملف الموظف غير مرتبط بحسابك. اطلب من المدير إضافة ملفك وتحديد الفرع والقسم والصندوق.</p><button className="primary" onClick={logout}>تسجيل الخروج</button></div>;
if(!profile.is_active)return <div className="splash"><h2>الحساب غير مفعّل</h2><button className="primary" onClick={logout}>تسجيل الخروج</button></div>;
const first=(profile.full_name||'المستخدم').split(' ')[0],current=modules.find(x=>x.id===active),canAccess=id=>sectionPermissions.find(x=>x.section_key===id)?.can_access!==false,hour=new Date().getHours(),welcome=hour>=5&&hour<12?'صباح الخير يارومانسي':hour>=12&&hour<18?'أهلاً يارومانسي':'مساء الخير يارومانسي';
return <div className="app"><aside className="sidebar"><div className="sidebrand"><div className="mark mini"><img src="./icon.svg?v=6" alt="شعار الرومانسية"/></div><div><b>الرومانسية</b><small>نظام الإدارة والتشغيل</small></div></div><small className="nav-caption">القائمة الرئيسية</small><button className={page==='home'?'navitem chosen':'navitem'} onClick={()=>{T('home');A(null)}}><Home/>الرئيسية</button>{modules.filter(m=>canAccess(m.id)).map(m=><button key={m.id} className={active===m.id?'navitem chosen':'navitem'} onClick={()=>m.id==='documents'?T('documents'):['delivery','nutrition','warehouse'].includes(m.id)?(A(m.id),T('operations')):load(m.id)}><m.icon/>{m.title}<ChevronLeft className="arr"/></button>)}<small className="nav-caption gap-top">الحساب</small><button className={page==='reports'?'navitem chosen':'navitem'} onClick={()=>T('reports')}><ChartNoAxesCombined/>التقارير</button><button className={page==='profile'?'navitem chosen':'navitem'} onClick={()=>T('profile')}><UserRound/>حسابي</button>{['owner','manager'].includes(profile.role)&&<button className={page==='file'?'navitem chosen':'navitem'} onClick={()=>T('file')}><FileText/>الملف</button>}<div className="side-user"><span>{first[0]}</span><div><b>{profile.full_name}</b><small>{profile.role}</small></div><button onClick={logout}><LogOut/></button></div></aside>
<div className="main"><header><div><small>الرئيسية</small>{current&&<><ChevronLeft/><b>{current.title}</b></>}</div><div className="head-actions"><span>● الفرع الحالي</span><div className="notification-wrap"><button className="notification-trigger" aria-label="الإشعارات" onClick={()=>{NotificationsOpen(x=>!x);if(!notifications.length)loadNotifications()}}><Bell/>{notifications.some(n=>!n.read_at)&&<b>{notifications.filter(n=>!n.read_at).length}</b>}</button>{notificationsOpen&&<div className="notification-panel"><div className="notification-panel-head"><b>الإشعارات</b><button onClick={markAllNotificationsRead}>تحديد الكل كمقروء</button></div>{notifications.length?notifications.map(n=><button key={n.id} className={'notification-item '+(!n.read_at?'unread':'')} onClick={()=>markNotificationRead(n.id)}><b>{n.title}</b><span>{n.body}</span><small>{new Date(n.created_at).toLocaleString('ar-YE')}</small></button>):<p className="notification-empty">لا توجد إشعارات حتى الآن.</p>}</div>}</div><i>{first[0]}</i></div></header><main className="content">
{page==='home'&&<div className="dashboard-premium"><section className="dashboard-welcome"><div className="dashboard-welcome-copy"><span className="dashboard-overline"><i/> لوحة التحكم الرئيسية</span><h1>{welcome} <span>👋</span></h1><p>تابع أعمال المطعم وأدر عملياتك اليومية من مكان واحد.</p><div className="dashboard-date"><CheckCircle2/> مساحة عملك جاهزة اليوم</div></div><div className="dashboard-welcome-art"><div className="welcome-ring ring-a"/><div className="welcome-ring ring-b"/><div className="welcome-monogram"><img src="./icon.svg?v=7" alt=""/></div><span>✦</span></div></section><div className="dashboard-section-head"><div><small>مساحة العمل</small><h2>أقسام النظام</h2><p>اختر القسم للبدء ومتابعة التفاصيل.</p></div><span>{modules.filter(m=>canAccess(m.id)).length.toString().padStart(2,'0')} أقسام متاحة</span></div><div className="dashboard-grid">{modules.filter(m=>canAccess(m.id)).map((m,i)=><button className="dashboard-tile" key={m.id} onClick={()=>m.id==='documents'?T('documents'):['delivery','nutrition','warehouse'].includes(m.id)?(A(m.id),T('operations')):load(m.id)}><span className={'dashboard-tile-icon '+m.color}><m.icon/></span><span className="dashboard-tile-copy"><small>القسم 0{i+1}</small><b>{m.title}</b><em>{m.desc}</em></span><span className="dashboard-tile-arrow"><ArrowUpLeft/></span></button>)}</div><div className="dashboard-bottom-note"><span><ShieldCheck/></span><div><b>كل شيء في مكان واحد</b><small>إدارة منظمة للعمليات اليومية، مع صلاحيات مخصصة لكل مستخدم.</small></div><CheckCircle2/></div></div>}
{page==='module'&&current&&<><div className="page-title"><div><small>إدارة العمليات</small><h1>{current.title}</h1><p>{current.desc}</p></div><button className="primary add" onClick={()=>M(true)}><Plus/> {active==='violations'?'إنشاء مخالفة جديدة':active==='warehouse'?'طلب بضاعة':'إنشاء عملية'}</button></div><div className="toolbar"><div className="search"><Search/><input value={query} onChange={e=>Q(e.target.value)} placeholder="ابحث في السجلات…"/></div><button className="soft" onClick={()=>load(active)}><RefreshCw/> تحديث</button></div><section className="records"><div className="records-head"><b>آخر العمليات</b><small>{filtered.length} سجل</small></div>{filtered.length===0?<div className="empty"><ClipboardList/><b>لا توجد سجلات بعد</b><small>{active==='violations'?'سجّل أول مخالفة لتبدأ المتابعة والمعالجة.':'ابدأ بإضافة أول عملية في هذا القسم.'}</small><button className="soft" onClick={()=>M(true)}><Plus/> {active==='violations'?'تسجيل مخالفة':'إضافة عملية'}</button></div>:active==='violations'?<div className="violations-list">{filtered.map(r=><article className="violation-card" key={r.id}><div className="violation-card-top"><span className="violation-mark"><ShieldCheck/></span><div className="violation-main"><b>{r.violator_name||r.subject}</b><small>{r.violation_type||'مخالفة'} · {r.location||'القسم غير محدد'} · {new Date(r.created_at).toLocaleString('ar-YE')}</small></div><span className={'severity-pill severity-'+(r.severity||'متوسطة')}>{r.severity||'متوسطة'}</span></div><p>{r.description}</p><div className="violation-card-foot"><span className="status">{labels[r.status]||'مفتوحة'}</span><label>تحديث الحالة<select value={r.status||'open'} onChange={e=>updateViolationStatus(r,e.target.value)}><option value="open">مفتوحة</option><option value="reviewing">قيد المراجعة</option><option value="resolved">تمت المعالجة</option><option value="dismissed">مغلقة</option></select></label>{r.attachment_path&&<button className="soft" onClick={async()=>{const {data,error}=await supabase.storage.from('violation-evidence').createSignedUrl(r.attachment_path,300);if(error)X('تعذر فتح الدليل: '+error.message);else window.open(data.signedUrl,'_blank','noopener,noreferrer')}}><FileText/> عرض الدليل</button>}</div></article>)}</div>:filtered.map(r=><div className="record" key={r.id}><FileText/><div><b>{r.subject||r.customer_name||(active==='warehouse'?'طلب مخزون':'عملية '+r.id.slice(0,7))}</b><small>{new Date(r.created_at).toLocaleDateString('ar-YE')} · {r.notes||r.description||'بدون ملاحظات'}</small></div><span className="status">{labels[r.status]||r.status||'جديد'}</span>{r.total>0&&<b>{Number(r.total).toLocaleString('en-US')}</b>}</div>)}</section></>}
{page==='documents'&&canAccess('documents')&&<Documents profile={profile}/>}
{page==='file'&&<FileCenter profile={profile} logout={logout}/>}
{page==='operations'&&canAccess(active)&&<Operations type={active} profile={profile}/>}
{page==='profile'&&<><div className="page-title"><div><small>الحساب</small><h1>الملف الشخصي</h1><p>بيانات حسابك وارتباطك التشغيلي.</p></div></div><section className="profile"><div className="profile-avatar">{first[0]}</div><h2>{profile.full_name}</h2><span>{profile.role}</span><hr/><p>اسم المستخدم: {session.user.email?.split("@")[0]}</p><p>حالة الحساب: نشط</p><button className="soft" onClick={logout}><LogOut/> تسجيل الخروج</button></section></>}
{page==='reports'&&canAccess('reports')&&<Reports profile={profile}/>}
</main></div><nav className="mobile-nav"><button onClick={()=>{T('home');A(null)}} className={page==='home'?'on':''}><Home/>الرئيسية</button>{['owner','manager'].includes(profile.role)?<button onClick={()=>T('file')} className={page==='file'?'on':''}><FileText/>الملف</button>:<button onClick={()=>T('profile')} className={page==='profile'?'on':''}><UserRound/>حسابي</button>}{canAccess('reports')&&<button onClick={()=>T('reports')} className={page==='reports'?'on':''}><ChartNoAxesCombined/>التقارير</button>}</nav>
{modal&&<section className="records operation-form violation-create-panel"><form onSubmit={save}><div className="modal-head"><div><small>إضافة سجل جديد</small><h2>{active==='violations'?'بيان المخالفة':active==='warehouse'?'طلب بضاعة':'إنشاء '+current.title}</h2></div><button type="button" onClick={()=>M(false)}><X/></button></div>{active==='violations'?<><label>اسم المخالف<input required value={form.subject} onChange={e=>F({...form,subject:e.target.value})} placeholder="اكتب اسم المخالف"/></label><label>تفاصيل المخالفة<textarea required rows="4" value={form.description} onChange={e=>F({...form,description:e.target.value})} placeholder="اكتب تفاصيل المخالفة بوضوح…"/></label><label>رفع صورة أو فيديو<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" onChange={e=>{const file=e.target.files?.[0]||null;if(file&&file.size>50*1024*1024){X('حجم الملف يجب ألا يتجاوز 50 ميجابايت');e.target.value='';ViolationFile(null);return}X('');ViolationFile(file)}}/>{violationFile&&<small className="violation-file-name">{violationFile.name} · {(violationFile.size/1024/1024).toFixed(1)} MB</small>}<small className="hint">الحد الأقصى لحجم الملف 50 ميجابايت.</small></label><div className="auto-note">سيتم تسجيل الفرع ووقت المخالفة واسم المستخدم الذي سجّلها تلقائياً.</div></>:active==='warehouse'?<label>الأصناف والكميات المطلوبة<textarea rows="4" value={form.notes} onChange={e=>F({...form,notes:e.target.value})} placeholder="اكتب الأصناف والكميات المطلوبة…"/></label>:<><label>اسم المستلم / الجهة<input value={form.customer} onChange={e=>F({...form,customer:e.target.value})}/></label><label>الإجمالي<input type="number" min="0" step=".01" value={form.total} onChange={e=>F({...form,total:e.target.value})}/></label><label>ملاحظات<textarea rows="3" value={form.notes} onChange={e=>F({...form,notes:e.target.value})}/></label><div className="auto-note"><CheckCircle2/> الفرع والقسم والصندوق تؤخذ تلقائياً من ملفك الوظيفي.</div></>}{error&&<div className="alert">{error}</div>}<div className="modal-actions"><button type="button" className="soft" onClick={()=>M(false)}>إلغاء</button><button className="primary" disabled={busy}>{busy?'جارٍ الحفظ…':active==='violations'?'حفظ المخالفة':'حفظ العملية'}</button></div></form></section>}{toast&&<div className="toast">{toast}</div>}</div>
}
createRoot(document.getElementById('root')).render(<App/>);