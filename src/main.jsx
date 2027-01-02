import {fetchOperationalInvoiceSales,operationalInvoiceSales,isRecordedSale} from './operational-invoice-sales.js';
import {invoiceCreationToday,canChooseInvoiceDate,invoiceCreationDate} from './invoice-creation-date.js';
import JournalAccountStatement from './journal-account-statement.jsx';
import ManagerDraftPrint from './manager-draft-print.jsx';
import {isManagerDraftPrintable} from './manager-draft-print.js';
import {fetchCashboxCounterMovements,cashboxCounterNet,cashboxCounterEntry} from './cashbox-counter-movements.js';
import {enteredLocked,documentEnteredLocked,enteredLockMessage} from './entered-lock.js';
import DepartmentInvoiceMatches from "./department-invoice-matches.jsx";
import DepartmentInvoiceReport from "./department-invoice-report.jsx";
import {accessibleReports,SPECIAL_REPORTS} from "./report-catalog.js";
import {TeamActivityReport,CatalogReport} from "./extra-reports.jsx";
import {deviceId,isAndroidPhone,updateBadge} from "./device-access.js";
import MoneyInput from "./money-input.jsx";
import CashierReconciliation from './cashier-reconciliation';
import TeamMessages from './team-messages';
import {shouldMuteTeamNotification} from './team-conversation-presence.js';
import {useTeamCall,TeamCallOverlay} from './team-calls';
import PendingEntries from './pending-entries';
import {MessageCircle,Calculator} from 'lucide-react';
import {findFuelSaleRecipe,isForbiddenFuelHalf} from './fuel-portions.js';
import {useManufacturingReviewSync,FORM_REVIEW_CHANGED} from './manufacturing-review-sync.js';
import {canonicalFormMaterial,importedFormRecipe,isFormRecipe,formKey} from './manufacturing-form-catalog.js';
import ManufacturingFormReview from './manufacturing-form-review.jsx';
import {buildPackagingSalesIndex,modelMaterialConsumption} from './sales-packaging.js';
// Android notification sound build trigger
// Trigger rebuild for verified notification audio asset
import React,{useEffect,useMemo,useState,useRef,useId}from'react';
import { AppLauncher } from '@capacitor/app-launcher';
import { App as CapacitorApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import{createRoot}from'react-dom/client';
import {createPortal} from 'react-dom';
import {modelMaterialIdentity,modelMaterialKey,modelMaterialName} from './model-material-identity.js';
import{SpeechRecognition}from'@capacitor-community/speech-recognition';
import{configured,supabase}from'./supabase';
import{Check,Home,UserRound,ChartNoAxesCombined,Bike,UtensilsCrossed,Lightbulb,PackageOpen,ShieldCheck,ReceiptText,LogOut,LockKeyhole,Eye,EyeOff,ArrowUpLeft,Plus,Search,ChevronLeft,Boxes,ClipboardList,CheckCircle2,RefreshCw,Bell,FileText,X,Mic,Trash2,Wallet,Pencil,Smartphone,ArrowLeftRight,CircleDollarSign,Printer,PackageCheck,X as CloseIcon}from'lucide-react';
import Operations from './operations';
import {ADDONS_DEPARTMENT,COLD_DRINKS_DEPARTMENT,isAddonsDepartment,isColdDrinksDepartment,isGrillDepartment,departmentReportName,departmentNames,departmentStorageName,flavorAddonSales,coldDrinksItems,coldDrinksSales,isFalafelTransferredMaterial,isChipsTakeawaySale,isArabicBread,canonicalGrillMaterial,departmentProductName,departmentProductUnit,correctedDepartmentRecipes,correctedIncomingMaterials,isHotDrinksDepartment,hotDrinksItems,hotDrinksSales,canonicalHotDrinksMaterial} from './manufacturing-departments';
import {buildSalesEquivalentIndex,salesEquivalents} from './sales-equivalents';
import SalesEquivalentCell from './sales-equivalent-cell';
import {manufacturingVariance,varianceStatus,manufacturingVarianceRowClass,finalizeManufacturingReportRow,manufacturingReportRowVisible,productionReportStatus} from './manufacturing-variance';
import ManufacturingVarianceCards,{VarianceQuantity} from './manufacturing-variance-cards';
import ManufacturingPeriodFilter from './manufacturing-period-filter';
import {makeManufacturingPeriod,asManufacturingPeriod,manufacturingPeriodBounds,fetchManufacturingPeriodRows,periodDayCount,periodLabel,manufacturingEntryDate} from './manufacturing-period';
import {isFalafelDepartment,getFalafelStandard,falafelRecipeCatalog,falafelIncomingMaterials,falafelStandardMaterials,falafelStandards,canonicalFalafelMaterial,calculateTaamiyaBalance,isFalafelMaterial,canonicalTaamiyaRawName,isTaamiyaProductionProduct} from './manufacturing-standards';
import ItemCatalog from './item-catalog';
import DepartmentMovements,{MovementStatement} from './department-movements';
import SalesPasteEntry from './sales-paste-entry';
import PosSalesReports from './pos-sales-reports';
import WarehouseManagement from './warehouse-management';
import {departmentSalesCatalog} from './sales-paste';
import {dayShift,grossQuantity,issueQuantities,warehouseItems,warehouseHistory,dailyOrderIssueTotals,carriedMaterialRows,departmentOpeningIssues,departmentActualUsage} from './stocktake-balances';
import { shareElementAsPdf } from './pdf';
import html2canvas from 'html2canvas';
import { getPairedPrinters, printEscPos } from './printer';
import'./style.css';
const isManagerRole=role=>['owner','manager','admin','administrator','مدير','المدير'].includes(String(role||'').trim().toLowerCase());
const isGeneralManagerRole=role=>['owner','مالك','المدير العام'].includes(String(role||'').trim().toLowerCase());
const localDate=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
function DeliveryMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 29h23l5-10h5l3 10v5H7z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><path d="M13 29l4-9h11l4 9M9 17h10M12 12h7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/><circle cx="15" cy="35" r="4" fill="none" stroke="currentColor" strokeWidth="2.4"/><circle cx="36" cy="35" r="4" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M33 13h7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg>}
function NutritionMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 24h34c-1 11-8 17-17 17S8 35 7 24Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><path d="M12 19c2-4 5-5 8-3 2-6 8-7 11-2 4-2 7 0 8 5M24 10V6M18 13l-3-3M31 13l3-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/><path d="M14 31h20" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>}
function WarehouseMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="m5 17 19-10 19 10v23H5z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><path d="M5 17h38M15 40V25h18v15M19 29h10M19 34h10M24 7v10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"/><path d="m18 12 6 5 6-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg>}
function ViolationMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5 40 11v11c0 10-6 17-16 21C14 39 8 32 8 22V11z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><path d="M24 15v11M24 32v1" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/><path d="m17 8 7-3 7 3" fill="none" stroke="currentColor" strokeWidth="2"/></svg>}
function LedgerMark(){return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 6h22l7 7v29H10z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><path d="M32 6v8h7M17 21h15M17 27h15M17 33h9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/><path d="M6 12v31h26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg>}
const modules=[{id:'department_invoice_matches',title:'مطابقة فواتير الأقسام',desc:'مطابقة الفواتير اليومية لكل قسم',icon:ReceiptText,color:'gold'},{id:'warehouse_management',title:'إدارة المخزون',desc:'دليل الأصناف وأوامر الصرف المخزني',icon:Boxes,color:'blue'},{id:'sales',title:'المبيعات',desc:'الأصناف وتقارير المبيعات والأسعار',icon:ChartNoAxesCombined,color:'green'},{id:'delivery',title:'التوصيل',desc:'طلبات وفواتير التوصيل',icon:DeliveryMark,color:'red'},{id:'nutrition',title:'التغذية',desc:'طلبات وعمليات التغذية',icon:NutritionMark,color:'orange'},{id:'warehouse',title:'البضاعة',desc:'البضاعة المطلوبة والواصلة',icon:WarehouseMark,color:'blue'},{id:'violations',title:'المخالفات',desc:'التسجيل والمتابعة والمعالجة',icon:ViolationMark,color:'green'},{id:'documents',title:'الأستاذ العام',desc:'سندات القبض والصرف والقيود المالية',icon:LedgerMark,color:'gold'},{id:'wallets',title:'المحافظ الإلكترونية',desc:'إدارة حسابات المحافظ الشخصية من مكان واحد',icon:Wallet,color:'purple'},{id:'team_messages',title:'تواصل الفريق',desc:'إرسال واستلام الرسائل',icon:MessageCircle,color:'teal'},{id:'cashier_reconciliation',title:'مطابقة صندوق الكاشير',desc:'مطابقة المبيعات والنقدية والمحافظ',icon:Calculator,color:'purple'},{id:'stocktake_reports',title:'إدارة التصنيع',desc:'إدارة نماذج التصنيع وكميات المواد والمبيعات',icon:ClipboardList,color:'orange'},{id:'purchases',title:'المشتريات',desc:'فواتير الشراء والموردين',icon:ReceiptText,color:'orange'}];
const permissionActionLabels={create:'الإضافة',edit:'التعديل',delete:'الحذف',print:'الطباعة',reprint:'إعادة الطباعة',view:'العرض'};
const permissionScopeLabels={all:'',own:'ما يخص المستخدم',others:'ما يخص المستخدمين الآخرين'};
const permissionCatalog=[
 {key:'department_invoice_matches',label:'مطابقة فواتير الأقسام',items:[{key:'matches',label:'مطابقات الأقسام',actions:['create','edit','delete','view','print']}]},
 {key:'warehouse_management',label:'إدارة المخزون',items:[{key:'catalog',label:'دليل الأصناف',actions:['create','edit','delete','view']},{key:'issue_orders',label:'أوامر الصرف',actions:['create','edit','delete','view','print']}]},
 {key:'sales',label:'المبيعات',items:[{key:'sales',label:'إدخال المبيعات وتقاريرها',actions:['create','edit','delete','view']}]},
 {key:'purchases',label:'المشتريات',items:[{key:'purchase_invoices',label:'فواتير الشراء',actions:['create','edit','delete','view','print']}]},
 {key:'wallets',label:'المحافظ الإلكترونية',items:[{key:'wallets',label:'المحافظ',actions:['view','edit']}]},
 {key:'catalog',label:'دليل الأصناف',items:[{key:'items',label:'الأصناف',actions:['view','create','edit','delete']}]},
 {key:'delivery',label:'التوصيل',items:[{key:'invoices',label:'فواتير التوصيل',actions:['create','edit','delete','print','view']}]},
 {key:'nutrition',label:'التغذية',items:[{key:'invoices',label:'فواتير التغذية',actions:['create','edit','delete','print','view']}]},
 {key:'warehouse',label:'البضاعة',items:[{key:'requests',label:'طلبات البضاعة',actions:['create','edit','delete','print','reprint','view']},{key:'receipts',label:'استلام البضاعة',actions:['create','edit','delete','print','reprint','view']}]},
 {key:'violations',label:'المخالفات',items:[{key:'records',label:'سجلات المخالفات',actions:['create','edit','delete','print','reprint','view']}]},{key:'team_messages',label:'تواصل الفريق',items:[{key:'messages',label:'الرسائل',actions:['create','view']}]},{key:'cashier_reconciliation',label:'مطابقة صندوق الكاشير',items:[{key:'settlements',label:'المطابقات',actions:['create','edit','delete','view','print']}]}, 
 {key:'documents',label:'الأستاذ العام',items:[{key:'receipt_vouchers',label:'سندات القبض المتعدد',actions:['create','edit','delete','print','reprint','view']},{key:'payment_vouchers',label:'سندات الصرف المتعدد',actions:['create','edit','delete','print','reprint','view']},{key:'purchase_invoices',label:'فواتير الشراء',actions:['create','edit','delete','print','reprint','view']},{key:'journal_entries',label:'سندات القيد',actions:['create','view']}]},
 {key:'reports',label:'التقارير',items:[{key:'delivery_reports',label:'تقارير التوصيل',actions:['view']},{key:'nutrition_reports',label:'تقارير التغذية',actions:['view']},{key:'warehouse_reports',label:'تقارير البضاعة',actions:['view']},{key:'ledger_reports',label:'تقارير الأستاذ العام',actions:['view']},{key:'cashbox_reports',label:'تقارير الصناديق',actions:['view']},{key:'violation_reports',label:'تقارير المخالفات',actions:['view']}]},
 {key:'stocktake_reports',label:'إدارة التصنيع',items:[{key:'manufacturing',label:'نماذج التصنيع',actions:['create','view']}]}
];
const permissionScopesFor=action=>['edit','delete','view'].includes(action)?['own','others']:['all'];
const defaultItemPermission=(action,scope)=>action==='create'||action==='print'||(scope==='own'&&(action==='edit'||action==='view'));
const buildItemPermissionDefaults=(sectionKeys)=>permissionCatalog.filter(s=>sectionKeys.includes(s.key)).flatMap(s=>s.items.flatMap(item=>item.actions.flatMap(action=>permissionScopesFor(action).map(scope=>({section_key:s.key,item_key:item.key,action_key:action,scope_key:scope,allowed:defaultItemPermission(action,scope)})))));
const labels={draft:'مسودة',pending:'قيد الانتظار',approved:'معتمد',completed:'مكتمل',cancelled:'ملغي',partially_received:'استلام جزئي',received:'تم الاستلام',rejected:'مرفوض',open:'مفتوحة',reviewing:'قيد المراجعة',resolved:'تمت المعالجة',dismissed:'مغلقة'};


async function printVoucherThermal(data,profile){
 const node=document.createElement('div');
 const safe=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 node.style.cssText='position:fixed;left:-10000px;top:0;width:576px;padding:20px;box-sizing:border-box;background:#fff;color:#000;direction:rtl;font-family:Tahoma,Arial,sans-serif';
 node.innerHTML='<div style="text-align:center;border-bottom:2px solid #000;padding:8px 0 14px"><img src="/brand-logo.svg" alt="الرومانسية" style="display:block;width:100%;max-height:115px;object-fit:contain;margin:auto"/></div><h2 style="text-align:center;font-size:25px;margin:16px 0">'+safe(data.type)+'</h2><div style="font-size:19px;font-weight:800;line-height:2.1"><div>رقم السند: '+safe(data.number)+'</div><div>التاريخ: '+safe(data.date)+'</div><hr style="border:0;border-top:1px solid #000"><div>اسم المستفيد: '+safe(data.party)+'</div><div>المبلغ: '+safe(Number(data.amount).toLocaleString("en-US"))+'</div><div>البيان: '+safe(data.description)+'</div><div>طريقة الدفع: '+safe(data.method)+'</div><div>الصندوق: '+safe(data.box)+'</div><div>المستخدم: '+safe(profile.full_name)+'</div></div><div style="border-top:2px dashed #000;margin-top:35px;padding-top:22px;display:flex;justify-content:space-between;font-size:20px;font-weight:900"><span>توقيع المستفيد:</span><span>........................</span></div><div style="margin-top:26px;text-align:center;font-size:15px">حُرر هذا السند لإثبات الاستلام / الصرف</div>';
 document.body.appendChild(node);
 try{
  const canvas=await html2canvas(node,{backgroundColor:'#fff',scale:2,logging:false});
  const width=576,height=Math.max(1,Math.round(canvas.height*width/canvas.width));
  if(height>65535)throw new Error('نموذج السند طويل جداً للطباعة');
  const scaled=document.createElement('canvas');scaled.width=width;scaled.height=height;
  const ctx=scaled.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.drawImage(canvas,0,0,width,height);
  const pixels=ctx.getImageData(0,0,width,height).data,rowBytes=width/8,out=new Uint8Array(10+rowBytes*height+3);
  out.set([0x1b,0x40,0x1d,0x76,0x30,0x00,rowBytes&255,(rowBytes>>8)&255,height&255,(height>>8)&255]);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const p=(y*width+x)*4,gray=(pixels[p]*299+pixels[p+1]*587+pixels[p+2]*114)/1000;if(gray<180)out[10+y*rowBytes+(x>>3)]|=0x80>>(x&7)}
  out.set([10,10,10],10+rowBytes*height);
  let binary='';for(let i=0;i<out.length;i+=0x8000)binary+=String.fromCharCode(...out.subarray(i,Math.min(i+0x8000,out.length)));
  const printers=await getPairedPrinters();if(!printers.length)throw new Error('لا توجد طابعة Bluetooth مقترنة');
  const printer=printers.find(x=>/RPP.?300|Rongta/i.test(x.name||''))||(printers.length===1?printers[0]:null);
  if(!printer)throw new Error('اختر طابعة Rongta RPP300 وحدها من الأجهزة المقترنة');
  await printEscPos({deviceName:printer.name,dataBase64:btoa(binary)});
 }finally{node.remove()}
}

function FileCenter({profile,logout,isVisible=true}){
 const [section,Section]=useState('home'),[users,Users]=useState([]),[permissions,Permissions]=useState([]),[itemPermissions,ItemPermissions]=useState([]),[notificationPermissions,NotificationPermissions]=useState([]),[customers,Customers]=useState([]),[customerEdit,CustomerEdit]=useState(null),[customerSearch,CustomerSearch]=useState(''),[editing,Editing]=useState(null),[passwordChange,PasswordChange]=useState(''),[receipt,Receipt]=useState({restaurant_name:'الرومانسية',restaurant_phone:'',restaurant_address:'',paper_width:'80mm'}),[newUser,NewUser]=useState({full_name:'',username:'',password:'',role:'employee'}),[newUserPermissions,NewUserPermissions]=useState(['delivery','nutrition','warehouse','violations','team_messages','documents','reports','stocktake_reports']),[addingUser,AddingUser]=useState(false),[busy,Busy]=useState(false),[error,ErrorMsg]=useState(''),[success,Success]=useState('');
 useEffect(()=>{if(!isVisible)return;const back=()=>{if(editing){Editing(null);return}if(customerEdit){CustomerEdit(null);return}if(addingUser){AddingUser(false);return}if(section!=='home'){Section('home');return}window.dispatchEvent(new Event('romansiah:back-root'))};window.addEventListener('romansiah:back-inner',back);return()=>window.removeEventListener('romansiah:back-inner',back)},[isVisible,editing,customerEdit,addingUser,section]);
 const manager=isManagerRole(profile.role);
 const sections=[...modules.map(m=>[m.id,m.title]),['reports','التقارير'],['catalog','دليل الأصناف'],['settings','الإعدادات']];
 const [mobileAccess,MobileAccess]=useState(null);
 const sectionValue=(uid,key)=>{const direct=permissions.find(x=>x.user_id===uid&&x.section_key===key);if(direct)return direct.can_access;const parent={purchases:'documents',sales:'reports',warehouse_management:'stocktake_reports'}[key];if(parent)return permissions.find(x=>x.user_id===uid&&x.section_key===parent)?.can_access!==false;return !['team_messages','cashier_reconciliation','department_invoice_matches','wallets','catalog'].includes(key)};
 useEffect(()=>{MobileAccess(null);if(editing?.id)supabase.rpc('get_mobile_access',{p_user:editing.id}).then(r=>{if(!r.error)MobileAccess(r.data);else ErrorMsg(r.error.message)})},[editing?.id]);

 async function refresh(){
  const [u,p,r,c,ip,np]=await Promise.all([
   supabase.from('profiles').select('id,full_name,phone,role,is_active,department_id,cash_box_id').eq('branch_id',profile.branch_id).order('full_name'),
   supabase.from('user_section_permissions').select('user_id,section_key,can_access').eq('branch_id',profile.branch_id),
   supabase.from('branch_receipt_settings').select('restaurant_name,restaurant_phone,restaurant_address,paper_width').eq('branch_id',profile.branch_id).maybeSingle(),
   supabase.from('customers').select('id,customer_name,phone,address,google_location_url,google_location_updated_at,created_at').eq('branch_id',profile.branch_id).order('customer_name'),
   supabase.from('user_item_permissions').select('user_id,section_key,item_key,action_key,scope_key,allowed').eq('branch_id',profile.branch_id),
   supabase.from('user_section_notification_preferences').select('user_id,section_key,enabled').eq('branch_id',profile.branch_id)
  ]);
  if(u.error||p.error||c.error||ip.error||np.error)ErrorMsg((u.error||p.error||c.error||ip.error||np.error).message);
  Users(u.data||[]);Permissions(p.data||[]);ItemPermissions(ip.data||[]);NotificationPermissions(np.data||[]);Customers(c.data||[]);
  if(r.data)Receipt(r.data);
 }
 useEffect(()=>{refresh()},[]);
 async function saveUser(){
  if(!editing)return;Busy(true);ErrorMsg('');Success('');
  const {error}=await supabase.from('profiles').update({full_name:editing.full_name,phone:editing.phone||null,role:editing.role,is_active:editing.is_active}).eq('id',editing.id);
  if(error)ErrorMsg(error.message);else{Success('تم تحديث بيانات المستخدم');await refresh()}
  Busy(false);
 }
 async function changeUserPassword(){
  if(!editing||passwordChange.length<8){ErrorMsg('كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف');return}
  Busy(true);ErrorMsg('');Success('');
  try{
   const {data,error}=await supabase.functions.invoke('admin-reset-user-password',{body:{user_id:editing.id,password:passwordChange}});
   if(error)throw error;if(data?.error)throw new Error(data.error);
   PasswordChange('');Success('تم تغيير كلمة مرور المستخدم بنجاح');
  }catch(e){ErrorMsg(e.message||'تعذر تغيير كلمة المرور')}
  finally{Busy(false)}
 }
 async function savePermissions(){
  if(!editing)return;Busy(true);ErrorMsg('');
  try{
   const sectionPayload=sections.map(([section_key])=>({section_key,can_access:sectionValue(editing.id,section_key)}));
   const {error:sectionError}=await supabase.rpc('save_user_section_permissions',{p_user_id:editing.id,p_permissions:sectionPayload});if(sectionError)throw sectionError;
   const allowedSections=sectionPayload.filter(x=>x.can_access).map(x=>x.section_key);
   const granularPayload=buildItemPermissionDefaults(allowedSections).map(row=>({...row,allowed:itemPermissions.find(x=>x.user_id===editing.id&&x.section_key===row.section_key&&x.item_key===row.item_key&&x.action_key===row.action_key&&x.scope_key===row.scope_key)?.allowed??row.allowed}));
   const existingUnlisted=itemPermissions.filter(x=>x.user_id===editing.id&&!granularPayload.some(y=>y.section_key===x.section_key&&y.item_key===x.item_key&&y.action_key===x.action_key&&y.scope_key===x.scope_key)).map(({section_key,item_key,action_key,scope_key,allowed})=>({section_key,item_key,action_key,scope_key,allowed}));const {error:itemError}=await supabase.rpc('save_user_item_permissions',{p_user_id:editing.id,p_permissions:[...granularPayload,...existingUnlisted]});if(itemError)throw itemError;
   const notificationPayload=sections.map(([section_key])=>section_key).map(section_key=>({branch_id:profile.branch_id,user_id:editing.id,section_key,enabled:notificationPermissions.find(x=>x.user_id===editing.id&&x.section_key===section_key)?.enabled??true}));
   const {error:notificationError}=await supabase.from('user_section_notification_preferences').upsert(notificationPayload,{onConflict:'user_id,section_key'});if(notificationError)throw notificationError;
   Success('تم حفظ صلاحيات الأقسام والإشعارات');await refresh();
  }catch(e){ErrorMsg(e.message||'تعذر حفظ الصلاحيات')}finally{Busy(false)}
 }
 async function createUser(e){
  e.preventDefault();Busy(true);ErrorMsg('');Success('');
  try{
   const phoneClean=newUser.username.replace(/[^0-9]/g,'');
   const {data,error}=await supabase.functions.invoke('admin-create-user',{body:{...newUser,username:phoneClean,phone:phoneClean,}});
   if(error)throw error;
   if(data?.error)throw new Error(data.error);
   const {error:phoneError}=await supabase.from('profiles').update({phone:phoneClean}).eq('id',data.user_id);
   if(phoneError)throw phoneError;
   const permissionPayload=sections.map(([key])=>key).map(section_key=>({section_key,can_access:newUserPermissions.includes(section_key)}));
   const {error:permissionError}=await supabase.rpc('save_user_section_permissions',{p_user_id:data.user_id,p_permissions:permissionPayload});
   if(permissionError)throw permissionError;
   const notificationPayload=sections.map(([section_key])=>section_key).map(section_key=>({branch_id:profile.branch_id,user_id:data.user_id,section_key,enabled:true}));
   const {error:notificationError}=await supabase.from('user_section_notification_preferences').upsert(notificationPayload,{onConflict:'user_id,section_key'});if(notificationError)throw notificationError;
   const {error:itemPermissionError}=await supabase.rpc('save_user_item_permissions',{p_user_id:data.user_id,p_permissions:buildItemPermissionDefaults(permissionPayload.filter(x=>x.can_access).map(x=>x.section_key))});
   if(itemPermissionError)throw itemPermissionError;
   Success('تم إنشاء المستخدم. اسم الدخول: '+phoneClean);
   NewUser({full_name:'',username:'',password:'',role:'employee'});NewUserPermissions(['delivery','nutrition','warehouse','violations','team_messages','documents','reports','stocktake_reports']);AddingUser(false);await refresh();
  }catch(e){ErrorMsg(e.message||'تعذر إنشاء المستخدم')}
  finally{Busy(false)}
 }
 async function saveCustomer(){
  if(!customerEdit)return;Busy(true);ErrorMsg('');Success('');
  const payload={customer_name:String(customerEdit.customer_name||'').trim(),phone:String(customerEdit.phone||'').trim()||null,address:String(customerEdit.address||'').trim()||null,google_location_url:String(customerEdit.google_location_url||'').trim()||null};
  if(!payload.customer_name){ErrorMsg('اسم العميل مطلوب');Busy(false);return}
  const q=customerEdit.id?supabase.from('customers').update(payload).eq('id',customerEdit.id).eq('branch_id',profile.branch_id):supabase.from('customers').insert({...payload,branch_id:profile.branch_id});
  const {error}=await q;if(error)ErrorMsg(error.message);else{Success('تم حفظ بيانات العميل');CustomerEdit(null);await refresh()}Busy(false);
 }
 async function deleteCustomerLocation(row){
  if(!row.google_location_url)return;
  if(!window.confirm('هل تريد حذف موقع العميل المحفوظ فقط؟'))return;
  Busy(true);ErrorMsg('');
  const {error}=await supabase.from('customers').update({google_location_url:null}).eq('id',row.id).eq('branch_id',profile.branch_id);
  if(error)ErrorMsg(error.message);else{Success('تم حذف موقع العميل');await refresh()}Busy(false);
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
 <button className="module" onClick={()=>Section('customers')}><span className="module-icon purple"><UserRound/></span><span className="module-text"><b>إدارة العملاء</b><small>عرض وإضافة وتعديل وحذف بيانات العملاء وأرقامهم</small></span><ChevronLeft/></button>
  <button className="module" onClick={()=>Section('catalog')}><span className="module-icon orange"><PackageOpen/></span><span className="module-text"><b>دليل الأصناف</b><small>إدارة المواد الأولية والوجبات والأقسام</small></span><ChevronLeft/></button>
 </div>:<><div className="toolbar"><button className="soft" onClick={refresh}><RefreshCw/> تحديث</button></div>
 {section==='users'&&<><section className="records"><div className="records-head"><b>المستخدمون في الفرع</b><small>{users.length} مستخدم</small><button className="primary" onClick={()=>{AddingUser(!addingUser);ErrorMsg('')}}><Plus/> إضافة مستخدم جديد</button></div>{addingUser&&<form className="operation-form" onSubmit={createUser}><label>اسم المستخدم الكامل<input required value={newUser.full_name} onChange={e=>NewUser({...newUser,full_name:e.target.value})}/></label><label>رقم الهاتف (اسم المستخدم)<input required type="tel" inputMode="tel" value={newUser.username} onChange={e=>NewUser({...newUser,username:e.target.value})} placeholder="مثال: 7xxxxxxxx"/></label><label>كلمة المرور<input type="password" required minLength="8" value={newUser.password} onChange={e=>NewUser({...newUser,password:e.target.value})}/></label><label>الدور<select value={newUser.role} onChange={e=>NewUser({...newUser,role:e.target.value})}><option value="employee">موظف</option><option value="supervisor">مشرف</option><option value="manager">مدير</option></select></label><div className="auto-note">سيُنشأ للمستخدم صندوق مستقل باسمه ويرتبط بحسابه تلقائياً.</div><div className="section-title"><div><h2>صلاحيات المستخدم الجديد</h2><p>فعّل الأقسام المسموح له بالدخول إليها.</p></div></div>{sections.map(([key,label])=><label className="inline-check" key={key}><input type="checkbox" checked={newUserPermissions.includes(key)} onChange={e=>NewUserPermissions(old=>e.target.checked?[...old,key]:old.filter(x=>x!==key))}/>{label}</label>)}<button className="primary" disabled={busy}>{busy?'جارٍ الإنشاء…':'إنشاء المستخدم'}</button><p className="hint">يسجل المستخدم الدخول برقم الهاتف وكلمة المرور.</p></form>}{users.map(u=><button className="record user-select-row" key={u.id} onClick={()=>Editing({...u})}><UserRound/><div><b>{u.full_name}</b><small>{u.phone||'لا يوجد رقم هاتف'} · {u.role} · {u.is_active?'نشط':'موقوف'}</small></div><ChevronLeft/></button>)}</section>
 {editing&&<section className="records operation-form"><div className="records-head"><b>تعديل المستخدم: {editing.full_name}</b></div><label>الاسم<input value={editing.full_name} onChange={e=>Editing({...editing,full_name:e.target.value})}/></label><label>رقم الهاتف<input type="tel" value={editing.phone||''} onChange={e=>Editing({...editing,phone:e.target.value})}/></label><label>الدور<select value={editing.role} onChange={e=>Editing({...editing,role:e.target.value})}><option value="employee">موظف</option><option value="supervisor">مشرف</option><option value="manager">مدير</option><option value="owner">مالك</option></select></label><div className="auto-note">الصندوق المرتبط: يُدار تلقائياً باسم المستخدم ولا يحتاج إلى تهيئة يدوية.</div><label className="inline-check"><input type="checkbox" checked={editing.is_active} onChange={e=>Editing({...editing,is_active:e.target.checked})}/> حساب نشط</label><button className="primary" disabled={busy} onClick={saveUser}>حفظ بيانات المستخدم</button><div className="section-title"><div><h2>صلاحيات الأقسام</h2><p>حدد الأقسام المسموح للمستخدم بفتحها.</p></div></div>{sections.map(([key,label])=><label className="inline-check" key={key}><input type="checkbox" checked={sectionValue(editing.id,key)} onChange={e=>Permissions(old=>[...old.filter(x=>!(x.user_id===editing.id&&x.section_key===key)),{user_id:editing.id,section_key:key,can_access:e.target.checked}])}/>{label}</label>)}<div className="section-title"><div><h2>صلاحيات الهواتف</h2></div></div>{mobileAccess&&<><label className="inline-check"><input type="checkbox" checked={mobileAccess.allow_multiple} onChange={e=>MobileAccess(x=>({...x,allow_multiple:e.target.checked}))}/>السماح باستخدام أكثر من هاتف</label><small>الأجهزة المعتمدة: {mobileAccess.devices?.length||0}</small><button className="soft" type="button" onClick={async()=>{if(!confirm('إلغاء اعتماد الهواتف والسماح بربط هاتف جديد؟'))return;const r=await supabase.rpc('set_mobile_access',{p_user:editing.id,p_multiple:mobileAccess.allow_multiple,p_reset:true});if(r.error)ErrorMsg(r.error.message);else{MobileAccess(x=>({...x,devices:[]}));Success('تم إلغاء اعتماد الهواتف')}}}>إلغاء اعتماد الهواتف</button><button className="soft" type="button" onClick={async()=>{const r=await supabase.rpc('set_mobile_access',{p_user:editing.id,p_multiple:mobileAccess.allow_multiple,p_reset:false});if(r.error)ErrorMsg(r.error.message);else Success('تم حفظ صلاحية الهواتف')}}>حفظ صلاحية الهواتف</button></>}<div className="section-title"><div><h2>صلاحيات الإشعارات</h2><p>حدد الأقسام التي يُسمح لهذا المستخدم باستلام إشعارات عملياتها.</p></div></div><div className="permission-options">{sections.map(([key,label])=><label className="inline-check" key={'notify-'+key}><input type="checkbox" checked={notificationPermissions.find(x=>x.user_id===editing.id&&x.section_key===key)?.enabled??true} onChange={e=>NotificationPermissions(old=>[...old.filter(x=>!(x.user_id===editing.id&&x.section_key===key)),{user_id:editing.id,section_key:key,enabled:e.target.checked}])}/>إشعارات {label}</label>)}</div><div className="section-title"><div><h2>صلاحيات البنود الداخلية</h2><p>حدد الإضافة والتعديل والحذف والطباعة وإعادة الطباعة والعرض لكل بند، مع نطاق بيانات المستخدم.</p></div></div>{permissionCatalog.map(sec=><details className="permission-section" key={sec.key}><summary>صلاحيات القسم: {sec.label}</summary>{sec.items.map(item=><div className="permission-item" key={item.key}><b>صلاحيات {item.label}</b>{item.actions.map(action=><div className="permission-action" key={action}><strong>{permissionActionLabels[action]}</strong><div className="permission-options">{permissionScopesFor(action).map(scope=>{const row=itemPermissions.find(x=>x.user_id===editing.id&&x.section_key===sec.key&&x.item_key===item.key&&x.action_key===action&&x.scope_key===scope);const fallback=defaultItemPermission(action,scope);return <label className="inline-check" key={scope}><input type="checkbox" checked={row?.allowed??fallback} onChange={e=>ItemPermissions(old=>[...old.filter(x=>!(x.user_id===editing.id&&x.section_key===sec.key&&x.item_key===item.key&&x.action_key===action&&x.scope_key===scope)),{user_id:editing.id,section_key:sec.key,item_key:item.key,action_key:action,scope_key:scope,allowed:e.target.checked}])}/>{scope==='all'?(action==='reprint'?'السماح بإعادة الطباعة':permissionActionLabels[action]):permissionScopeLabels[scope]}</label>})}</div></div>)}</div>)}</details>)}<button className="soft" disabled={busy} onClick={savePermissions}>حفظ جميع الصلاحيات</button><div className="section-title"><div><h2>تغيير كلمة المرور</h2><p>عيّن كلمة مرور جديدة لهذا المستخدم. يجب ألا تقل عن 8 أحرف.</p></div></div><label>كلمة المرور الجديدة<input type="password" autoComplete="new-password" minLength="8" value={passwordChange} onChange={e=>PasswordChange(e.target.value)} placeholder="8 أحرف على الأقل"/></label><button type="button" className="soft" disabled={busy||passwordChange.length<8||editing.role==='owner'} onClick={changeUserPassword}>تغيير كلمة المرور</button></section>}</>}
 {section==='customers'&&<section className="records operation-form"><div className="records-head"><b>دليل العملاء</b><small>{customers.length} عميل</small><button className="primary" onClick={()=>CustomerEdit({customer_name:'',phone:'',address:'',google_location_url:''})}><Plus/> إضافة عميل</button></div><label>بحث باسم العميل أو رقم الهاتف<input value={customerSearch} onChange={e=>CustomerSearch(e.target.value)} placeholder="ابحث عن عميل…"/></label>{customerEdit&&<div className="operation-form"><h3>{customerEdit.id?'تعديل بيانات العميل':'إضافة عميل جديد'}</h3><label>اسم العميل<input value={customerEdit.customer_name} onChange={e=>CustomerEdit({...customerEdit,customer_name:e.target.value})}/></label><label>رقم الهاتف<input type="tel" value={customerEdit.phone||''} onChange={e=>CustomerEdit({...customerEdit,phone:e.target.value})}/></label><label>العنوان<input value={customerEdit.address||''} onChange={e=>CustomerEdit({...customerEdit,address:e.target.value})}/></label><label>رابط موقع العميل على خرائط Google<input type="url" dir="ltr" value={customerEdit.google_location_url||''} onChange={e=>CustomerEdit({...customerEdit,google_location_url:e.target.value})} placeholder="https://maps.google.com/..."/></label><div className="modal-actions"><button className="soft" onClick={()=>CustomerEdit(null)}>إلغاء</button><button className="primary" disabled={busy} onClick={saveCustomer}>حفظ بيانات العميل</button></div></div>}{customers.filter(c=>(c.customer_name+' '+(c.phone||'')+' '+(c.address||'')).toLowerCase().includes(customerSearch.toLowerCase())).map(c=><div className="record" key={c.id}><UserRound/><div><b>{c.customer_name}</b><small>{c.phone||'بدون رقم هاتف'} · {c.address||'لا يوجد عنوان'}</small>{c.google_location_url&&<small className="customer-location-link"><a href={c.google_location_url} target="_blank" rel="noreferrer">عرض موقع العميل على خرائط Google</a>{c.google_location_updated_at&&' · آخر تحديث: '+new Date(c.google_location_updated_at).toLocaleString('ar')}</small>}</div><button className="soft" onClick={()=>CustomerEdit({...c})}><Pencil/> تعديل</button>{c.google_location_url&&<button className="soft danger-soft" disabled={busy} onClick={()=>deleteCustomerLocation(c)}><Trash2/> حذف الموقع</button>}<button className="soft" disabled={busy} onClick={()=>deleteCustomer(c)}><Trash2/> حذف</button></div>)}</section>}
 <RetainedPage shown={section==='catalog'}><ItemCatalog profile={profile}/></RetainedPage>{section==='invoice'&&<section className="records operation-form"><div className="records-head"><b>بيانات رأس الفاتورة</b></div><label>اسم المطعم<input value={receipt.restaurant_name} onChange={e=>Receipt({...receipt,restaurant_name:e.target.value})}/></label><label>رقم المطعم<input value={receipt.restaurant_phone} onChange={e=>Receipt({...receipt,restaurant_phone:e.target.value})}/></label><label>عنوان المطعم<input value={receipt.restaurant_address} onChange={e=>Receipt({...receipt,restaurant_address:e.target.value})}/></label><label>عرض ورق الطباعة<select value={receipt.paper_width} onChange={e=>Receipt({...receipt,paper_width:e.target.value})}><option value="58mm">58 ملم</option><option value="80mm">80 ملم</option></select></label><button className="primary" disabled={busy} onClick={saveReceipt}>حفظ إعدادات الفاتورة</button></section>}
  </>}
 {error&&<div className="alert">{error}</div>}{success&&<div className="auto-note">{success}</div>}</>;
}

function purchaseUnitOptions(item,current=''){
 return [...new Set([item?.unit,item?.small_unit,...String(item?.large_unit||'').split(/\s*[/،,]\s*/),current].filter(Boolean))];
}
function PurchaseUnitDetails({item,quantity,unit}){
 if(!item)return null;
 const small=item.small_unit||item.unit,large=item.large_unit, factor=Number(item.conversion_factor),q=Number(quantity),norm=v=>String(v||'').trim().replace(/ة/g,'ه');
 const units=purchaseUnitOptions(item);
 const valid=small&&large&&!/[/،,]/.test(large)&&factor>0&&norm(small)!==norm(large);
 let conversion='';
 if(valid&&Number.isFinite(q)&&q>0){
  if(norm(unit)===norm(large))conversion=(q*factor).toLocaleString('en-US',{maximumFractionDigits:6})+' '+small;
  else if(norm(unit)===norm(small))conversion=(q/factor).toLocaleString('en-US',{maximumFractionDigits:6})+' '+large;
 }
 return <small style={{display:'block',marginTop:4}}>{units.length>0&&<>الوحدات: {units.join(' / ')}</>}{valid&&<> · 1 {large} = {factor.toLocaleString('en-US')} {small}</>}{conversion&&<><br/>الكمية المعادلة: <b>{conversion}</b></>}{large&&!valid&&<> · معامل التحويل غير محدد لهذه الوحدة</>}</small>
}
function PurchaseUnitInput({item,value,onChange,quantity}){
 const id=useId();
 return <><input value={value||''} list={id} onChange={e=>onChange(e.target.value)}/><datalist id={id}>{purchaseUnitOptions(item).map(u=><option key={u} value={u}/>)}</datalist><PurchaseUnitDetails item={item} quantity={quantity} unit={value}/></>;
}
function Documents({profile,initialView='home',targetRecordId=null,isVisible=true,navigationRequest=0,purchaseSection=false}){
 const [userFilter,UserFilter]=useState(''),[documentUsers,DocumentUsers]=useState([]);
 const docManager=isManagerRole(profile.role);
 const canChoosePurchaseDate=canChooseInvoiceDate(profile.role);
 useEffect(()=>{if(docManager)supabase.from('profiles').select('id,full_name').eq('branch_id',profile.branch_id).order('full_name').then(r=>DocumentUsers(r.data||[]))},[profile.branch_id]);
 const userPicker=docManager&&<label>اسم المستخدم<select value={userFilter} onChange={e=>UserFilter(e.target.value)}><option value="">كل المستخدمين</option>{documentUsers.map(u=><option key={u.id} value={u.id}>{u.full_name}</option>)}</select></label>;
 const userGroup=(list)=>list.filter(r=>!userFilter||r.created_by===userFilter).sort((a,b)=>docManager&&!userFilter?String(a.created_by).localeCompare(String(b.created_by)):0);
 const groupHeader=(list,r,i)=>docManager&&!userFilter&&(i===0||list[i-1]?.created_by!==r.created_by)?<div className="user-report-heading">{documentUsers.find(u=>u.id===r.created_by)?.full_name||'مستخدم غير محدد'}</div>:null;
 const [documentView,DV]=useState(initialView),[purchaseInvoices,PurchaseInvoices]=useState([]),[purchaseUploadProgress,PurchaseUploadProgress]=useState(null),[showPurchaseImages,ShowPurchaseImages]=useState(false),[purchaseReceiptPreview,PurchaseReceiptPreview]=useState(null),[purchaseInvoiceImages,PurchaseInvoiceImages]=useState({});
 const [purchaseSupplier,PurchaseSupplier]=useState(''),[purchaseSupplierAccount,PurchaseSupplierAccount]=useState(''),[purchaseSupplierAccounts,PurchaseSupplierAccounts]=useState([]),[purchaseMode,PurchaseMode]=useState('daily'),[purchaseReceiptFile,PurchaseReceiptFile]=useState(null),[purchaseDate,PurchaseDate]=useState(invoiceCreationToday),[purchaseCreateDate,PurchaseCreateDate]=useState(localDate()),[purchaseFilterMode,PurchaseFilterMode]=useState('day'),[purchaseFilterFrom,PurchaseFilterFrom]=useState(localDate()),[purchaseFilterTo,PurchaseFilterTo]=useState(localDate()),[purchaseFilterMonth,PurchaseFilterMonth]=useState(localDate().slice(0,7)),[purchaseMethod,PurchaseMethod]=useState('cash'),[purchaseNotes,PurchaseNotes]=useState(''),[purchaseItems,PurchaseItems]=useState([]),[purchaseCatalog,PurchaseCatalog]=useState([]),[purchaseSearch,PurchaseSearch]=useState(''),[purchaseInlineRows,PurchaseInlineRows]=useState({}),[purchaseInlineOpen,PurchaseInlineOpen]=useState({}),[dailyPurchaseInvoice,DailyPurchaseInvoice]=useState(null),[editingPurchaseLine,EditingPurchaseLine]=useState(null);
 const purchaseInlineSaving=useRef(new Set());
 const [voucherType,VT]=useState('payment'),[issueDate,ID]=useState(localDate()),[voucherFilterMode,VoucherFilterMode]=useState('day'),[voucherFilterDay,VoucherFilterDay]=useState(localDate()),[voucherFilterMonth,VoucherFilterMonth]=useState(localDate().slice(0,7)),[voucherFilterFrom,VoucherFilterFrom]=useState(localDate()),[voucherFilterTo,VoucherFilterTo]=useState(localDate()),[party,Party]=useState(''),[partySuggestionsOpen,PartySuggestionsOpen]=useState(false),[amount,Amount]=useState(''),[description,Description]=useState(''),[payMethod,PM]=useState('cash'),[voiceBusy,VoiceBusy]=useState(false),[voucherCashBoxes,VoucherCashBoxes]=useState([]),[voucherAccounts,VoucherAccounts]=useState([]),[targetCashBoxId,TargetCashBoxId]=useState(profile.cash_box_id||''),[voucherAccountId,VoucherAccountId]=useState('');
 const [records,Records]=useState([]),[busy,Busy]=useState(false),[error,ErrorMsg]=useState(''),[success,Success]=useState(''),[show,Show]=useState(false),[editingLine,EditingLine]=useState(null),[cashBoxName,CashBoxName]=useState('');
 const [journalAccounts,JournalAccounts]=useState([]),[journalEntries,JournalEntries]=useState([]),[journalDate,JournalDate]=useState(localDate()),[journalDescription,JournalDescription]=useState(''),[journalDebit,JournalDebit]=useState(''),[journalCredit,JournalCredit]=useState(''),[journalAmount,JournalAmount]=useState(''),[journalBusy,JournalBusy]=useState(false);const [journalDebitSearch,JournalDebitSearch]=useState(''),[journalCreditSearch,JournalCreditSearch]=useState('');
 function voucherDateRange(){
  const today=localDate();
  if(voucherFilterMode==='day')return {start:voucherFilterDay,end:voucherFilterDay};
  if(voucherFilterMode==='month'){const y=Number(voucherFilterMonth.slice(0,4)),m=Number(voucherFilterMonth.slice(5,7));return {start:voucherFilterMonth+'-01',end:voucherFilterMonth+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0')}}
  if(voucherFilterMode==='range')return {start:voucherFilterFrom,end:voucherFilterTo};
  return {start:'2000-01-01',end:today};
 }
 async function refresh(){
  const {start,end}=voucherDateRange();
  if(start>end){ErrorMsg('تاريخ البداية يجب ألا يكون بعد تاريخ النهاية');return}
  let request=supabase.from('financial_vouchers')
   .select('id,voucher_number,voucher_type,status,party_name,amount,voucher_date,created_at,cash_box_id,created_by,cashier_reconciliation_id,financial_voucher_lines(id,line_number,party_name,amount,description,payment_method,entered,account_id)')
   .order('voucher_date',{ascending:true}).order('created_at',{ascending:true});
  if(documentView==='vouchers'&&targetRecordId)request=request.eq('id',targetRecordId);else request=request.gte('voucher_date',start).lte('voucher_date',end);
  const {data,error}=await request;
  if(error)ErrorMsg('تعذر تحميل السندات: '+error.message);else{Records(data||[]);if(documentView==='vouchers'&&targetRecordId&&data?.[0]?.voucher_type)VT(data[0].voucher_type);}
 }
 const seenDocumentNavigation=useRef(0);
 useEffect(()=>{if(isVisible&&navigationRequest>seenDocumentNavigation.current){seenDocumentNavigation.current=navigationRequest;DV(initialView)}},[isVisible,navigationRequest,initialView]);
 useEffect(()=>{if(isVisible)refresh()},[isVisible,voucherFilterMode,voucherFilterDay,voucherFilterMonth,voucherFilterFrom,voucherFilterTo,targetRecordId,documentView]);
 useEffect(()=>{
  if(!isVisible)return;
  const onBack=()=>{
   if(editingLine){EditingLine(null);return}
   if(editingPurchaseLine){EditingPurchaseLine(null);return}
   if(show){Show(false);return}
   if(documentView!=='home'){DV(documentView==='purchase-new'?'purchases':'home');return}
   window.dispatchEvent(new Event('romansiah:back-root'));
  };
  window.addEventListener('romansiah:back-inner',onBack);
  return()=>window.removeEventListener('romansiah:back-inner',onBack);
 },[documentView,editingLine,editingPurchaseLine,show,isVisible]);
 async function loadJournalEntries(){
  const {start,end}=voucherDateRange();
  if(start>end){ErrorMsg('تاريخ البداية يجب ألا يكون بعد تاريخ النهاية');return}
  const [a,e]=await Promise.all([
   supabase.from('chart_of_accounts').select('id,account_code,account_name,account_type').eq('branch_id',profile.branch_id).eq('is_active',true).neq('account_name','جاري العمال والموظفين').neq('account_code','LIAB-SUPPLIERS').order('account_code'),
   supabase.from('journal_entries').select('id,entry_number,entry_date,description,total_amount,created_by,created_at,journal_entry_lines(id,entry_side,amount,chart_of_accounts(account_code,account_name))').eq('branch_id',profile.branch_id).gte('entry_date',start).lte('entry_date',end).order('entry_date',{ascending:false}).order('created_at',{ascending:false})
  ]);
  if(a.error||e.error){ErrorMsg('تعذر تحميل سندات القيد: '+(a.error||e.error).message);return}
  JournalAccounts(a.data||[]);JournalEntries((e.data||[]).filter(row=>docManager||row.created_by===profile.id));
  if(!journalDebit&&a.data?.length){JournalDebit(a.data[0].id);JournalDebitSearch(a.data[0].account_name)}
  if(!journalCredit&&a.data?.length>1){JournalCredit(a.data[1].id);JournalCreditSearch(a.data[1].account_name)}
 }
 useEffect(()=>{if(documentView==='journal')loadJournalEntries()},[documentView,voucherFilterMode,voucherFilterDay,voucherFilterMonth,voucherFilterFrom,voucherFilterTo,profile.branch_id]);
 async function saveJournalEntry(e){
  e.preventDefault();
  const amountValue=Number(String(journalAmount).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫،]/g,'.'));
  if(!journalDate||!journalDescription.trim()||!journalDebit||!journalCredit||journalDebit===journalCredit||!Number.isFinite(amountValue)||amountValue<=0){ErrorMsg('أكمل التاريخ والبيان والحسابين المختلفين ومبلغاً أكبر من صفر');return}
  JournalBusy(true);ErrorMsg('');Success('');
  try{
   const {data,error}=await supabase.rpc('create_journal_entry',{p_entry_date:journalDate,p_description:journalDescription.trim(),p_debit_account_id:journalDebit,p_credit_account_id:journalCredit,p_amount:amountValue});
   if(error)throw error;
   Success('تم حفظ سند القيد رقم '+data.entry_number+'، والقيد متوازن بين المدين والدائن');
   JournalDescription('');JournalAmount('');await loadJournalEntries();window.dispatchEvent(new Event('romansiah:cashbox-changed'));
  }catch(e){ErrorMsg(e.message||'تعذر حفظ سند القيد')}
  finally{JournalBusy(false)}
 }
 async function toggleVoucherLineEntered(line){
  if(!isManagerRole(profile.role)||enteredLocked(profile.role,line))return;
  Busy(true);ErrorMsg('');
  try{
   const {error}=await supabase.rpc('set_financial_voucher_line_entered',{p_line_id:line.id,p_entered:!line.entered});
   if(error)throw error;
   Success(line.entered?'تم إلغاء علامة تم الإدخال':'تم تمييز البند بأنه تم الإدخال');
   await refresh();
  }catch(e){ErrorMsg(e.message||'تعذر تحديث حالة الإدخال')}
  finally{Busy(false)}
 }
 async function loadPurchaseInvoices(imagesOnly=showPurchaseImages){
  Busy(true);ErrorMsg('');
  try{
   let request=supabase.from('invoices').select('id,invoice_number,invoice_type,status,customer_name,purchase_kind,total,issue_date,created_at,notes,payment_method,created_by,purchase_receipt_path,invoice_items(id,item_name,quantity,unit,unit_price,line_total,entered,entered_at,entered_by)').eq('branch_id',profile.branch_id).eq('invoice_type','purchase').order('issue_date',{ascending:false}).limit(300);if(targetRecordId&&documentView==='purchases')request=request.eq('id',targetRecordId);if(!isManagerRole(profile.role))request=request.eq('created_by',profile.id);
   const todayDate=localDate();let dateFrom=null,dateTo=todayDate;if(purchaseFilterMode==='day'){dateFrom=purchaseCreateDate;dateTo=purchaseCreateDate}else if(purchaseFilterMode==='month'){const y=Number(purchaseFilterMonth.slice(0,4)),m=Number(purchaseFilterMonth.slice(5,7));dateFrom=purchaseFilterMonth+'-01';dateTo=purchaseFilterMonth+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0')}else if(purchaseFilterMode==='range'){dateFrom=purchaseFilterFrom;dateTo=purchaseFilterTo}if(dateFrom&&dateFrom>dateTo){ErrorMsg('تاريخ البداية يجب ألا يكون بعد تاريخ النهاية');Busy(false);return}if(!(targetRecordId&&documentView==='purchases')){if(dateFrom)request=request.gte('issue_date',dateFrom);request=request.lte('issue_date',dateTo);}if(imagesOnly)request=request.not('purchase_receipt_path','is',null);
   const {data,error}=await request;
   if(error)throw error;
   PurchaseInvoices((data||[]).filter(x=>!imagesOnly||(typeof x.purchase_receipt_path==='string'&&x.purchase_receipt_path.trim().length>0)));
  }catch(e){ErrorMsg('تعذر تحميل فواتير الشراء: '+(e.message||'خطأ غير معروف'))}
  finally{Busy(false)}
 }
 useEffect(()=>{
  if(isVisible&&documentView==='purchases')loadPurchaseInvoices(showPurchaseImages);
 },[isVisible,documentView,profile.branch_id,showPurchaseImages,purchaseFilterMode,purchaseCreateDate,purchaseFilterFrom,purchaseFilterTo,purchaseFilterMonth,targetRecordId]);
 useEffect(()=>{if(isVisible&&['purchases','purchase-new'].includes(documentView))loadPurchaseCatalog()},[isVisible,documentView,profile.branch_id]);
 useEffect(()=>{if(!isVisible||!targetRecordId)return;const prefix=documentView==='purchases'?'purchase-':documentView==='vouchers'?'voucher-':null;if(!prefix)return;const timer=setTimeout(()=>document.getElementById(prefix+targetRecordId)?.scrollIntoView({behavior:'smooth',block:'center'}),350);return()=>clearTimeout(timer)},[targetRecordId,documentView,purchaseInvoices,records]);
 async function loadPurchaseCatalog(){
  // Match the inventory catalog: include saved materials even when older records have is_active unset.
  const {data,error}=await supabase.from('inventory_items').select('id,name,unit,small_unit,large_unit,conversion_factor,item_code,barcode,is_active').eq('branch_id',profile.branch_id).order('name').limit(1000);
  if(error)ErrorMsg('تعذر تحميل أصناف الشراء: '+error.message);else PurchaseCatalog((data||[]).filter(x=>x.name));
  const suppliers=await supabase.from('chart_of_accounts').select('id,account_code,account_name,account_type,parent_id').eq('branch_id',profile.branch_id).eq('is_active',true).order('account_name');
  if(suppliers.error){PurchaseSupplierAccounts([]);ErrorMsg('تعذر تحميل حسابات الموردين: '+suppliers.error.message)}else{const root=(suppliers.data||[]).find(x=>x.account_code==='LIAB-SUPPLIERS');PurchaseSupplierAccounts(root?(suppliers.data||[]).filter(x=>x.parent_id===root.id&&x.account_type==='liabilities'):[])}
 }
 function addPurchaseItem(item){
  PurchaseItems(old=>{const found=old.find(x=>x.inventory_item_id===item.id);return found?old.map(x=>x.inventory_item_id===item.id?{...x,quantity:String(Number(x.quantity)+1)}:x):[...old,{inventory_item_id:item.id,item_name:item.name,unit:item.unit||'حبة',quantity:'1',unit_price:'0'}]});
  PurchaseSearch('');
 }
  function normalizePurchaseNumber(value){
  return String(value??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٫،٬]/g,'.').replace(/[^0-9.]/g,'').replace(/\.(?=.*\.)/g,'');
 }
 function changePurchaseItem(index,key,value){
  PurchaseItems(old=>old.map((x,i)=>i===index?{...x,[key]:String(value)}:x))
 }
 function adjustPurchaseQuantity(index,delta){
  PurchaseItems(old=>old.map((x,i)=>{
   if(i!==index)return x;
   const current=Number(normalizePurchaseNumber(x.quantity))||0;
   const next=Math.max(0,current+delta);
   return {...x,quantity:String(Number(next.toFixed(3)))};
  }))
 }
 async function loadDailyPurchaseInvoice(date){
  const {data,error}=await supabase.from('invoices').select('id,invoice_number,invoice_type,status,purchase_kind,total,issue_date,notes,payment_method,created_by,invoice_items(id,item_name,quantity,unit,unit_price,line_total,entered)').eq('branch_id',profile.branch_id).eq('invoice_type','purchase').eq('purchase_kind','daily').eq('issue_date',date).eq('created_by',profile.id).eq('purchase_kind','daily').order('created_at',{ascending:false}).limit(1).maybeSingle();
  if(error){ErrorMsg('تعذر تحميل فاتورة اليوم: '+error.message);return}
  DailyPurchaseInvoice(data||null);
  if(data){PurchaseNotes(data.notes||'');PurchaseMethod(data.payment_method||'cash')}
 }
 async function loadPurchaseInvoiceImages(invoiceId){
  try{
   const folder=profile.branch_id+'/'+invoiceId;
   const {data,error}=await supabase.storage.from('purchase-invoices').list(folder,{limit:100,sortBy:{column:'name',order:'asc'}});
   if(error)throw error;
   const files=(data||[]).filter(x=>x.name);
   if(!files.length){PurchaseInvoiceImages(old=>({...old,[invoiceId]:[]}));return []}
   const paths=files.map(x=>folder+'/'+x.name);
   const {data:signed,error:signedError}=await supabase.storage.from('purchase-invoices').createSignedUrls(paths,3600);
   if(signedError)throw signedError;
   const images=(signed||[]).map((x,i)=>({path:paths[i],name:files[i]?.name||'صورة الفاتورة',url:x.signedUrl})).filter(x=>x.url);
   PurchaseInvoiceImages(old=>({...old,[invoiceId]:images}));return images;
  }catch(e){ErrorMsg('تعذر تحميل صور الفاتورة: '+(e.message||''));return []}
 }
 async function uploadPurchaseInvoiceImages(invoiceId,fileList){
  const files=Array.from(fileList||[]);if(!files.length)return;
  for(const file of files){if(!['image/jpeg','image/png','image/webp'].includes(file.type)){ErrorMsg('اختر صور JPG أو PNG أو WEBP فقط');return}if(file.size>12*1024*1024){ErrorMsg('حجم كل صورة يجب ألا يتجاوز 12 ميجابايت');return}}
  Busy(true);ErrorMsg('');Success('');PurchaseUploadProgress(0);const uploaded=[];
  try{
   const {data:sessionData,error:sessionError}=await supabase.auth.getSession();if(sessionError)throw sessionError;
   const accessToken=sessionData?.session?.access_token;if(!accessToken)throw new Error('انتهت جلسة الدخول، سجّل الدخول من جديد');
   const baseUrl=import.meta.env.VITE_SUPABASE_URL;const apiKey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
   for(let i=0;i<files.length;i++){
    const file=files[i];const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
    const path=profile.branch_id+'/'+invoiceId+'/'+Date.now()+'_'+i+'.'+ext;const encodedPath=path.split('/').map(encodeURIComponent).join('/');
    await new Promise((resolve,reject)=>{
     const xhr=new XMLHttpRequest();xhr.open('POST',baseUrl+'/storage/v1/object/purchase-invoices/'+encodedPath);
     xhr.setRequestHeader('Authorization','Bearer '+accessToken);xhr.setRequestHeader('apikey',apiKey);xhr.setRequestHeader('Content-Type',file.type);xhr.setRequestHeader('x-upsert','false');
     xhr.upload.onprogress=event=>{if(event.lengthComputable)PurchaseUploadProgress(Math.min(99,Math.round(((i+event.loaded/event.total)/files.length)*100)))};
     xhr.onload=()=>{if(xhr.status>=200&&xhr.status<300)resolve();else{let message='فشل رفع الصورة ('+xhr.status+')';try{const body=JSON.parse(xhr.responseText);message=body.message||body.error||message}catch{}reject(new Error(message))}};
     xhr.onerror=()=>reject(new Error('انقطع الاتصال أثناء رفع الصورة'));xhr.onabort=()=>reject(new Error('تم إلغاء رفع الصورة'));xhr.send(file);
    });uploaded.push(path);
   }
   const {error:dbErr}=await supabase.rpc('set_purchase_invoice_receipt_path',{p_invoice_id:invoiceId,p_path:uploaded[uploaded.length-1]});if(dbErr)throw dbErr;
   PurchaseUploadProgress(100);Success('تم تحميل '+files.length+' صورة وحفظها فعلياً مع فاتورة الشراء');
   await loadPurchaseInvoices();await loadPurchaseInvoiceImages(invoiceId);
  }catch(e){if(uploaded.length)await supabase.storage.from('purchase-invoices').remove(uploaded);ErrorMsg(e.message||'تعذر حفظ صور الفاتورة')}
  finally{Busy(false);setTimeout(()=>PurchaseUploadProgress(null),2200)}
 }
 async function uploadPurchaseReceipt(invoiceId,file){
  if(!file)return false;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){ErrorMsg('اختر صورة JPG أو PNG أو WEBP');return false}
  if(file.size>12*1024*1024){ErrorMsg('حجم الصورة يجب ألا يتجاوز 12 ميجابايت');return false}
  Busy(true);ErrorMsg('');Success('');PurchaseUploadProgress(0);
  try{
   const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
   if(sessionError)throw sessionError;
   const accessToken=sessionData?.session?.access_token;
   if(!accessToken)throw new Error('انتهت جلسة الدخول، سجّل الدخول من جديد');
   const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
   const path=profile.branch_id+'/'+invoiceId+'/'+Date.now()+'.'+ext;
   const baseUrl=import.meta.env.VITE_SUPABASE_URL;
   const apiKey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
   const encodedPath=path.split('/').map(encodeURIComponent).join('/');
   await new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    xhr.open('POST',baseUrl+'/storage/v1/object/purchase-invoices/'+encodedPath);
    xhr.setRequestHeader('Authorization','Bearer '+accessToken);
    xhr.setRequestHeader('apikey',apiKey);
    xhr.setRequestHeader('Content-Type',file.type);
    xhr.setRequestHeader('x-upsert','false');
    xhr.upload.onprogress=event=>{if(event.lengthComputable)PurchaseUploadProgress(Math.min(99,Math.round(event.loaded/event.total*100)))};
    xhr.onload=()=>{if(xhr.status>=200&&xhr.status<300){PurchaseUploadProgress(100);resolve()}else{let message='فشل رفع الصورة ('+xhr.status+')';try{message=JSON.parse(xhr.responseText).message||JSON.parse(xhr.responseText).error||message}catch{}reject(new Error(message))}};
    xhr.onerror=()=>reject(new Error('انقطع الاتصال أثناء رفع الصورة'));
    xhr.onabort=()=>reject(new Error('تم إلغاء رفع الصورة'));
    xhr.send(file);
   });
   const {error:dbErr}=await supabase.rpc('set_purchase_invoice_receipt_path',{p_invoice_id:invoiceId,p_path:path});
   if(dbErr){await supabase.storage.from('purchase-invoices').remove([path]);throw dbErr}
   Success('اكتمل تحميل الصورة وحُفظت تلقائياً في فاتورة الشراء');await loadPurchaseInvoices();return true;
  }catch(e){ErrorMsg(e.message||'تعذر حفظ صورة الفاتورة');return false}
  finally{Busy(false);setTimeout(()=>PurchaseUploadProgress(null),2200)}
 }
 async function chooseDailyPurchaseReceipt(file){
  if(!file)return;
  let invoice=purchaseInvoices.find(x=>x.issue_date===localDate()&&x.created_by===profile.id&&x.purchase_kind==='daily');
  if(!invoice){
   const {data,error}=await supabase.from('invoices').select('id,issue_date').eq('branch_id',profile.branch_id) .eq('invoice_type','purchase').eq('purchase_kind','daily').eq('issue_date',localDate()).eq('created_by',profile.id).order('created_at',{ascending:false}).limit(1).maybeSingle();
   if(error){ErrorMsg('تعذر العثور على فاتورة اليوم: '+error.message);return}
   invoice=data;
  }
  if(!invoice){ErrorMsg('لا توجد فاتورة شراء لليوم. أضف أصناف فاتورة اليوم أولاً ثم حمّل صورتها.');return}
  await uploadPurchaseReceipt(invoice.id,file);
 }
 async function openPurchaseReceipt(path){
  ErrorMsg('');
  const {data,error}=await supabase.storage.from('purchase-invoices').createSignedUrl(path,3600);
  if(error){ErrorMsg('تعذر فتح الصورة المحفوظة: '+error.message);return}
  PurchaseReceiptPreview({url:data.signedUrl,path});
 }
 async function savePurchaseInvoice(e){
  e.preventDefault();ErrorMsg('');Success('');
  if(!purchaseItems.length)return ErrorMsg('أضف صنفاً واحداً على الأقل');
  if(purchaseItems.some(x=>!Number.isFinite(Number(normalizePurchaseNumber(x.quantity)))||Number(normalizePurchaseNumber(x.quantity))<=0||!Number.isFinite(Number(x.unit_price))||Number(x.unit_price)<0))return ErrorMsg('أدخل كمية صحيحة أكبر من صفر وتحقق من الأسعار');
  Busy(true);
  try{
   const purchasePayload={
    p_issue_date:invoiceCreationDate(profile.role,purchaseDate),p_payment_method:purchaseMethod,p_notes:purchaseNotes.trim(),
    p_items:purchaseItems.map(x=>({item_name:x.item_name,quantity:Number(normalizePurchaseNumber(x.quantity)),unit:x.unit,unit_price:Number(x.unit_price)}))
   };
   if(purchaseMethod==='credit'&&(purchaseMode!=='individual'||!purchaseSupplierAccounts.some(x=>x.id===purchaseSupplierAccount)))throw new Error('اختر حساب المورد للفاتورة الآجلة');
   if(purchaseMode==='individual'&&purchaseMethod!=='credit'&&!purchaseSupplier.trim())throw new Error('أدخل اسم المورد');
   const {data,error}=purchaseMethod==='credit'
    ?await supabase.rpc('create_credit_purchase_invoice',{p_issue_date:purchasePayload.p_issue_date,p_notes:purchasePayload.p_notes,p_items:purchasePayload.p_items,p_supplier_account_id:purchaseSupplierAccount})
    :purchaseMode==='individual'
    ?await supabase.rpc('create_individual_purchase_invoice',{...purchasePayload,p_supplier_name:purchaseSupplier.trim()})
    :await supabase.rpc('append_or_create_daily_purchase_invoice',purchasePayload);
   if(error)throw error;
   if(purchaseReceiptFile&&data?.id){const imageSaved=await uploadPurchaseReceipt(data.id,purchaseReceiptFile);if(!imageSaved)throw new Error('لم تُحفظ صورة الفاتورة، أعد المحاولة')}
   Success((purchaseMode==='individual'?'تم إنشاء فاتورة الشراء رقم ':'تم حفظ الأصناف في فاتورة اليوم رقم ')+(data?.invoice_number||''));
   PurchaseItems([]);PurchaseSearch('');PurchaseReceiptFile(null);
   await loadPurchaseInvoices();if(purchaseMode==='daily')await loadDailyPurchaseInvoice(purchaseDate);else{PurchaseSupplier('');DailyPurchaseInvoice(null)}DV('purchases');
  }catch(e){ErrorMsg(e.message||'تعذر حفظ فاتورة الشراء')}
  finally{Busy(false)}
 }
 function updatePurchaseInlineRow(invoiceId,key,value){
  PurchaseInlineRows(old=>{const next={...(old[invoiceId]||{item_name:'',quantity:'',unit:'حبة',unit_price:''}),[key]:String(value)};if(key==='item_name'){const item=purchaseCatalog.find(x=>x.name===String(value));if(item)next.unit=item.unit||'حبة'}return {...old,[invoiceId]:next}});
 }
 async function saveInlinePurchaseLine(invoice,draft){
  if(purchaseInlineSaving.current.has(invoice.id))return;
  if(!draft||!draft.item_name?.trim()||!draft.quantity?.trim()||draft.unit_price===''||draft.unit_price==null)return;
  const quantity=Number(normalizePurchaseNumber(draft.quantity)),unitPrice=Number(normalizePurchaseNumber(draft.unit_price));
  if(!Number.isFinite(quantity)||quantity<=0||!Number.isFinite(unitPrice)||unitPrice<0){ErrorMsg('أدخل كمية صحيحة أكبر من صفر وسعر وحدة صحيحاً');return}
  purchaseInlineSaving.current.add(invoice.id);Busy(true);ErrorMsg('');
  try{
   const {error}=await supabase.rpc('add_daily_purchase_item',{
    p_invoice_id:invoice.id,p_item_name:draft.item_name.trim(),p_quantity:quantity,
    p_unit:(draft.unit||'حبة').trim()||'حبة',p_unit_price:unitPrice,
    p_notes:invoice.notes||null,p_payment_method:invoice.payment_method||'cash'
   });
   if(error)throw error;
   PurchaseInlineRows(old=>({...old,[invoice.id]:{item_name:'',quantity:'',unit:'حبة',unit_price:''}}));
   Success('تم حفظ الصنف، أُضيف سطر جديد للمتابعة');
   await loadPurchaseInvoices();
  }catch(e){ErrorMsg('تعذر حفظ الصنف: '+(e.message||'خطأ غير معروف'))}
  finally{purchaseInlineSaving.current.delete(invoice.id);Busy(false)}
 }
 async function savePurchaseLineEdit(e){
  e.preventDefault();Busy(true);ErrorMsg('');
  const {error}=await supabase.rpc('edit_purchase_item_and_date',{p_line_id:editingPurchaseLine.id,p_item_name:editingPurchaseLine.item_name,p_quantity:Number(editingPurchaseLine.quantity),p_unit:editingPurchaseLine.unit||'',p_unit_price:Number(editingPurchaseLine.unit_price),p_date:editingPurchaseLine.document_date!==editingPurchaseLine.original_date?editingPurchaseLine.document_date:null});
  if(error)ErrorMsg(error.message);else{Success('تم تعديل الصنف وتاريخ الفاتورة');if(editingPurchaseLine.document_date!==editingPurchaseLine.original_date&&purchaseFilterMode==='day')PurchaseCreateDate(editingPurchaseLine.document_date);EditingPurchaseLine(null);await loadPurchaseInvoices();await loadDailyPurchaseInvoice(purchaseDate)}
  Busy(false);
 }
 async function removePurchaseLine(line){
  if(enteredLocked(profile.role,line))return ErrorMsg(enteredLockMessage);
  if(!window.confirm('هل تريد حذف هذا الصنف من فاتورة الشراء؟'))return;
  Busy(true);const {error}=await supabase.rpc('delete_daily_purchase_item',{p_line_id:line.id});
  if(error)ErrorMsg(error.message);else{Success('تم حذف الصنف من الفاتورة');await loadPurchaseInvoices();await loadDailyPurchaseInvoice(purchaseDate)}
  Busy(false);
 }
 async function togglePurchaseItemEntered(line){
  if(!isManagerRole(profile.role)||enteredLocked(profile.role,line))return ErrorMsg(enteredLockMessage);
  Busy(true);ErrorMsg('');Success('');
  try{
   const nextEntered=!line.entered;
   const {error}=await supabase.rpc('set_purchase_invoice_item_entered',{p_item_id:line.id,p_entered:nextEntered});
   if(error)throw error;
   Success(nextEntered?'تم تحديد الصنف بأنه تم الإدخال':'تم إلغاء علامة تم الإدخال');
   await loadPurchaseInvoices();
  }catch(e){ErrorMsg(e.message||'تعذر تحديث حالة إدخال الصنف')}
  finally{Busy(false)}
 }
 async function deleteDailyPurchaseInvoice(invoice){
  if(documentEnteredLocked(profile.role,invoice))return ErrorMsg(enteredLockMessage);
  if(!window.confirm('هل تريد حذف فاتورة الشراء اليومية بالكامل مع جميع أصنافها؟'))return;
  Busy(true);ErrorMsg('');
  const {error}=await supabase.rpc('admin_delete_invoice',{p_invoice_id:invoice.id});
  if(error){ErrorMsg(error.message);Busy(false);return}
  Success('تم حذف فاتورة الشراء اليومية');DailyPurchaseInvoice(null);await loadPurchaseInvoices();Busy(false);
 }
 useEffect(()=>{if(!profile.cash_box_id){CashBoxName('غير مربوط');return}supabase.from('cash_boxes').select('name').eq('id',profile.cash_box_id).maybeSingle().then(({data})=>CashBoxName(data?.name||'صندوق المستخدم'))},[profile.cash_box_id]);
 useEffect(()=>{let live=true;(async()=>{const [{data,error},{data:accounts, error:accountsError}]=await Promise.all([supabase.rpc('list_branch_cashbox_beneficiaries'),supabase.from('chart_of_accounts').select('id,account_code,account_name,cash_box_id,parent_id').eq('branch_id',profile.branch_id).eq('is_active',true).order('account_code')]);if(live&&!error){const unique=new Map();(data||[]).forEach(x=>{if(x.cash_box_id&&!unique.has(x.cash_box_id))unique.set(x.cash_box_id,{id:x.cash_box_id,name:x.display_name||'مستخدم'});});VoucherCashBoxes([...unique.values()]);if(!targetCashBoxId&&profile.cash_box_id)TargetCashBoxId(profile.cash_box_id)}if(live&&!accountsError)VoucherAccounts((accounts||[]).filter(a=>a.cash_box_id||(!(String(a.account_name||'').trim().startsWith('صندوق'))&&!(accounts||[]).some(child=>child.parent_id===a.id))))})();return()=>{live=false}},[profile.branch_id,profile.cash_box_id]);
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
  e.preventDefault();const shouldPrint=e.nativeEvent?.submitter?.value==='print';Busy(true);ErrorMsg('');Success('');
  try{
   const recipientBoxId=targetCashBoxId||profile.cash_box_id;
   const normalizedParty=party.trim().replace(/\s+/g,' ').toLocaleLowerCase('ar');
   const matchedAccount=voucherAccounts.find(a=>a.account_name.trim().replace(/\s+/g,' ').toLocaleLowerCase('ar')===normalizedParty)||(voucherType==='payment'?voucherAccounts.find(a=>a.cash_box_id===recipientBoxId):null);
   if(!matchedAccount&&!(voucherType==='payment'&&recipientBoxId&&recipientBoxId!==profile.cash_box_id))throw new Error('اسم المستفيد غير مرتبط بحساب في دليل الحسابات؛ راجع اسم الحساب في دليل الحسابات');
   const resolvedAccountId=matchedAccount?.id||null;
   const isTransfer=voucherType==='payment'&&recipientBoxId&&recipientBoxId!==profile.cash_box_id;
   const rpcName=isTransfer?'transfer_between_user_cashboxes':voucherType==='payment'?'append_cashbox_payment_voucher':'append_cashbox_receipt_voucher';
   const rpcArgs=isTransfer?{
    p_voucher_date:issueDate,p_target_cash_box_id:recipientBoxId,p_amount:Number(amount),
    p_description:description.trim(),p_payment_method:payMethod
   }:voucherType==='payment'?{
    p_voucher_date:issueDate,p_payment_method:payMethod,p_target_cash_box_id:recipientBoxId,
    p_lines:[{party_name:party.trim(),amount:Number(amount),description:description.trim(),payment_method:payMethod,account_id:resolvedAccountId}]
   }:{
    p_voucher_date:issueDate,p_party_name:party.trim(),p_amount:Number(amount),
    p_description:description.trim(),p_payment_method:payMethod,p_target_cash_box_id:recipientBoxId,p_account_id:resolvedAccountId
   };
   const {data,error}=await supabase.rpc(rpcName,rpcArgs);
   if(error)throw error;
   const voucherNumber=isTransfer?data.payment_voucher_number:data.voucher_number;
   Success(isTransfer?'تم التحويل تلقائياً: سند صرف '+data.payment_voucher_number+' وسند قبض '+data.receipt_voucher_number:'تمت إضافة المستفيد إلى سند '+(voucherType==='payment'?'الصرف':'القبض')+' المتعدد رقم '+voucherNumber);
   const receiptData={type:voucherType==='payment'?'سند صرف متعدد':'سند قبض متعدد',number:voucherNumber,date:issueDate,party:party.trim(),amount:Number(amount),description:description.trim(),method:payMethod==='bank'?'تحويل بنكي':'نقداً',box:isTransfer?'صندوقك - المرسل':'صندوق '+(voucherCashBoxes.find(x=>x.id===recipientBoxId)?.name||cashBoxName)};
   Party('');Amount('');Description('');VoucherAccountId('');Show(false);await refresh();
   if(shouldPrint){
    try{await printVoucherThermal(receiptData,profile);Success(isTransfer?'تم التحويل وطباعة سند الصرف بنجاح':'تمت الإضافة وطباعة سند المستفيد بنجاح')}
    catch(printError){ErrorMsg('تم حفظ العملية، لكن تعذرت الطباعة: '+(printError.message||'تحقق من اتصال الطابعة'))}
   }else{Success(isTransfer?'تم التحويل وإضافة سند القبض إلى صندوق المستفيد':'تمت إضافة المستفيد إلى السند دون طباعة')}
  }catch(e){ErrorMsg(e.message||'تعذر حفظ السند')}
  finally{Busy(false)}
 }
 async function saveEditedLine(e){
  e.preventDefault();if(!editingLine)return;Busy(true);ErrorMsg('');
  const {error}=await supabase.rpc('edit_voucher_line_and_date',{p_line_id:editingLine.id,p_party_name:editingLine.party_name,p_amount:Number(editingLine.amount),p_description:editingLine.description,p_payment_method:editingLine.payment_method||'cash',p_date:editingLine.document_date!==editingLine.original_date?editingLine.document_date:null});
  if(error)ErrorMsg(error.message);else{Success('تم تعديل بيانات السند والتاريخ');if(editingLine.document_date!==editingLine.original_date&&voucherFilterMode==='day')VoucherFilterDay(editingLine.document_date);EditingLine(null);await refresh()}Busy(false);
 }
 async function deleteLine(line){
  if(enteredLocked(profile.role,line))return ErrorMsg(enteredLockMessage);
  if(!window.confirm('هل تريد حذف هذا البند من السند اليومي؟'))return;Busy(true);ErrorMsg('');
  const {error}=await supabase.rpc('delete_daily_voucher_line',{p_line_id:line.id});
  if(error)ErrorMsg(error.message);else{Success('تم حذف البند من السند');await refresh()}Busy(false);
 }
 async function printLedgerList(){try{await shareElementAsPdf(document.querySelector('.ledger-list'),{filename:'تقرير-بيان-'+(voucherType==='payment'?'سند-الصرف':'سند-القبض')+'-'+issueDate,title:'تقرير بيان '+(voucherType==='payment'?'سند الصرف':'سند القبض')+' · '+issueDate})}catch(e){ErrorMsg(e.message||'تعذر إنشاء أو مشاركة ملف PDF')}}
 const shown=userGroup(records.filter(r=>r.voucher_type===voucherType));
 const shownPurchases=userGroup(purchaseInvoices),shownJournal=userGroup(journalEntries);
 if(documentView==='home'&&purchaseSection)return <><div className="page-title"><div><h1>المشتريات</h1></div></div><div className="modules ledger-home-menu"><button className="module" onClick={()=>{DV('purchases');ShowPurchaseImages(false)}}><span className="module-icon orange"><ReceiptText/></span><span className="module-text"><b>فواتير الشراء</b><small>استعراض فواتير الموردين وحركتها</small></span><ChevronLeft/></button></div></>;
 if(documentView==='home')return <><div className="page-title"><div><small>الإدارة المالية</small><h1>الأستاذ العام</h1><p>اختر نوع المستند الذي تريد العمل عليه.</p></div></div><div className="modules ledger-home-menu"><button className="module receipt-voucher-module" onClick={()=>{VT('receipt');DV('vouchers');ErrorMsg('');Success('')}}><span className="module-icon receipt-module-icon"><Wallet/></span><span className="module-text"><b>سند قبض متعدد</b><small>إضافة مستفيدين إلى سند القبض</small></span><ChevronLeft/></button><button className="module" onClick={()=>{VT('payment');DV('vouchers');ErrorMsg('');Success('')}}><span className="module-icon red"><FileText/></span><span className="module-text"><b>سند صرف متعدد</b><small>إضافة مستفيدين إلى سند الصرف</small></span><ChevronLeft/></button><button className="module" onClick={()=>{DV('journal');ErrorMsg('');Success('')}}><span className="module-icon gold"><ArrowLeftRight/></span><span className="module-text"><b>سند قيد</b><small>إثبات حركة مالية بين حساب مدين وحساب دائن</small></span><ChevronLeft/></button></div></>;
 if(documentView==='purchase-menu')return <><div className="page-title"><div><small>المشتريات</small><h1>فواتير المشتريات</h1><p>إنشاء فاتورة تضم عدة أصناف أو استعراض الفواتير المحفوظة.</p></div></div><div className="modules ledger-home-menu"><button className="module" onClick={()=>{PurchaseMode('individual');PurchaseMethod('cash');PurchaseSupplierAccount('');PurchaseDate(invoiceCreationToday());PurchaseSupplier('');PurchaseItems([]);PurchaseSearch('');PurchaseNotes('');PurchaseReceiptFile(null);DV('purchase-new');ErrorMsg('');Success('')}}><span className="module-icon orange"><Plus/></span><span className="module-text"><b>إنشاء فاتورة</b><small>إضافة عدة أصناف مع تعديل الكمية والسعر والصنف</small></span><ChevronLeft/></button><button className="module" onClick={()=>{DV('purchases');ShowPurchaseImages(false);loadPurchaseInvoices(false)}}><span className="module-icon red"><ClipboardList/></span><span className="module-text"><b>استعراض الفواتير</b><small>عرض تفاصيل فواتير المشتريات السابقة</small></span><ChevronLeft/></button></div></>;
 if(documentView==='purchase-new')return <><div className="page-title"><div><small>الأستاذ العام</small><h1>{purchaseMode==='individual'?'إنشاء فاتورة شراء جديدة':dailyPurchaseInvoice?'إضافة أصناف إلى فاتورة اليوم':'إنشاء فاتورة الشراء اليومية'}</h1><p>{purchaseMode==='individual'?'فاتورة مستقلة برقم خاص، ويمكن إنشاء عدة فواتير في اليوم نفسه.':dailyPurchaseInvoice?'سيتم ضم الأصناف إلى الفاتورة اليومية نفسها رقم '+dailyPurchaseInvoice.invoice_number:'تُنشأ فاتورة يومية مستقلة للمستخدم وتُضاف إليها بقية الأصناف لاحقاً.'}</p></div></div><form className="records operation-form purchase-invoice-form" onSubmit={savePurchaseInvoice}>{error&&<div className="alert" role="alert">{error}</div>}{success&&<div className="auto-note" role="status">{success}</div>}<div className="operation-fields"><label>تاريخ الفاتورة<input type="date" required max={invoiceCreationToday()} disabled={!canChoosePurchaseDate} value={canChoosePurchaseDate?purchaseDate:invoiceCreationToday()} onChange={e=>{PurchaseDate(e.target.value);if(purchaseMode==='daily')loadDailyPurchaseInvoice(e.target.value)}}/></label><label>طريقة الدفع<select value={purchaseMethod} onChange={e=>{PurchaseMethod(e.target.value);PurchaseSupplierAccount('')}}><option value="cash">نقداً</option><option value="bank">تحويل بنكي</option>{purchaseMode==='individual'&&<option value="credit">آجل (على حساب المورد)</option>}</select></label>{purchaseMode==='individual'&&(purchaseMethod==='credit'?<label>حساب المورد<select required value={purchaseSupplierAccount} onChange={e=>PurchaseSupplierAccount(e.target.value)}><option value="">اختر المورد</option>{purchaseSupplierAccounts.map(x=><option key={x.id} value={x.id}>{x.account_name}</option>)}</select><small>تُسجل المديونية دون خصم من الصندوق.</small></label>:<label>اسم المورد<input required value={purchaseSupplier} onChange={e=>PurchaseSupplier(e.target.value)} placeholder="أدخل اسم المورد"/></label>)}<label>ملاحظات<textarea rows="2" value={purchaseNotes} onChange={e=>PurchaseNotes(e.target.value)} placeholder="ملاحظات الفاتورة"/></label></div><div className="stock-search invoice-search"><Search size={22}/><input value={purchaseSearch} onChange={e=>PurchaseSearch(e.target.value)} placeholder="ابحث عن صنف لإضافته إلى الفاتورة…"/></div>{purchaseSearch.trim()&&<div className="stock-results">{purchaseCatalog.filter(x=>[x.name,x.item_code,x.barcode].some(v=>String(v||'').toLowerCase().includes(purchaseSearch.trim().toLowerCase()))).slice(0,20).map(x=><button type="button" key={x.id} onClick={()=>addPurchaseItem(x)}>{x.name}<small>{x.unit||'حبة'}</small><Plus/></button>)}</div>}<div className="purchase-items-list">{purchaseItems.map((x,i)=><div className="purchase-item-card" key={x.inventory_item_id+'-'+i}><label className="purchase-item-name-field">الصنف<input className="purchase-item-name" value={x.item_name} onChange={e=>changePurchaseItem(i,'item_name',e.target.value)} aria-label="اسم الصنف"/></label><label className="purchase-quantity-field">الكمية<div className="purchase-quantity-control"><button type="button" aria-label="تقليل الكمية" onClick={()=>adjustPurchaseQuantity(i,-1)}>−</button><input type="text" inputMode="decimal" dir="ltr" autoComplete="off" autoCorrect="off" spellCheck="false" enterKeyHint="done" placeholder="0" value={x.quantity} onChange={e=>changePurchaseItem(i,'quantity',e.target.value)}/><button type="button" aria-label="زيادة الكمية" onClick={()=>adjustPurchaseQuantity(i,1)}>+</button></div></label><label className="purchase-unit-field">الوحدة<PurchaseUnitInput item={purchaseCatalog.find(item=>item.id===x.inventory_item_id||item.name===x.item_name)} value={x.unit} quantity={x.quantity} onChange={v=>changePurchaseItem(i,'unit',v)}/></label><label className="purchase-price-field">سعر الوحدة<MoneyInput type="number" min="0" step="0.01" value={x.unit_price} onChange={e=>changePurchaseItem(i,'unit_price',e.target.value)}/></label><strong className="purchase-line-total">{(Number(normalizePurchaseNumber(x.quantity)||0)*Number(x.unit_price||0)).toLocaleString('en-US')}</strong><button type="button" className="soft purchase-remove-item" aria-label="حذف الصنف" onClick={()=>PurchaseItems(old=>old.filter((_,j)=>j!==i))}><Trash2/></button></div>)}</div><div className="invoice-grand-total"><span>إجمالي الفاتورة</span><b>{purchaseItems.reduce((n,x)=>n+Number(x.quantity||0)*Number(x.unit_price||0),0).toLocaleString('en-US')}</b></div><div className="modal-actions"><button type="button" className="soft" onClick={()=>DV('purchases')}>إلغاء</button><button type="submit" className="primary" disabled={busy||!purchaseItems.length}>{busy?'جارٍ الحفظ…':'حفظ فاتورة الشراء'} <CheckCircle2/></button></div></form></>;
 if(documentView==='purchases')return <><div className="page-title"><div><small>المشتريات</small><h1>فواتير الشراء</h1><p>استعراض فواتير الموردين وإضافة أصناف إلى فاتورة اليوم المحدد.</p></div></div><section className="records report-filters">{userPicker}<label>عرض الفواتير<select value={purchaseFilterMode} onChange={e=>PurchaseFilterMode(e.target.value)}><option value="day">خلال يوم</option><option value="month">خلال شهر</option><option value="range">خلال الفترة من–إلى</option><option value="until">حتى اليوم</option></select></label>{purchaseFilterMode==='day'&&<label>تاريخ البيان وإضافة الصنف<input type="date" value={purchaseCreateDate} onChange={e=>PurchaseCreateDate(e.target.value)}/></label>}{purchaseFilterMode==='month'&&<label>الشهر<input type="month" value={purchaseFilterMonth} onChange={e=>PurchaseFilterMonth(e.target.value)}/></label>}{purchaseFilterMode==='range'&&<><label>من تاريخ<input type="date" value={purchaseFilterFrom} onChange={e=>PurchaseFilterFrom(e.target.value)}/></label><label>إلى تاريخ<input type="date" value={purchaseFilterTo} onChange={e=>PurchaseFilterTo(e.target.value)}/></label></>}<button type="button" className="soft" onClick={()=>loadPurchaseInvoices()}><RefreshCw/> تحديث النتائج</button></section><section className="records purchase-records"><div className="records-head purchase-records-head"><div><b>فواتير الشراء</b><small>{purchaseInvoices.length} فاتورة</small></div><button type="button" className="primary" disabled={busy} onClick={async()=>{PurchaseMode('individual');PurchaseMethod('cash');PurchaseSupplierAccount('');PurchaseDate(canChoosePurchaseDate?purchaseCreateDate:invoiceCreationToday());PurchaseSupplier('');PurchaseItems([]);PurchaseSearch('');PurchaseReceiptFile(null);PurchaseNotes('');await loadPurchaseCatalog();DV('purchase-new');ErrorMsg('');Success('')}}><Plus/> إنشاء فاتورة جديدة</button><button className="soft" onClick={()=>loadPurchaseInvoices()}><RefreshCw/> تحديث</button></div>{error&&<div className="alert" role="alert">{error}</div>}{purchaseUploadProgress!==null&&<div className="purchase-upload-progress" role="status"><div><b>{purchaseUploadProgress===100?'اكتمل التحميل':'جارٍ تحميل صورة الفاتورة'}</b><strong>{purchaseUploadProgress}%</strong></div><div className="purchase-upload-track"><span style={{width:purchaseUploadProgress+'%'}}/></div></div>}{shownPurchases.length?shownPurchases.map((x,i)=><React.Fragment key={x.id}>{groupHeader(shownPurchases,x,i)}<article data-operation-id={x.id} className="purchase-invoice-record" id={'purchase-'+x.id} key={x.id}><div className="purchase-invoice-record-head"><div className="purchase-invoice-record-title"><b>فاتورة الشراء · {x.invoice_number||'—'}</b><span>التاريخ: {x.issue_date} · المورد: {x.customer_name||'بدون مورد'} · {x.payment_method==='credit'?'آجل':x.payment_method==='bank'?'تحويل بنكي':'نقداً'}</span><strong>إجمالي الفاتورة: {Number(x.total||0).toLocaleString('en-US')}</strong></div><div className="purchase-invoice-record-actions">{(isManagerRole(profile.role)||x.created_by===profile.id)&&<button type="button" className="soft" onClick={()=>{PurchaseInlineOpen(old=>({...old,[x.id]:!old[x.id]}));PurchaseInlineRows(old=>({...old,[x.id]:old[x.id]||{item_name:'',quantity:'',unit:'حبة',unit_price:''}}));if(!purchaseCatalog.length)loadPurchaseCatalog()}}><Plus size={16}/> إضافة صنف جديد</button>}{x.purchase_receipt_path&&<button type="button" className="soft" onClick={()=>openPurchaseReceipt(x.purchase_receipt_path)}><FileText/> عرض الصورة</button>}<input id={'purchase-images-'+x.id} type="file" accept="image/jpeg,image/png,image/webp" multiple style={{display:'none'}} onChange={e=>{const files=e.target.files;if(files?.length)uploadPurchaseInvoiceImages(x.id,files);e.target.value=''}}/><button type="button" className="soft" disabled={busy} onClick={()=>document.getElementById('purchase-images-'+x.id)?.click()}><Plus size={16}/> تحميل صور الفاتورة</button><button type="button" className="soft" onClick={()=>loadPurchaseInvoiceImages(x.id)}><FileText/> الصور المحفوظة {purchaseInvoiceImages[x.id]?.length?'('+purchaseInvoiceImages[x.id].length+')':''}</button><button type="button" className="soft pdf-action" onClick={()=>shareElementAsPdf(document.getElementById('purchase-'+x.id),{filename:'فاتورة-الشراء-'+x.issue_date+'-'+(x.invoice_number||x.id.slice(0,6)),title:'فاتورة الشراء · '+(x.invoice_number||'')+' · '+x.issue_date})}><FileText/> مشاركة PDF</button><button type="button" className="soft danger-soft" disabled={documentEnteredLocked(profile.role,x)} title={documentEnteredLocked(profile.role,x)?enteredLockMessage:undefined} onClick={()=>deleteDailyPurchaseInvoice(x)}><Trash2/> حذف الفاتورة</button></div></div><div className="structured-table-wrap purchase-lines-wrap"><table className="report-table structured-data-table purchase-lines-table"><thead><tr><th>الصنف</th><th>الكمية</th><th>الوحدة</th><th>سعر الوحدة</th><th>الإجمالي</th><th>الإجراءات</th></tr></thead><tbody>{(x.invoice_items||[]).length?x.invoice_items.map(line=><tr key={line.id} className={line.entered?'purchase-item-entered':''}><td><b>{line.item_name}</b>{line.entered&&<em className="purchased-mark">✓ تم الإدخال</em>}</td><td>{line.quantity}<PurchaseUnitDetails item={purchaseCatalog.find(i=>i.name===line.item_name)} quantity={line.quantity} unit={line.unit}/></td><td>{line.unit||'—'}</td><td>{Number(line.unit_price||0).toLocaleString('en-US')}</td><td>{Number(line.line_total||0).toLocaleString('en-US')}</td><td><div className="purchase-line-actions">{isManagerRole(profile.role)&&<button type="button" className={'soft purchase-mark-button '+(line.entered?'is-purchased':'')} disabled={busy||enteredLocked(profile.role,line)} onClick={()=>togglePurchaseItemEntered(line)}>{line.entered?'إلغاء تم الإدخال':'تم الإدخال'}</button>}<button type="button" className="soft" disabled={enteredLocked(profile.role,line)} onClick={()=>EditingPurchaseLine({...line,quantity:String(line.quantity),unit_price:String(line.unit_price),document_date:x.issue_date,original_date:x.issue_date,date_locked:documentEnteredLocked(profile.role,x)})}><Pencil size={14}/> تعديل</button><button type="button" className="soft danger-soft" disabled={enteredLocked(profile.role,line)} onClick={()=>removePurchaseLine(line)}><Trash2 size={14}/> حذف</button></div></td></tr>):<tr><td colSpan={6}>لا توجد أصناف مسجلة</td></tr>}{purchaseInlineOpen[x.id]&&(isManagerRole(profile.role)||x.created_by===profile.id)&&<tr className="purchase-inline-entry-row"><td><input list={'purchase-inline-catalog-'+x.id} aria-label="اسم الصنف الجديد" placeholder="ابحث عن الصنف" value={(purchaseInlineRows[x.id]||{}).item_name||''} onChange={e=>updatePurchaseInlineRow(x.id,'item_name',e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();saveInlinePurchaseLine(x,purchaseInlineRows[x.id])}}}/><datalist id={'purchase-inline-catalog-'+x.id}>{purchaseCatalog.map(item=><option key={item.id} value={item.name}/>)}</datalist></td><td><input aria-label="كمية الصنف الجديد" inputMode="decimal" placeholder="الكمية" value={(purchaseInlineRows[x.id]||{}).quantity||''} onChange={e=>updatePurchaseInlineRow(x.id,'quantity',e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();saveInlinePurchaseLine(x,purchaseInlineRows[x.id])}}}/></td><td><input aria-label="وحدة الصنف الجديد" list={'purchase-inline-units-'+x.id} placeholder="حبة" value={(purchaseInlineRows[x.id]||{}).unit??'حبة'} onChange={e=>updatePurchaseInlineRow(x.id,'unit',e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();saveInlinePurchaseLine(x,purchaseInlineRows[x.id])}}}/><datalist id={'purchase-inline-units-'+x.id}>{purchaseUnitOptions(purchaseCatalog.find(i=>i.name===(purchaseInlineRows[x.id]||{}).item_name)).map(u=><option key={u} value={u}/>)}</datalist><PurchaseUnitDetails item={purchaseCatalog.find(i=>i.name===(purchaseInlineRows[x.id]||{}).item_name)} quantity={(purchaseInlineRows[x.id]||{}).quantity} unit={(purchaseInlineRows[x.id]||{}).unit}/></td><td><MoneyInput aria-label="سعر وحدة الصنف الجديد" inputMode="decimal" placeholder="السعر" value={(purchaseInlineRows[x.id]||{}).unit_price||''} onChange={e=>updatePurchaseInlineRow(x.id,'unit_price',e.target.value)} onBlur={()=>saveInlinePurchaseLine(x,purchaseInlineRows[x.id])} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();saveInlinePurchaseLine(x,purchaseInlineRows[x.id])}}}/></td><td className="purchase-inline-hint">—</td><td className="purchase-inline-hint">سطر جديد</td></tr>}</tbody></table></div>{purchaseInvoiceImages[x.id]?.length>0&&<div className="purchase-invoice-image-gallery">{purchaseInvoiceImages[x.id].map((img,i)=><button type="button" className="soft" key={img.path} onClick={()=>PurchaseReceiptPreview({url:img.url,path:img.path})}>عرض الصورة {i+1}</button>)}</div>}</article></React.Fragment>):<div className="empty"><FileText/><b>{showPurchaseImages?'لا توجد صور فواتير شراء محمّلة':'لا توجد فواتير شراء'}</b><small>اختر التاريخ أعلاه ثم اضغط «إضافة صنف» لبدء فاتورة الشراء.</small></div>}</section>{editingPurchaseLine&&<div className="overlay" onClick={()=>EditingPurchaseLine(null)}><form className="modal" onSubmit={savePurchaseLineEdit} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>فاتورة الشراء</small><h2>تعديل صنف</h2></div><button type="button" onClick={()=>EditingPurchaseLine(null)}><CloseIcon/></button></div><label>تاريخ الفاتورة<input aria-label="تاريخ الفاتورة" type="date" required disabled={editingPurchaseLine.date_locked} value={editingPurchaseLine.document_date||''} onChange={e=>EditingPurchaseLine({...editingPurchaseLine,document_date:e.target.value})}/><small>يتغير تاريخ كامل الفاتورة.</small></label><label>اسم الصنف<input required value={editingPurchaseLine.item_name} onChange={e=>EditingPurchaseLine({...editingPurchaseLine,item_name:e.target.value})}/></label><label>الكمية<input required type="number" min="0.001" step="0.001" value={editingPurchaseLine.quantity} onChange={e=>EditingPurchaseLine({...editingPurchaseLine,quantity:e.target.value})}/></label><label>الوحدة<PurchaseUnitInput item={purchaseCatalog.find(i=>i.name===editingPurchaseLine.item_name)} value={editingPurchaseLine.unit} quantity={editingPurchaseLine.quantity} onChange={v=>EditingPurchaseLine({...editingPurchaseLine,unit:v})}/></label><label>سعر الوحدة<MoneyInput required type="number" min="0" step="0.01" value={editingPurchaseLine.unit_price} onChange={e=>EditingPurchaseLine({...editingPurchaseLine,unit_price:e.target.value})}/></label><div className="modal-actions"><button type="button" className="soft" onClick={()=>EditingPurchaseLine(null)}>إلغاء</button><button className="primary" disabled={busy}>حفظ التعديل</button></div></form></div>}{purchaseReceiptPreview&&<div className="overlay" onClick={()=>PurchaseReceiptPreview(null)}><section className="modal purchase-image-preview" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>صورة محفوظة في فواتير الشراء</small><h2>معاينة صورة الفاتورة</h2></div><button type="button" onClick={()=>PurchaseReceiptPreview(null)}><CloseIcon/></button></div><img src={purchaseReceiptPreview.url} alt="صورة فاتورة الشراء المحفوظة" style={{display:'block',width:'100%',maxHeight:'70vh',objectFit:'contain',background:'#f5f5f5',borderRadius:12}}/><div className="modal-actions"><a className="soft" href={purchaseReceiptPreview.url} target="_blank" rel="noreferrer">فتح الصورة بالحجم الكامل</a><button type="button" className="primary" onClick={()=>PurchaseReceiptPreview(null)}>إغلاق</button></div></section></div>}</>;;
 if(documentView==='journal')return <><div className="page-title"><div><small>الأستاذ العام · القيود المحاسبية</small><h1>سند قيد</h1><p>قيد مزدوج متوازن: إجمالي المدين يساوي إجمالي الدائن.</p></div></div>
 <form className="records operation-form" onSubmit={saveJournalEntry}>
  <div className="operation-fields">
   <label>تاريخ القيد<input type="date" required value={journalDate} onChange={e=>JournalDate(e.target.value)}/></label>
   <label>الحساب المدين<input required list="journal-debit-accounts" autoComplete="off" placeholder="ابحث باسم الحساب" value={journalDebitSearch} onChange={e=>{const v=e.target.value;JournalDebitSearch(v);const a=journalAccounts.find(x=>x.account_name===v);JournalDebit(a?.id||"")}}/><datalist id="journal-debit-accounts">{journalAccounts.map(a=><option key={a.id} value={a.account_name}/>)}</datalist></label>
   <label>الحساب الدائن<input required list="journal-credit-accounts" autoComplete="off" placeholder="ابحث باسم الحساب" value={journalCreditSearch} onChange={e=>{const v=e.target.value;JournalCreditSearch(v);const a=journalAccounts.find(x=>x.account_name===v);JournalCredit(a?.id||"")}}/><datalist id="journal-credit-accounts">{journalAccounts.map(a=><option key={a.id} value={a.account_name}/>)}</datalist></label>
   <label>المبلغ<MoneyInput required type="number" min="0.01" step="0.01" value={journalAmount} onChange={e=>JournalAmount(e.target.value)} placeholder="0.00"/></label>
   <label className="full">البيان<textarea required rows="2" value={journalDescription} onChange={e=>JournalDescription(e.target.value)} placeholder="اكتب سبب القيد أو تفاصيل العملية"/></label>
  </div>
  <div className="auto-note">سيتم إنشاء طرف مدين وطرف دائن بالمبلغ نفسه. عند الصرف من صندوق، اختر الصندوق في الحساب الدائن والحساب المستفيد في الحساب المدين. عند القبض يكون الصندوق مديناً.</div>
  {error&&<div className="alert">{error}</div>}{success&&<div className="auto-note">{success}</div>}
  <div className="modal-actions"><button className="primary" disabled={journalBusy||journalAccounts.length<2}>{journalBusy?'جارٍ الحفظ…':'حفظ سند القيد'} <CheckCircle2/></button></div>
 </form>
 <section className="records report-filters ledger-voucher-filters">{userPicker}<label>عرض القيود<select value={voucherFilterMode} onChange={e=>VoucherFilterMode(e.target.value)}><option value="day">خلال يوم</option><option value="month">خلال شهر</option><option value="range">خلال الفترة من–إلى</option><option value="until">حتى اليوم</option></select></label>{voucherFilterMode==='day'&&<label>التاريخ<input type="date" value={voucherFilterDay} onChange={e=>VoucherFilterDay(e.target.value)}/></label>}{voucherFilterMode==='month'&&<label>الشهر<input type="month" value={voucherFilterMonth} onChange={e=>VoucherFilterMonth(e.target.value)}/></label>}{voucherFilterMode==='range'&&<><label>من تاريخ<input type="date" value={voucherFilterFrom} onChange={e=>VoucherFilterFrom(e.target.value)}/></label><label>إلى تاريخ<input type="date" value={voucherFilterTo} onChange={e=>VoucherFilterTo(e.target.value)}/></label></>}<button type="button" className="soft" onClick={loadJournalEntries}><RefreshCw/> تحديث القيود</button></section>
 {docManager&&<JournalAccountStatement accounts={journalAccounts} revision={journalEntries}/> }<section className="records ledger-list"><div className="records-head"><b>سجل سندات القيد</b></div>{journalEntries.length===0?<div className="empty"><FileText/><b>لا توجد قيود خلال الفترة المحددة</b></div>:journalEntries.map(entry=><div className="daily-voucher" key={entry.id}><div className="daily-voucher-head"><b>قيد رقم {entry.entry_number}</b><span>{entry.entry_date} · {entry.description}</span><b>{Number(entry.total_amount).toLocaleString('en-US')}</b></div><div className="voucher-table-head"><span>الحساب</span><span>مدين</span><span>دائن</span></div>{(entry.journal_entry_lines||[]).map(line=><div className="voucher-table-row" key={line.id}><b>{line.chart_of_accounts?.account_code} · {line.chart_of_accounts?.account_name}</b><b>{line.entry_side==='debit'?Number(line.amount).toLocaleString('en-US'):'—'}</b><b>{line.entry_side==='credit'?Number(line.amount).toLocaleString('en-US'):'—'}</b></div>)}</div>)}</section>
 </>;
 return <><div className="page-title"><div><small>الحركة المالية</small><h1>{voucherType==='payment'?'سند صرف متعدد':'سند قبض متعدد'}</h1><p>مرتبطة بصندوقك: {cashBoxName||'جارٍ تحديد الصندوق'}.</p></div><div> <button className="primary add" onClick={()=>{ErrorMsg('');Success('');Party('');Amount('');Description('');Show(true)}}><Plus/> إضافة مستفيد</button></div></div>
 <section className="records report-filters ledger-voucher-filters">{userPicker}<label>عرض السندات<select value={voucherFilterMode} onChange={e=>VoucherFilterMode(e.target.value)}><option value="day">خلال يوم</option><option value="month">خلال شهر</option><option value="range">خلال الفترة من–إلى</option><option value="until">حتى اليوم</option></select></label>{voucherFilterMode==='day'&&<label>التاريخ<input type="date" value={voucherFilterDay} onChange={e=>VoucherFilterDay(e.target.value)}/></label>}{voucherFilterMode==='month'&&<label>الشهر<input type="month" value={voucherFilterMonth} onChange={e=>VoucherFilterMonth(e.target.value)}/></label>}{voucherFilterMode==='range'&&<><label>من تاريخ<input type="date" value={voucherFilterFrom} onChange={e=>VoucherFilterFrom(e.target.value)}/></label><label>إلى تاريخ<input type="date" value={voucherFilterTo} onChange={e=>VoucherFilterTo(e.target.value)}/></label></>}<button type="button" className="soft" onClick={refresh}><RefreshCw/> تحديث النتائج</button></section>
 <div className="toolbar ledger-type-tabs"><span className={'ledger-current-type '+(voucherType==='receipt'?'receipt-current':'payment-current')}>{voucherType==='payment'?'سند الصرف متعدد':'سند القبض متعدد'}</span><span className="ledger-current-type">تاريخ الإنشاء: {issueDate}</span></div>
 <section className={'records ledger-list '+(voucherType==='receipt'?'receipt-vouchers':'payment-vouchers')}><div className="records-head"><b>{voucherType==='payment'?'بيان سند الصرف':'بيان سند القبض'} · {issueDate}</b><button type="button" className="soft pdf-action" onClick={printLedgerList}><FileText/> حفظ / مشاركة PDF</button></div>
 {shown.length===0?<div className="empty"><FileText/><b>لا توجد بنود لهذا التاريخ</b><small>اختر تاريخاً آخر لعرض سندات الأيام السابقة.</small></div>:shown.map((r,i)=><React.Fragment key={r.id}>{groupHeader(shown,r,i)}<div id={'voucher-'+r.id} data-operation-id={r.id} className="daily-voucher" key={r.id}><div className="daily-voucher-head"><b>{r.voucher_number}</b><span>{r.voucher_type==='payment'?'سند صرف متعدد':'سند قبض متعدد'} · {r.voucher_date} · صندوق المستخدم</span><b>{Number(r.amount).toLocaleString('en-US')}</b></div><div className="voucher-table-head"><span>اسم المستفيد</span><span>المبلغ</span><span>البيان</span></div>{(r.financial_voucher_lines||[]).sort((a,b)=>a.line_number-b.line_number).map(line=><div className="voucher-table-row" key={line.id}><b>{line.party_name} {line.entered&&<em className="entered-mark">✓ تم الإدخال</em>}</b><b>{Number(line.amount).toLocaleString('en-US')}</b><span>{line.description}</span><div className="voucher-line-actions">{isManagerRole(profile.role)&&<button type="button" className={'soft purchase-mark-button '+(line.entered?'is-purchased':'')} disabled={busy||enteredLocked(profile.role,line)} onClick={()=>toggleVoucherLineEntered(line)}>{line.entered?'إلغاء تم الإدخال':'تم الإدخال'}</button>}<button type="button" className="soft" disabled={enteredLocked(profile.role,line)||r.status!=='pending'||(r.created_by!==profile.id&&!isManagerRole(profile.role))} onClick={()=>EditingLine({...line,payment_method:line.payment_method||'cash',document_date:r.voucher_date,original_date:r.voucher_date,date_locked:documentEnteredLocked(profile.role,r,"financial_voucher_lines")})}><Pencil size={15}/> تعديل</button><button type="button" className="soft danger-soft" disabled={enteredLocked(profile.role,line)||r.status!=='pending'||(r.created_by!==profile.id&&!isManagerRole(profile.role))} onClick={()=>deleteLine(line)}><Trash2 size={15}/> حذف</button></div></div>)}</div></React.Fragment>)}
 </section>
 {success&&<div className="auto-note">{success}</div>}{error&&<div className="alert">{error}</div>}
 {editingLine&&<div className="overlay" onClick={()=>EditingLine(null)}><form className="modal" onSubmit={saveEditedLine} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>تعديل بند السند</small><h2>تعديل بيانات المستفيد</h2></div><button type="button" onClick={()=>EditingLine(null)}><CloseIcon/></button></div><label>تاريخ السند<input aria-label="تاريخ السند" type="date" required disabled={editingLine.date_locked} value={editingLine.document_date||''} onChange={e=>EditingLine({...editingLine,document_date:e.target.value})}/><small>يتغير تاريخ كامل السند.</small></label><label>اسم المستفيد<input required value={editingLine.party_name} onChange={e=>EditingLine({...editingLine,party_name:e.target.value})}/></label><label>المبلغ<MoneyInput required type="number" min="0.01" step="0.01" value={editingLine.amount} onChange={e=>EditingLine({...editingLine,amount:e.target.value})}/></label><label>البيان<input required value={editingLine.description} onChange={e=>EditingLine({...editingLine,description:e.target.value})}/></label><label>طريقة الدفع<select value={editingLine.payment_method} onChange={e=>EditingLine({...editingLine,payment_method:e.target.value})}><option value="cash">نقداً</option><option value="bank">تحويل بنكي</option></select></label><div className="modal-actions"><button type="button" className="soft" onClick={()=>EditingLine(null)}>إلغاء</button><button className="primary" disabled={busy}>حفظ التعديل</button></div></form></div>}
 {show&&<div className="overlay" onClick={()=>Show(false)}><form className="modal" onSubmit={submit} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>تاريخ السند</small><h2>{voucherType==='payment'?'إضافة مستفيد لسند الصرف متعدد':'إضافة مستفيد لسند القبض متعدد'}</h2></div><button type="button" onClick={()=>Show(false)}><CloseIcon/></button></div><label>تاريخ إنشاء السند<input type="date" required value={issueDate} onChange={e=>ID(e.target.value)}/></label>
 <div className="auto-note"><CheckCircle2/> كل عملية حفظ تضيف بنداً جديداً إلى سند اليوم نفسه.</div>
 <label className="beneficiary-field">اسم المستفيد / الطرف<input value={party} onFocus={()=>PartySuggestionsOpen(true)} onBlur={()=>setTimeout(()=>PartySuggestionsOpen(false),140)} onChange={e=>{Party(e.target.value);PartySuggestionsOpen(true)}} required autoComplete="off" placeholder="اكتب اسم الطرف"/>{partySuggestionsOpen&&party.trim()&&<div className="beneficiary-suggestions">{[...new Set([...voucherCashBoxes.map(box=>voucherAccounts.find(account=>account.cash_box_id===box.id)?.account_name||'صندوق '+box.name),...voucherAccounts.map(account=>account.account_name)])].filter(name=>name.toLocaleLowerCase('ar').includes(party.trim().toLocaleLowerCase('ar'))).slice(0,8).map(name=><button type="button" key={name} onMouseDown={e=>{e.preventDefault();Party(name);PartySuggestionsOpen(false)}}>{name}</button>)}</div>}</label>
 <label>المبلغ<MoneyInput type="number" min="0.01" step="0.01" value={amount} onChange={e=>Amount(e.target.value)} required placeholder="0"/></label>
 <label>البيان / الملاحظات<input value={description} onChange={e=>Description(e.target.value)} required placeholder="مثال: قيمة وقود"/></label>
 <label>طريقة الدفع<select value={payMethod} onChange={e=>PM(e.target.value)}><option value="cash">نقداً</option><option value="bank">تحويل بنكي</option></select></label>
 <button type="button" className="soft voice-voucher" disabled={voiceBusy} onClick={addVoucherVoice}><Mic/> {voiceBusy?'جارٍ الاستماع…':'إدخال بالصوت'}</button>
 {error&&<div className="alert">{error}</div>}
 <div className="modal-actions"><button type="button" className="soft" onClick={()=>Show(false)}>إلغاء</button><button type="submit" name="submitMode" value="save" className="soft" disabled={busy}>{busy?'جارٍ الحفظ…':'إضافة فقط'}</button><button type="submit" name="submitMode" value="print" className="primary" disabled={busy}>{busy?'جارٍ الحفظ…':'إضافة وطباعة'} <Printer/></button></div>
 </form></div>}
 </>;
}


function CashboxBalances({profile,isVisible=true}){
 const manager=isManagerRole(profile.role);
 const [boxes,Boxes]=useState([]),[selected,Selected]=useState(null),[invoices,Invoices]=useState([]),[vouchers,Vouchers]=useState([]),[counterMovements,CounterMovements]=useState([]),[periodMode,PeriodMode]=useState('until'),[filterFrom,FilterFrom]=useState(localDate()),[filterTo,FilterTo]=useState(localDate()),[filterMonth,FilterMonth]=useState(localDate().slice(0,7)),[from,From]=useState('2000-01-01'),[to,To]=useState(localDate()),[busy,Busy]=useState(false),[error,ErrorMsg]=useState(''),[voucherModal,VoucherModal]=useState(null),[voucherDate,VoucherDate]=useState(localDate()),[voucherParty,VoucherParty]=useState(''),[voucherPartySuggestionsOpen,VoucherPartySuggestionsOpen]=useState(false),[voucherAmountInput,VoucherAmount]=useState(''),[voucherDescription,VoucherDescription]=useState(''),[voucherMethod,VoucherMethod]=useState('cash'),[voucherBusy,VoucherBusy]=useState(false),[voucherMessage,VoucherMessage]=useState(''),[voucherPermissions,VoucherPermissions]=useState({receipt:false,payment:false}),[voucherCashBoxes,VoucherCashBoxes]=useState([]),[voucherAccounts,VoucherAccounts]=useState([]),[voucherTargetCashBoxId,VoucherTargetCashBoxId]=useState(profile.cash_box_id||''),[voucherAccountId,VoucherAccountId]=useState('');
 const fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2});
 const flow=x=>x.invoice_type==='purchase'?-1:1;
 const invoiceAmount=x=>x.payment_method==='bank'?0:Number(x.total||0);
 const voucherAmount=x=>Number(x.amount||0);
 const range=()=>{const today=localDate();if(periodMode==='day')return {start:filterFrom,end:filterFrom};if(periodMode==='month'){const y=Number(filterMonth.slice(0,4)),m=Number(filterMonth.slice(5,7));return {start:filterMonth+'-01',end:filterMonth+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0')}}if(periodMode==='range')return {start:filterFrom,end:filterTo};return {start:'2000-01-01',end:today}};
 const loadAll=async(table,columns,dateColumn,endDate)=>{const rows=[];let offset=0;while(true){const {data,error}=await supabase.from(table).select(columns).eq('branch_id',profile.branch_id).neq('status','cancelled').lte(dateColumn,endDate).order(dateColumn,{ascending:true}).range(offset,offset+999);if(error)throw error;rows.push(...(data||[]));if(!data||data.length<1000)break;offset+=1000}return rows};
 const calculateBalance=(box,inv,vch,endDate,counter)=>inv.filter(x=>x.cash_box_id===box.id&&['purchase','delivery','nutrition'].includes(x.invoice_type)&&(x.issue_date||'')<=endDate).reduce((n,x)=>n+flow(x)*invoiceAmount(x),0)+vch.filter(x=>x.cash_box_id===box.id&&(x.voucher_date||'')<=endDate).reduce((n,x)=>n+(x.voucher_type==='receipt'?1:-1)*voucherAmount(x),0)+cashboxCounterNet(counter,box.id,null,endDate);
 async function loadBoxes(){Busy(true);ErrorMsg('');try{const {start,end}=range();if(start>end)throw new Error('تاريخ البداية يجب ألا يكون بعد تاريخ النهاية');const [b,i,v,counter]=await Promise.all([(()=>{let q=supabase.from('cash_boxes').select('id,name').eq('branch_id',profile.branch_id).eq('is_active',true);if(!manager)q=q.eq('id',profile.cash_box_id||'00000000-0000-0000-0000-000000000000');return q.order('name')})(),loadAll('invoices','cash_box_id,invoice_type,total,payment_method,issue_date','issue_date',end),loadAll('financial_vouchers','cash_box_id,voucher_type,amount,voucher_date','voucher_date',end),fetchCashboxCounterMovements(supabase,end)]);if(b.error)throw b.error;Boxes((b.data||[]).map(box=>({...box,balance:calculateBalance(box,i,v,end,counter),periodNet:i.filter(x=>x.cash_box_id===box.id&&(x.issue_date||'')>=start&&['purchase','delivery','nutrition'].includes(x.invoice_type)).reduce((n,x)=>n+flow(x)*invoiceAmount(x),0)+v.filter(x=>x.cash_box_id===box.id&&(x.voucher_date||'')>=start).reduce((n,x)=>n+(x.voucher_type==='receipt'?1:-1)*voucherAmount(x),0)+cashboxCounterNet(counter,box.id,start,end)})))}catch(e){ErrorMsg('تعذر تحميل أرصدة الصناديق: '+(e.message||'خطأ غير معروف'))}finally{Busy(false)}}
 async function loadStatement(){if(!selected)return;const {start,end}=range();if(start>end){ErrorMsg('تاريخ البداية يجب ألا يكون بعد تاريخ النهاية');return}From(start);To(end);Busy(true);ErrorMsg('');try{const [allInvoices,allVouchers,counter]=await Promise.all([loadAll('invoices','id,invoice_number,invoice_type,total,payment_method,issue_date,created_at,customer_name,notes,cash_box_id','issue_date',end),loadAll('financial_vouchers','id,voucher_number,voucher_type,amount,voucher_date,created_at,party_name,description,payment_method,cash_box_id,cashier_reconciliation_id','voucher_date',end),fetchCashboxCounterMovements(supabase,end,selected.id)]);Invoices(allInvoices.filter(x=>x.cash_box_id===selected.id));Vouchers(allVouchers.filter(x=>x.cash_box_id===selected.id));CounterMovements(counter.map(cashboxCounterEntry))}catch(e){ErrorMsg('تعذر تحميل جميع حركات الصندوق: '+(e.message||'خطأ غير معروف'))}finally{Busy(false)}}
 function openCashboxVoucher(type){VoucherDate(localDate());VoucherParty('');VoucherAmount('');VoucherDescription('');VoucherMethod('cash');VoucherTargetCashBoxId(profile.cash_box_id||'');VoucherAccountId('');VoucherMessage('');VoucherModal(type)}
 async function saveCashboxVoucher(e){e.preventDefault();if(!voucherModal||!voucherTargetCashBoxId)return;const amount=Number(voucherAmountInput);if(!voucherParty.trim()||!voucherDescription.trim()||!Number.isFinite(amount)||amount<=0){VoucherMessage('أدخل اسم الطرف والبيان ومبلغاً أكبر من صفر');return}VoucherBusy(true);VoucherMessage('');try{const normalizedParty=voucherParty.trim().replace(/\s+/g,' ').toLocaleLowerCase('ar');const matchedAccount=voucherAccounts.find(a=>a.account_name.trim().replace(/\s+/g,' ').toLocaleLowerCase('ar')===normalizedParty)||(voucherModal==='payment'?voucherAccounts.find(a=>a.cash_box_id===voucherTargetCashBoxId):null);if(!matchedAccount&&!(voucherModal==='payment'&&voucherTargetCashBoxId!==profile.cash_box_id))throw new Error('اسم المستفيد غير مرتبط بحساب في دليل الحسابات؛ راجع اسم الحساب في دليل الحسابات');let data,error;if(voucherModal==='payment'&&voucherTargetCashBoxId!==profile.cash_box_id){const result=await supabase.rpc('transfer_between_user_cashboxes',{p_voucher_date:voucherDate,p_target_cash_box_id:voucherTargetCashBoxId,p_amount:amount,p_description:voucherDescription.trim(),p_payment_method:voucherMethod});data=result.data;error=result.error;if(!error){VoucherMessage('تم التحويل بنجاح: سند صرف '+(data?.payment_voucher_number||'')+' وسند قبض '+(data?.receipt_voucher_number||''))}}else{const args=voucherModal==='receipt'?{p_voucher_date:voucherDate,p_party_name:voucherParty.trim(),p_amount:amount,p_description:voucherDescription.trim(),p_payment_method:voucherMethod,p_target_cash_box_id:voucherTargetCashBoxId,p_account_id:matchedAccount?.id||null}:{p_voucher_date:voucherDate,p_payment_method:voucherMethod,p_target_cash_box_id:voucherTargetCashBoxId,p_lines:[{party_name:voucherParty.trim(),amount,description:voucherDescription.trim(),payment_method:voucherMethod,account_id:matchedAccount?.id||null}]};const result=await supabase.rpc(voucherModal==='receipt'?'append_cashbox_receipt_voucher':'append_cashbox_payment_voucher',args);data=result.data;error=result.error;if(!error)VoucherMessage('تم حفظ '+(voucherModal==='receipt'?'سند القبض':'سند الصرف')+' رقم '+(data?.voucher_number||''))}if(error)throw error;VoucherModal(null);await loadBoxes();await loadStatement()}catch(err){VoucherMessage(err.message||'تعذر حفظ السند')}finally{VoucherBusy(false)}}
 useEffect(()=>{if(isVisible)loadBoxes()},[isVisible,profile.branch_id,profile.cash_box_id,periodMode,filterFrom,filterTo,filterMonth]);
 useEffect(()=>{if(!isVisible)return;const onBack=()=>{if(selected){Selected(null);ErrorMsg('')}else window.dispatchEvent(new Event('romansiah:back-root'))};window.addEventListener('romansiah:back-inner',onBack);return()=>window.removeEventListener('romansiah:back-inner',onBack)},[selected,isVisible]);
 useEffect(()=>{if(isVisible&&selected)loadStatement()},[isVisible,selected?.id,periodMode,filterFrom,filterTo,filterMonth]);
 useEffect(()=>{if(!isVisible)return;const refresh=()=>{loadBoxes();if(selected)loadStatement()};const focus=()=>{if(document.visibilityState==='visible')refresh()};window.addEventListener('romansiah:cashbox-changed',refresh);window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);return()=>{window.removeEventListener('romansiah:cashbox-changed',refresh);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus)}},[isVisible,selected?.id,profile.branch_id,profile.cash_box_id,periodMode,filterFrom,filterTo,filterMonth]);
 useEffect(()=>{let live=true;(async()=>{if(!profile?.id)return;const [receipt,payment]=await Promise.all([supabase.rpc('has_item_permission',{p_section_key:'documents',p_item_key:'receipt_vouchers',p_action_key:'create',p_owner_user_id:profile.id}),supabase.rpc('has_item_permission',{p_section_key:'documents',p_item_key:'payment_vouchers',p_action_key:'create',p_owner_user_id:profile.id})]);if(live)VoucherPermissions({receipt:receipt.data===true||manager,payment:payment.data===true||manager})})();return()=>{live=false}},[profile?.id,profile?.role]);
 useEffect(()=>{let live=true;(async()=>{const [{data,error},{data:accounts, error:accountsError}]=await Promise.all([supabase.rpc('list_branch_cashbox_beneficiaries'),supabase.from('chart_of_accounts').select('id,account_code,account_name,cash_box_id,parent_id').eq('branch_id',profile.branch_id).eq('is_active',true).order('account_code')]);if(live&&!error){const unique=new Map();(data||[]).forEach(x=>{if(x.cash_box_id&&!unique.has(x.cash_box_id))unique.set(x.cash_box_id,{id:x.cash_box_id,name:x.display_name||'مستخدم'});});VoucherCashBoxes([...unique.values()])}if(live&&!accountsError)VoucherAccounts((accounts||[]).filter(a=>a.cash_box_id||(!(String(a.account_name||'').trim().startsWith('صندوق'))&&!(accounts||[]).some(child=>child.parent_id===a.id))))})();return()=>{live=false}},[profile.branch_id]);
 const movements=useMemo(()=>{if(!selected)return [];const rows=[...invoices.filter(x=>x.cash_box_id===selected.id&&['purchase','delivery','nutrition'].includes(x.invoice_type)&&x.payment_method!=='bank'&&x.payment_method!=='credit').map(x=>({id:x.id,date:x.issue_date||x.created_at?.slice(0,10),created:x.created_at,label:x.invoice_type==='purchase'?'فاتورة شراء':x.invoice_type==='delivery'?'فاتورة توصيل':'فاتورة تغذية',details:x.customer_name||x.notes||'—',number:x.invoice_number,credit:flow(x)>0?Number(x.total||0):0,debit:flow(x)<0?Number(x.total||0):0})),...vouchers.filter(x=>x.cash_box_id===selected.id).map(x=>({id:x.id,date:x.voucher_date||x.created_at?.slice(0,10),created:x.created_at,label:x.cashier_reconciliation_id?'سند قبض نقدية الكاشير':x.voucher_type==='receipt'?'سند قبض':'سند صرف',details:x.cashier_reconciliation_id?(x.description||x.party_name||'—'):(x.party_name||x.description||'—'),number:x.voucher_number,credit:x.voucher_type==='receipt'?voucherAmount(x):0,debit:x.voucher_type==='payment'?voucherAmount(x):0})),...counterMovements].filter(x=>x.date).sort((a,b)=>(a.date+' '+(a.created||'')).localeCompare(b.date+' '+(b.created||'')));let opening=0;rows.filter(x=>x.date<from).forEach(x=>opening+=x.credit-x.debit);let running=opening;return rows.filter(x=>x.date>=from&&x.date<=to).map(x=>{running+=x.credit-x.debit;return {...x,balance:running}})},[selected,invoices,vouchers,counterMovements,from,to]);
 const openingBalance=useMemo(()=>{if(!selected)return 0;return movements.length?movements[0].balance-movements[0].credit+movements[0].debit:calculateBalance(selected,invoices.filter(x=>(x.issue_date||'')<from),vouchers.filter(x=>(x.voucher_date||'')<from),from,[])+counterMovements.filter(x=>x.date<from).reduce((n,x)=>n+x.credit-x.debit,0)},[movements,selected,invoices,vouchers,counterMovements,from]);
 const closingBalance=movements.length?movements[movements.length-1].balance:openingBalance;
 const filters=<section className="records report-filters cashbox-period-filters"><label>الفترة<select value={periodMode} onChange={e=>PeriodMode(e.target.value)}><option value="day">خلال يوم</option><option value="month">خلال شهر</option><option value="range">خلال الفترة من إلى</option><option value="until">حتى اليوم</option></select></label>{periodMode==='day'&&<label>التاريخ<input type="date" value={filterFrom} onChange={e=>FilterFrom(e.target.value)}/></label>}{periodMode==='month'&&<label>الشهر<input type="month" value={filterMonth} onChange={e=>FilterMonth(e.target.value)}/></label>}{periodMode==='range'&&<><label>من تاريخ<input type="date" value={filterFrom} onChange={e=>FilterFrom(e.target.value)}/></label><label>إلى تاريخ<input type="date" value={filterTo} onChange={e=>FilterTo(e.target.value)}/></label></>}</section>;
 return <><div className="page-title"><div><small>الإدارة المالية</small><h1>{selected?'كشف حساب الصندوق':'أرصدة الصناديق'}</h1><p>{selected?'جميع حركات الصندوق ضمن الفترة المحددة، مع الرصيد المتحرك.':'حدد الفترة لعرض أرصدة الصناديق وحركاتها.'}</p></div><button type="button" className="soft" disabled={busy} onClick={()=>{loadBoxes();if(selected)loadStatement()}}><RefreshCw size={16}/> تحديث الصندوق</button></div>{filters}{error&&<div className="alert">{error}</div>}{!selected?<><div className="cashbox-balance-grid">{boxes.map(box=><button type="button" className="cashbox-balance-card" key={box.id} onClick={()=>Selected(box)}><span className="cashbox-balance-icon"><Wallet/></span><span className="cashbox-balance-name">{box.name}</span><strong>{fmt(box.balance)}</strong><small>الرصيد حتى {range().end} · صافي حركة الفترة: {fmt(box.periodNet)}</small><small>عرض كشف الحساب <ChevronLeft/></small></button>)}</div>{!busy&&!boxes.length&&<div className="empty"><Wallet/><b>لا توجد صناديق نشطة</b><small>تحقق من إعداد الصناديق وربطها بالفرع.</small></div>}</>:<section className="records cashbox-statement"><div className="records-head"><b>{selected.name} · كشف الحساب</b><div className="cashbox-voucher-actions">{selected.id===profile.cash_box_id&&voucherPermissions.receipt&&<button type="button" className="primary" onClick={()=>openCashboxVoucher('receipt')}><Plus/> سند قبض</button>}{selected.id===profile.cash_box_id&&voucherPermissions.payment&&<button type="button" className="soft" onClick={()=>openCashboxVoucher('payment')}><Plus/> سند صرف</button>}<small>{movements.length} حركة خلال الفترة</small></div></div><div className="cashbox-summary"><div><small>الرصيد الافتتاحي</small><b>{fmt(openingBalance)}</b></div><div><small>إجمالي الوارد</small><b>{fmt(movements.reduce((n,x)=>n+x.credit,0))}</b></div><div><small>إجمالي الصادر</small><b>{fmt(movements.reduce((n,x)=>n+x.debit,0))}</b></div><div><small>الرصيد الختامي</small><b>{fmt(closingBalance)}</b></div></div>{busy?<div className="empty">جارٍ تحميل جميع الحركات…</div>:!movements.length?<div className="empty"><ClipboardList/><b>لا توجد حركات خلال الفترة المحددة</b></div>:<div className="structured-table-wrap"><table className="report-table structured-data-table"><thead><tr><th>التاريخ</th><th>رقم المستند</th><th>نوع الحركة</th><th>الطرف / التفاصيل</th><th>وارد</th><th>صادر</th><th>الرصيد</th></tr></thead><tbody>{movements.map((x,i)=><tr key={x.id+'-'+i}><td>{x.date}</td><td>{x.number||'—'}</td><td>{x.label}</td><td>{x.details}</td><td className="cashbox-credit">{x.credit?fmt(x.credit):'—'}</td><td className="cashbox-debit">{x.debit?fmt(x.debit):'—'}</td><td><b>{fmt(x.balance)}</b></td></tr>)}</tbody></table></div>}</section>}{busy&&!selected&&<div className="cashbox-loading">جارٍ تحميل الصناديق…</div>}{voucherModal&&<div className="overlay" onClick={()=>VoucherModal(null)}><form className="modal" onSubmit={saveCashboxVoucher} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>{selected?.name}</small><h2>{voucherModal==='receipt'?'إنشاء سند قبض للصندوق':'إنشاء سند صرف للصندوق'}</h2></div><button type="button" onClick={()=>VoucherModal(null)}><CloseIcon/></button></div><div className="auto-note">سيُربط السند تلقائياً بصندوقك، ويظهر في كشف حسابك.</div><label>تاريخ السند<input aria-label="تاريخ السند" type="date" required value={voucherDate} onChange={e=>VoucherDate(e.target.value)}/></label><label className="beneficiary-field">{voucherModal==='receipt'?'اسم المستلم منه':'اسم المستفيد'}<input required value={voucherParty} onFocus={()=>VoucherPartySuggestionsOpen(true)} onBlur={()=>setTimeout(()=>VoucherPartySuggestionsOpen(false),140)} onChange={e=>{VoucherParty(e.target.value);VoucherPartySuggestionsOpen(true)}} autoComplete="off" placeholder="اكتب اسم الطرف"/>{voucherPartySuggestionsOpen&&voucherParty.trim()&&<div className="beneficiary-suggestions">{[...new Set([...voucherCashBoxes.map(box=>voucherAccounts.find(account=>account.cash_box_id===box.id)?.account_name||'صندوق '+box.name),...voucherAccounts.map(account=>account.account_name)])].filter(name=>name.toLocaleLowerCase('ar').includes(voucherParty.trim().toLocaleLowerCase('ar'))).slice(0,8).map(name=><button type="button" key={name} onMouseDown={e=>{e.preventDefault();VoucherParty(name);VoucherPartySuggestionsOpen(false)}}>{name}</button>)}</div>}</label><label>المبلغ<MoneyInput required type="number" min="0.01" step="0.01" value={voucherAmountInput} onChange={e=>VoucherAmount(e.target.value)} placeholder="0"/></label><label>البيان / الملاحظات<input required value={voucherDescription} onChange={e=>VoucherDescription(e.target.value)} placeholder="سبب القبض أو الصرف"/></label><label>طريقة الدفع<select value={voucherMethod} onChange={e=>VoucherMethod(e.target.value)}><option value="cash">نقداً</option><option value="bank">تحويل بنكي</option></select></label>{voucherMessage&&<div className="alert">{voucherMessage}</div>}<div className="modal-actions"><button type="button" className="soft" onClick={()=>VoucherModal(null)}>إلغاء</button><button className="primary" disabled={voucherBusy}>{voucherBusy?'جارٍ الحفظ…':'حفظ السند'}</button></div></form></div>}</>;
}
function ReportCenter({profile,initialSection='all',locked=false,onBack,canAccess,isVisible=true,manufacturingReady=true}){
 const options=accessibleReports(canAccess);
 const [activeReport,ActiveReport]=useState(initialSection),[editingDepartmentMatch,EditingDepartmentMatch]=useState(null),[departmentReportDay,DepartmentReportDay]=useState(null);
 useEffect(()=>ActiveReport(initialSection),[initialSection,locked]);
 const section=options.some(x=>x.id===activeReport)?activeReport:'all';
 const special=SPECIAL_REPORTS.has(section);
 const switchReport=id=>{EditingDepartmentMatch(null);ActiveReport(id);window.scrollTo?.(0,0)};
 const back=()=>{if(locked)onBack?.();else ActiveReport('all')};
 const needsManufacturing=['sales','manufacturing','warehouse_management'].includes(section);
 return <div className="report-center" dir="rtl">
  {!locked&&<section className="records report-filters"><label className="report-section-select">القسم المطلوب<select aria-label="القسم المطلوب" value={section} onChange={e=>switchReport(e.target.value)}>{options.map(o=><option value={o.id} key={o.id}>{o.label}</option>)}</select></label></section>}
  {locked&&special&&<button className="soft" onClick={back}>العودة إلى القسم</button>}
  {special?(isVisible&&(needsManufacturing&&!manufacturingReady?<p className="auto-note">جارٍ تجهيز بيانات التصنيع والمخزون…</p>:
   section==='department_invoice_matches'?(editingDepartmentMatch?<DepartmentInvoiceMatches profile={profile} initialRecord={editingDepartmentMatch} onBack={date=>{DepartmentReportDay(date);EditingDepartmentMatch(null)}}/>:<DepartmentInvoiceReport profile={profile} initialDay={departmentReportDay} onEdit={EditingDepartmentMatch}/>):
   section==='cashier_reconciliation'?<CashierReconciliation profile={profile} reportOnly/>:
   section==='sales'?<PosSalesReports profile={profile} isVisible={isVisible} reportOnly/>:
   section==='manufacturing'?<StocktakeReports profile={profile} isVisible={isVisible} reportOnly/>:
   section==='warehouse_management'?<WarehouseManagement profile={profile} isVisible={isVisible} reportOnly/>:
   section==='wallets'?<WalletHub profile={profile} reportOnly/>:
   section==='team_messages'?<TeamActivityReport profile={profile}/>:
   section==='catalog'?<CatalogReport profile={profile}/>:null)):
   <Reports key={section} profile={profile} initialSection={section} locked={locked} onBack={onBack} hideSectionSelector isVisible={isVisible}/>}
  {!locked&&section==='all'&&options.some(o=>SPECIAL_REPORTS.has(o.id))&&<section className="records report-section"><h2>تقارير الأقسام الأخرى</h2><div className="dim-departments">{options.filter(o=>SPECIAL_REPORTS.has(o.id)).map(o=><button className="soft" key={o.id} onClick={()=>switchReport(o.id)}>{o.label}</button>)}</div></section>}
 </div>
}
function Reports({profile,initialSection='all',locked=false,onBack,hideSectionSelector=false,isVisible=true}){
 const manager=isManagerRole(profile.role);
 const [managerPrintRow,ManagerPrintRow]=useState(null);
 const [mode,Mode]=useState('day'),[from,From]=useState(localDate()),[to,To]=useState(localDate()),[month,Month]=useState(localDate().slice(0,7)),[section,Section]=useState(initialSection);
 useEffect(()=>Section(initialSection),[initialSection]);
 const reportFrom=mode==='until'?null:mode==='month'?month+'-01':from;
 const reportTo=mode==='until'?localDate():mode==='month'?month+'-'+String(new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()).padStart(2,'0'):mode==='day'?from:to;
 const reportPeriodLabel=mode==='until'?'حتى اليوم':mode==='month'?'شهر '+month:mode==='day'?from:reportFrom+' — '+reportTo;
 const [data,Data]=useState({invoices:[],vouchers:[],requested:[],received:[],violations:[],problems:[]}),[busy,Busy]=useState(false),[error,ErrorMsg]=useState(''),[filter,Filter]=useState({customerName:'',customerPhone:'',itemName:'',employee:'',meal:'',category:'',violator:'',userId:'',cashBoxId:'',amount:'all',rank:'all',voucherType:'all'}),[users,Users]=useState([]),[cashBoxes,CashBoxes]=useState([]),[customersCatalog,CustomersCatalog]=useState([]),[menuCatalog,MenuCatalog]=useState([]),[stockCatalog,StockCatalog]=useState([]),[employeeCatalog,EmployeeCatalog]=useState([]),[invoiceDetail,InvoiceDetail]=useState(null),[invoiceEdit,InvoiceEdit]=useState(null),[violationEdit,ViolationEdit]=useState(null),[problemEdit,ProblemEdit]=useState(null);
 const fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:3});
 const dateText=x=>x?String(x).slice(0,10):'—';
 const statusText=x=>labels[x]||x||'—';
 const categoryName={vegetables:'الخضروات',fruits:'الفواكه',dry_goods:'المواد الجافة'};
 const sectionNames={all:'التقرير الشامل',delivery:'تقارير التوصيل',nutrition:'تقارير التغذية',warehouse:'تقارير المخازن والبضاعة',finance:'تقارير الأستاذ العام',purchases:'تقارير المشتريات',cashboxes:'تقارير الصناديق',violations:'تقارير المخالفات',problems:'تقارير المشكلات والحلول',customers:'تقارير العملاء'};
 async function load(){
  if((mode==='day'&&!from)||(mode==='month'&&!month)||(mode==='range'&&(!from||!to))){ErrorMsg('أكمل تحديد التاريخ أو الفترة');return}
  if(mode==='range'&&from>to){ErrorMsg('تاريخ البداية يجب ألا يكون بعد تاريخ النهاية');return}
  Busy(true);ErrorMsg('');
  try{
   const nextData={invoices:[],vouchers:[],counterMovements:[],journalEntries:[],requested:[],received:[],violations:[],problems:[]};
   const reportScopeKeys=section==='all'?['delivery_reports','nutrition_reports','warehouse_reports','ledger_reports','cashbox_reports','violation_reports']:section==='problems'?[]:[section==='delivery'||section==='customers'?'delivery_reports':section==='nutrition'?'nutrition_reports':section==='warehouse'?'warehouse_reports':['finance','purchases'].includes(section)?'ledger_reports':section==='cashboxes'?'cashbox_reports':'violation_reports'];
   const reportScopes={};
   for(const key of reportScopeKeys){
    const [own,others]=await Promise.all([
     supabase.rpc('has_item_permission',{p_section_key:'reports',p_item_key:key,p_action_key:'view',p_owner_user_id:profile.id}),
     supabase.rpc('has_item_permission',{p_section_key:'reports',p_item_key:key,p_action_key:'view',p_owner_user_id:'00000000-0000-0000-0000-000000000000'})
    ]);
    if(own.error||others.error)throw own.error||others.error;
    reportScopes[key]={own:own.data===true,others:others.data===true};
   }
   const reportCanSee=(key,owner)=>owner===profile.id?reportScopes[key]?.own===true:manager&&reportScopes[key]?.others===true;
   let problemScopes={own:false,others:false};if(section==='problems'){const [own,others]=await Promise.all([supabase.rpc('has_item_permission',{p_section_key:'problems',p_item_key:'notes',p_action_key:'view',p_owner_user_id:profile.id}),supabase.rpc('has_item_permission',{p_section_key:'problems',p_item_key:'notes',p_action_key:'view',p_owner_user_id:'00000000-0000-0000-0000-000000000000'})]);if(own.error||others.error)throw own.error||others.error;problemScopes={own:own.data===true,others:others.data===true}}
   const jobs=[];
   const wantsInvoices=['all','delivery','nutrition','customers','purchases','cashboxes'].includes(section);
   if(wantsInvoices){
    let q=supabase.from('invoices').select('id,invoice_number,invoice_type,status,entered,customer_name,delivery_phone,delivery_address,nutrition_employee,nutrition_meal,total,issue_date,created_at,created_by,cash_box_id,notes,payment_method,invoice_items(id,item_name,quantity,unit,unit_price,line_total,entered)').eq('branch_id',profile.branch_id).lte('issue_date',reportTo).order('issue_date',{ascending:false}).limit(1000);
    if(reportFrom&&section!=='cashboxes')q=q.gte('issue_date',reportFrom);
    if(section==='delivery'||section==='customers')q=q.eq('invoice_type','delivery');
    if(section==='nutrition')q=q.eq('invoice_type','nutrition');
    if(section==='purchases')q=q.eq('invoice_type','purchase');if(!manager)q=q.eq('created_by',profile.id);
    jobs.push(['invoices',q]);
   }
   if(['all','finance','cashboxes'].includes(section)){
    jobs.push(['vouchers',supabase.from('financial_vouchers').select('id,voucher_number,voucher_type,status,party_name,amount,voucher_date,created_at,cash_box_id,created_by,description,payment_method,cashier_reconciliation_id,financial_voucher_lines(id,line_number,party_name,amount,description,payment_method,entered)').eq('branch_id',profile.branch_id).lte('voucher_date',reportTo).order('voucher_date',{ascending:false}).limit(1000)]);
    if(reportFrom&&section!=='cashboxes')jobs[jobs.length-1][1]=jobs[jobs.length-1][1].gte('voucher_date',reportFrom);
   }
   if(section==='cashboxes')jobs.push(['counterMovements',fetchCashboxCounterMovements(supabase,reportTo).then(data=>({data})).catch(error=>({error}))]);
   if(['all','finance'].includes(section)){
    let jq=supabase.from('journal_entries').select('id,entry_number,entry_date,description,total_amount,created_by,created_at,journal_entry_lines(id,entry_side,amount,chart_of_accounts(account_code,account_name))').eq('branch_id',profile.branch_id).lte('entry_date',reportTo).order('entry_date',{ascending:false}).limit(1000);
    if(reportFrom)jq=jq.gte('entry_date',reportFrom);
    jobs.push(['journalEntries',jq]);
   }
   if(['all','warehouse'].includes(section)){
    let rq=supabase.from('stock_daily_statements').select('id,statement_date,category,status,created_by,stock_daily_statement_items(id,item_name,unit,requested_quantity,received_quantity,requested_notes,received_notes)').eq('branch_id',profile.branch_id).lte('statement_date',reportTo).order('statement_date',{ascending:false}).limit(1000);
    let rr=supabase.from('stock_daily_receipts').select('id,receipt_date,category,created_by,stock_daily_receipt_items(id,item_name,unit,quantity,notes,entered)').eq('branch_id',profile.branch_id).lte('receipt_date',reportTo).order('receipt_date',{ascending:false}).limit(1000);
    if(reportFrom){rq=rq.gte('statement_date',reportFrom);rr=rr.gte('receipt_date',reportFrom)}
    jobs.push(['requested',rq]);jobs.push(['received',rr]);
   }
   if(section==='problems'){let pq=supabase.from('problem_solution_notes').select('id,problem,solution,created_at,created_by').eq('branch_id',profile.branch_id).order('created_at',{ascending:false}).limit(1000);const end=new Date(reportTo+'T00:00:00+03:00');end.setDate(end.getDate()+1);pq=pq.lt('created_at',end.toISOString());if(reportFrom)pq=pq.gte('created_at',new Date(reportFrom+'T00:00:00+03:00').toISOString());jobs.push(['problems',pq])}
   if(['all','violations'].includes(section)){
    const endDate=new Date(reportTo+'T00:00:00+03:00');endDate.setDate(endDate.getDate()+1);
    let vq=supabase.from('violations').select('id,subject,violator_name,description,fine_amount,status,attachment_path,created_at,reported_by').eq('branch_id',profile.branch_id).lt('created_at',endDate.toISOString()).order('created_at',{ascending:false}).limit(1000);
    if(reportFrom)vq=vq.gte('created_at',new Date(reportFrom+'T00:00:00+03:00').toISOString());
    jobs.push(['violations',vq]);
   }
   const results=await Promise.all(jobs.map(async ([key,query])=>({key,result:await query})));
   const bad=results.find(x=>x.result.error);if(bad)throw bad.result.error;
   results.forEach(({key,result})=>{nextData[key]=result.data||[]});
   nextData.invoices=nextData.invoices.filter(row=>{
    const scopeKey=section==='cashboxes'?'cashbox_reports':section==='purchases'?'ledger_reports':section==='delivery'||section==='customers'?'delivery_reports':section==='nutrition'?'nutrition_reports':section==='all'?(row.invoice_type==='purchase'?'ledger_reports':row.invoice_type==='nutrition'?'nutrition_reports':'delivery_reports'):'delivery_reports';
    return reportCanSee(scopeKey,row.created_by);
   });
   nextData.vouchers=nextData.vouchers.filter(row=>reportCanSee(section==='cashboxes'?'cashbox_reports':'ledger_reports',row.created_by)||(!manager&&row.cash_box_id===profile.cash_box_id));
   nextData.counterMovements=nextData.counterMovements.filter(row=>!manager?row.cash_box_id===profile.cash_box_id:reportCanSee('cashbox_reports',row.created_by)||row.cash_box_id===profile.cash_box_id);
   nextData.journalEntries=nextData.journalEntries.filter(row=>reportCanSee('ledger_reports',row.created_by));
   nextData.requested=nextData.requested.filter(row=>reportCanSee('warehouse_reports',row.created_by));
   nextData.received=nextData.received.filter(row=>reportCanSee('warehouse_reports',row.created_by));
   nextData.violations=nextData.violations.filter(row=>reportCanSee('violation_reports',row.reported_by));nextData.problems=nextData.problems.filter(row=>row.created_by===profile.id?problemScopes.own:problemScopes.others);
   Data(nextData);
  }catch(e){ErrorMsg('تعذر تحميل التقارير: '+e.message)}
  finally{Busy(false)}
 }
 useEffect(()=>{if(isVisible)load()},[section,isVisible]);
 useEffect(()=>{Promise.all([supabase.from('profiles').select('id,full_name').eq('branch_id',profile.branch_id).order('full_name'),supabase.from('cash_boxes').select('id,name').eq('branch_id',profile.branch_id).order('name'),supabase.from('customers').select('id,customer_name,phone').eq('branch_id',profile.branch_id).order('customer_name'),supabase.from('menu_items').select('id,name').eq('branch_id',profile.branch_id).eq('is_active',true).order('name'),supabase.from('inventory_items').select('id,name,category').eq('branch_id',profile.branch_id).eq('is_active',true).order('name'),supabase.from('invoices').select('nutrition_employee').eq('branch_id',profile.branch_id).eq('invoice_type','nutrition').not('nutrition_employee','is',null)]).then(([u,b,c,m,st,e])=>{Users(u.data||[]);CashBoxes(b.data||[]);CustomersCatalog(c.data||[]);MenuCatalog(m.data||[]);StockCatalog(st.data||[]);EmployeeCatalog([...new Set((e.data||[]).map(x=>String(x.nutrition_employee||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ar')))})},[profile.branch_id]);
 const invoices=data.invoices.filter(x=>!filter.userId||x.created_by===filter.userId), vouchers=data.vouchers.filter(x=>!filter.userId||x.created_by===filter.userId);
 const journalEntries=(data.journalEntries||[]).filter(x=>!filter.userId||x.created_by===filter.userId);
 const deliveryBase=invoices.filter(x=>x.invoice_type==='delivery'),nutritionBase=invoices.filter(x=>x.invoice_type==='nutrition');
 const paymentsBase=vouchers.filter(x=>x.voucher_type==='payment'),receiptsBase=vouchers.filter(x=>x.voucher_type==='receipt');
 const requested=data.requested.flatMap(x=>(x.stock_daily_statement_items||[]).map(y=>({...y,category:x.category,date:x.statement_date,status:x.status,created_by:x.created_by})));
 const received=data.received.flatMap(x=>(x.stock_daily_receipt_items||[]).map(y=>({...y,category:x.category,date:x.receipt_date,created_by:x.created_by})));
 const sum=(arr,key)=>arr.reduce((a,x)=>a+Number(x[key]||0),0);
 const rankCount=(arr,key)=>{const counts=Object.create(null);arr.forEach(x=>{const k=String(x[key]||'').trim();if(k)counts[k]=(counts[k]||0)+1});return Object.entries(counts).sort((a,b)=>b[1]-a[1])};
 const rankedCustomer=rankCount(deliveryBase,'delivery_phone'),rankedEmployee=rankCount(nutritionBase,'nutrition_employee');
 const itemCounts=arr=>{const counts=Object.create(null);arr.forEach(inv=>(inv.invoice_items||[]).forEach(line=>{const k=String(line.item_name||'');counts[k]=(counts[k]||0)+Number(line.quantity||0)}));return Object.entries(counts).sort((a,b)=>b[1]-a[1])};
 const deliveryItemsRank=itemCounts(deliveryBase),warehouseRequestedRank=(()=>{const counts=Object.create(null);requested.forEach(x=>{const k=String(x.item_name||'');counts[k]=(counts[k]||0)+Number(x.requested_quantity||0)});return Object.entries(counts).sort((a,b)=>b[1]-a[1])})();
 const warehouseReceivedRank=(()=>{const counts=Object.create(null);received.forEach(x=>{const k=String(x.item_name||'');counts[k]=(counts[k]||0)+Number(x.quantity||0)});return Object.entries(counts).sort((a,b)=>b[1]-a[1])})();
 const filterInvoices=arr=>arr.filter(x=>{const name=String(x.customer_name||x.nutrition_employee||'').toLowerCase(),phone=String(x.delivery_phone||''),items=(x.invoice_items||[]).map(y=>y.item_name.toLowerCase()).join(' ');if(filter.customerName&&!name.includes(filter.customerName.toLowerCase()))return false;if(filter.customerPhone&&!phone.includes(filter.customerPhone))return false;if(filter.employee&&!String(x.nutrition_employee||'').toLowerCase().includes(filter.employee.toLowerCase()))return false;if(filter.meal&&x.nutrition_meal!==filter.meal)return false;if(filter.itemName&&!items.includes(filter.itemName.toLowerCase()))return false;if(filter.userId&&x.created_by!==filter.userId)return false;if(filter.cashBoxId&&x.cash_box_id!==filter.cashBoxId)return false;if(filter.amount==='lt1000'&&Number(x.total)>=1000)return false;if(filter.amount==='gt1000'&&Number(x.total)<=1000)return false;return true});
 const delivery=filterInvoices(deliveryBase).filter(x=>filter.rank==='topCustomer'?x.delivery_phone===rankedCustomer[0]?.[0]:filter.rank==='lowCustomer'?x.delivery_phone===rankedCustomer.at(-1)?.[0]:filter.rank==='topItem'?x.invoice_items?.some(y=>y.item_name===deliveryItemsRank[0]?.[0]):true);
 const nutrition=filterInvoices(nutritionBase).filter(x=>filter.rank==='topEmployee'?x.nutrition_employee===rankedEmployee[0]?.[0]:filter.rank==='lowEmployee'?x.nutrition_employee===rankedEmployee.at(-1)?.[0]:true);
 const purchaseInvoices=invoices.filter(x=>x.invoice_type==='purchase'&&(!filter.userId||x.created_by===filter.userId)&&(!filter.cashBoxId||x.cash_box_id===filter.cashBoxId));
 const payments=paymentsBase.filter(x=>(!filter.userId||x.created_by===filter.userId)&&(!filter.cashBoxId||x.cash_box_id===filter.cashBoxId)&&(filter.voucherType==='all'||filter.voucherType==='payment'));
 const receipts=receiptsBase.filter(x=>(!filter.userId||x.created_by===filter.userId)&&(!filter.cashBoxId||x.cash_box_id===filter.cashBoxId)&&(filter.voucherType==='all'||filter.voucherType==='receipt'));
 const filteredRequested=requested.filter(x=>(!filter.category||x.category===filter.category)&&(!filter.itemName||x.item_name.toLowerCase().includes(filter.itemName.toLowerCase()))&&(!filter.userId||x.created_by===filter.userId)&&(filter.rank==='mostRequested'?x.item_name===warehouseRequestedRank[0]?.[0]:filter.rank==='leastRequested'?x.item_name===warehouseRequestedRank.at(-1)?.[0]:true));
 const filteredReceived=received.filter(x=>(!filter.category||x.category===filter.category)&&(!filter.itemName||x.item_name.toLowerCase().includes(filter.itemName.toLowerCase()))&&(!filter.userId||x.created_by===filter.userId)&&(filter.rank==='mostReceived'?x.item_name===warehouseReceivedRank[0]?.[0]:filter.rank==='leastReceived'?x.item_name===warehouseReceivedRank.at(-1)?.[0]:true));
 const violations=data.violations.filter(x=>(!filter.violator||String(x.violator_name||x.subject||'').toLowerCase().includes(filter.violator.toLowerCase()))&&(!filter.userId||x.reported_by===filter.userId));
 const groupUserRows=(list,render,cols,amountKey=null,ownerKey='created_by')=>{
  if(!manager||filter.userId)return list.flatMap(x=>render(x));
  const groups=new Map();for(const record of list){const id=record[ownerKey]||'';if(!groups.has(id))groups.set(id,[]);groups.get(id).push(record)}
  return [...groups].flatMap(([id,rows])=>[<tr key={'user-'+id}><td colSpan={cols} className="user-report-heading">{users.find(u=>u.id===id)?.full_name||'مستخدم غير محدد'}{amountKey?' · الإجمالي: '+fmt(rows.reduce((n,x)=>n+Number(x[amountKey]||0),0)):''}</td></tr>,...rows.flatMap(x=>render(x))]);
 };
 async function markInvoiceEntered(row){if(enteredLocked(profile.role,row))return ErrorMsg(enteredLockMessage);const r=await supabase.rpc('set_operation_invoice_entered',{p_invoice_id:row.id,p_entered:!row.entered});if(r.error)ErrorMsg(r.error.message);else await load()}
 const invoiceRows=list=>groupUserRows(list,x=><tr key={x.id}><td>{dateText(x.issue_date)}</td><td>{x.invoice_number||'—'}</td><td>{x.customer_name||x.nutrition_employee||'—'}</td><td>{x.nutrition_meal||'—'}</td><td>{statusText(x.status)}</td><td>{fmt(x.total)}</td><td><button className="link" onClick={()=>InvoiceDetail(x)}>عرض البيانات</button>{isManagerDraftPrintable(profile,x)&&<button className="soft" disabled={busy} onClick={()=>ManagerPrintRow(x)}>طباعة المسودة</button>}{manager&&x.status==='printed'&&<button className="soft" disabled={enteredLocked(profile.role,x)} onClick={()=>markInvoiceEntered(x)}>{x.entered?'إلغاء تم الإدخال':'تم الإدخال'}</button>}</td></tr>,7,'total');
 const purchaseInvoiceRows=list=>groupUserRows(list,x=><tr key={x.id}><td>{dateText(x.issue_date)}</td><td>{x.invoice_number||'—'}</td><td>{cashBoxes.find(box=>box.id===x.cash_box_id)?.name||'—'}</td><td>{x.customer_name||'—'}</td><td>{statusText(x.status)}</td><td>{fmt(x.total)}</td><td><button className="link" onClick={()=>InvoiceDetail(x)}>عرض البيانات</button></td></tr>,7,'total');
 const invoiceItemRows=list=>groupUserRows(list,inv=>(inv.invoice_items||[]).map((line,i)=><tr key={line.id||inv.id+'-'+i}><td>{dateText(inv.issue_date)}</td><td>{inv.invoice_number||'—'}</td><td>{line.item_name}</td><td>{fmt(line.quantity)}</td><td>{line.unit||'—'}</td><td>{fmt(line.unit_price)}</td><td>{fmt(line.line_total)}</td></tr>),7);
 const table=(headers,rows,empty='لا توجد بيانات في الفترة المحددة')=><div className="report-table-wrap"><table className="report-table"><thead><tr>{headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{rows.length?rows:<tr><td colSpan={headers.length} className="report-empty">{empty}</td></tr>}</tbody></table></div>;
 const card=(name,value,sub)=><div className="report-card" key={name}><small>{name}</small><b>{value}</b><small>{sub}</small></div>;
 const deliveryTotal=sum(delivery,'total'),nutritionTotal=sum(nutrition,'total'),paymentTotal=sum(payments,'amount'),receiptTotal=sum(receipts,'amount');
 const customerMap=Object.create(null);
 delivery.forEach(x=>{const key=String(x.delivery_phone||x.customer_name||'غير محدد');const old=customerMap[key]||{name:x.customer_name||'عميل بدون اسم',phone:x.delivery_phone||'—',count:0,total:0};old.count++;old.total+=Number(x.total||0);customerMap[key]=old});
 const customers=Object.values(customerMap).sort((a,b)=>b.count-a.count);
 const financeVouchers=[...payments,...receipts];
 const cashboxRows=cashBoxes.filter(box=>manager||box.id===profile.cash_box_id).map(box=>{const inv=data.invoices.filter(x=>x.cash_box_id===box.id&&(!filter.userId||x.created_by===filter.userId));const v=[...data.vouchers.filter(x=>x.status!=='cancelled'),...(data.counterMovements||[])].filter(x=>x.cash_box_id===box.id&&(!filter.userId||x.created_by===filter.userId));const receivedValue=v.filter(x=>x.voucher_type==='receipt').reduce((a,x)=>a+Number(x.amount||0),0);const paidValue=v.filter(x=>x.voucher_type==='payment').reduce((a,x)=>a+Number(x.amount||0),0);const purchaseValue=inv.filter(x=>x.invoice_type==='purchase'&&x.payment_method!=='bank'&&x.payment_method!=='credit').reduce((a,x)=>a+Number(x.total||0),0);const deliveryValue=inv.filter(x=>x.invoice_type==='delivery'&&x.payment_method!=='bank'&&x.payment_method!=='credit').reduce((a,x)=>a+Number(x.total||0),0);const nutritionValue=inv.filter(x=>x.invoice_type==='nutrition'&&x.payment_method!=='bank'&&x.payment_method!=='credit').reduce((a,x)=>a+Number(x.total||0),0);return {id:box.id,name:box.name,receivedValue,paidValue,purchaseValue,deliveryValue,nutritionValue,count:inv.length+v.length,net:receivedValue+deliveryValue+nutritionValue-paidValue-purchaseValue}});
 async function editReportVoucherLine(v,line){if(enteredLocked(profile.role,line))return ErrorMsg(enteredLockMessage);if(v.cashier_reconciliation_id){ErrorMsg('عدّل سند النقدية من مطابقة صندوق الكاشير');return}const allowed=manager||((await supabase.rpc('has_item_permission',{p_section_key:'documents',p_item_key:v.voucher_type==='payment'?'payment_vouchers':'receipt_vouchers',p_action_key:'edit',p_owner_user_id:v.created_by})).data===true);if(!allowed){ErrorMsg('لا تملك صلاحية تعديل هذا السند');return}const partyName=window.prompt('اسم المستفيد / المورد',line.party_name||'');if(partyName===null)return;const amountText=window.prompt('المبلغ',String(line.amount||0));if(amountText===null)return;const amountValue=Number(amountText);if(!Number.isFinite(amountValue)||amountValue<0){ErrorMsg('أدخل مبلغاً صحيحاً');return}const description=window.prompt('البيان',line.description||'');if(description===null)return;Busy(true);const {error}=await supabase.rpc('edit_daily_voucher_line',{p_line_id:line.id,p_party_name:partyName,p_amount:amountValue,p_description:description,p_payment_method:line.payment_method||'cash'});if(error)ErrorMsg('تعذر تعديل بند السند: '+error.message);else await load();Busy(false)}
 async function deleteReportVoucherLine(v,line){if(enteredLocked(profile.role,line))return ErrorMsg(enteredLockMessage);if(v.cashier_reconciliation_id){ErrorMsg('ألغِ سند النقدية من مطابقة صندوق الكاشير');return}if(!window.confirm('حذف هذا البند من السند؟'))return;const allowed=manager||((await supabase.rpc('has_item_permission',{p_section_key:'documents',p_item_key:v.voucher_type==='payment'?'payment_vouchers':'receipt_vouchers',p_action_key:'delete',p_owner_user_id:v.created_by})).data===true);if(!allowed){ErrorMsg('لا تملك صلاحية حذف هذا السند');return}Busy(true);const {error}=await supabase.rpc('delete_daily_voucher_line',{p_line_id:line.id});if(error)ErrorMsg('تعذر حذف بند السند: '+error.message);else await load();Busy(false)}
 const voucherRows=groupUserRows(financeVouchers,v=>(v.financial_voucher_lines||[]).map(line=><tr key={line.id}><td>{dateText(v.voucher_date)}</td><td>{v.voucher_number}</td><td>{v.voucher_type==='payment'?'صرف':'قبض'}</td><td>{cashBoxes.find(box=>box.id===v.cash_box_id)?.name||'—'}</td><td>{line.party_name}</td><td>{line.description}</td><td>{line.payment_method==='bank'?'تحويل بنكي':'نقداً'}</td><td>{fmt(line.amount)}</td><td><button type="button" className="soft" disabled={enteredLocked(profile.role,line)} onClick={()=>editReportVoucherLine(v,line)}><Pencil/> تعديل</button><button type="button" className="soft danger-soft" disabled={enteredLocked(profile.role,line)} onClick={()=>deleteReportVoucherLine(v,line)}><Trash2/> حذف</button></td></tr>),9,'amount');
 async function editReportStockLine(row,kind){if(kind==='received'&&enteredLocked(profile.role,row))return ErrorMsg(enteredLockMessage);const owner=row.created_by;const {data:allowed,error:permissionError}=await supabase.rpc('has_item_permission',{p_section_key:'warehouse',p_item_key:kind==='requested'?'requests':'receipts',p_action_key:'edit',p_owner_user_id:owner});if(permissionError||(!manager&&allowed!==true)){ErrorMsg('ليس لديك صلاحية تعديل بند البضاعة');return}const tableName=kind==='requested'?'stock_daily_statement_items':'stock_daily_receipt_items';const amountField=kind==='requested'?'requested_quantity':'quantity';const quantity=window.prompt('الكمية',String(row[amountField]??0));if(quantity===null)return;const value=Number(quantity);if(!Number.isFinite(value)||value<0){ErrorMsg('أدخل كمية صحيحة');return}const itemName=window.prompt('اسم الصنف',row.item_name||'');if(itemName===null)return;const unit=window.prompt('الوحدة',row.unit||'');if(unit===null)return;Busy(true);const {error}=kind==='received'?await supabase.rpc('edit_daily_stock_receipt_item',{p_item_id:row.id,p_item_name:itemName,p_unit:unit,p_quantity:value,p_notes:row.notes||null}):await supabase.from(tableName).update({item_name:itemName,unit,[amountField]:value}).eq('id',row.id);if(error)ErrorMsg('تعذر تعديل بند البضاعة: '+error.message);else await load();Busy(false)}
 async function deleteReportStockLine(row,kind){if(kind==='received'&&enteredLocked(profile.role,row))return ErrorMsg(enteredLockMessage);const {data:allowed,error:permissionError}=await supabase.rpc('has_item_permission',{p_section_key:'warehouse',p_item_key:kind==='requested'?'requests':'receipts',p_action_key:'delete',p_owner_user_id:row.created_by});if(permissionError||(!manager&&allowed!==true)){ErrorMsg('ليس لديك صلاحية حذف بند البضاعة');return}if(!window.confirm('تأكيد حذف هذا البند من سجل البضاعة؟'))return;const tableName=kind==='requested'?'stock_daily_statement_items':'stock_daily_receipt_items';Busy(true);const {error}=kind==='received'?await supabase.rpc('delete_daily_stock_receipt_item',{p_item_id:row.id}):await supabase.from(tableName).delete().eq('id',row.id);if(error)ErrorMsg('تعذر حذف بند البضاعة: '+error.message);else await load();Busy(false)}
 async function saveInvoiceEdit(){if(!invoiceEdit)return;if(documentEnteredLocked(profile.role,invoiceEdit))return ErrorMsg(enteredLockMessage);Busy(true);ErrorMsg('');const items=(invoiceEdit.invoice_items||[]).map(x=>({item_name:x.item_name,quantity:Number(x.quantity),unit:x.unit||'حبة',unit_price:Number(x.unit_price||0),notes:x.notes||''}));const {error}=await supabase.rpc('admin_update_invoice',{p_invoice_id:invoiceEdit.id,p_customer_name:invoiceEdit.customer_name||'',p_phone:invoiceEdit.delivery_phone||'',p_address:invoiceEdit.delivery_address||'',p_employee:invoiceEdit.nutrition_employee||'',p_meal:invoiceEdit.nutrition_meal||'',p_notes:invoiceEdit.notes||'',p_items:items});if(error)ErrorMsg(error.message);else{InvoiceEdit(null);InvoiceDetail(null);await load()}Busy(false)}
 async function deleteInvoice(row){if(documentEnteredLocked(profile.role,row))return ErrorMsg(enteredLockMessage);if(!window.confirm('تأكيد حذف الفاتورة؟ سيتم حذف تفاصيل أصنافها أيضاً.'))return;Busy(true);const {error}=await supabase.rpc('admin_delete_invoice',{p_invoice_id:row.id});if(error)ErrorMsg(error.message);else{InvoiceDetail(null);await load()}Busy(false)}
 async function saveViolationEdit(){if(!violationEdit)return;const {data:allowed,error:permissionError}=await supabase.rpc('has_item_permission',{p_section_key:'violations',p_item_key:'records',p_action_key:'edit',p_owner_user_id:violationEdit.reported_by});if(permissionError||(!manager&&allowed!==true)){ErrorMsg('ليس لديك صلاحية تعديل هذه المخالفة');return}Busy(true);ErrorMsg('');const {error}=await supabase.from('violations').update({subject:violationEdit.subject,violator_name:violationEdit.violator_name||violationEdit.subject,description:violationEdit.description,fine_amount:Number(violationEdit.fine_amount||0),status:violationEdit.status||'open',violation_type:violationEdit.violation_type,severity:violationEdit.severity,location:violationEdit.location||null}).eq('id',violationEdit.id).eq('branch_id',profile.branch_id);if(error)ErrorMsg('تعذر تعديل المخالفة: '+error.message);else{ViolationEdit(null);await load()}Busy(false)}
 async function deleteReportViolation(row){const {data:allowed,error:permissionError}=await supabase.rpc('has_item_permission',{p_section_key:'violations',p_item_key:'records',p_action_key:'delete',p_owner_user_id:row.reported_by});if(permissionError||(!manager&&allowed!==true)){ErrorMsg('ليس لديك صلاحية حذف هذه المخالفة');return}if(!window.confirm('تأكيد حذف المخالفة؟'))return;Busy(true);const {error}=await supabase.from('violations').delete().eq('id',row.id).eq('branch_id',profile.branch_id);if(error)ErrorMsg('تعذر حذف المخالفة: '+error.message);else await load();Busy(false)}
 const violationActions=row=><><button type="button" className="soft" onClick={()=>ViolationEdit({...row,subject:row.subject||row.violator_name||'',violator_name:row.violator_name||'',fine_amount:String(row.fine_amount||0),description:row.description||'',location:row.location||'',violation_type:row.violation_type||'سلوكية',severity:row.severity||'متوسطة',status:row.status||'open'})}><Pencil/> تعديل</button><button type="button" className="soft danger-soft" disabled={busy} onClick={()=>deleteReportViolation(row)}><Trash2/> حذف</button></>;
 async function saveProblemEdit(){if(!problemEdit)return;const {data:allowed,error:permissionError}=await supabase.rpc('has_item_permission',{p_section_key:'problems',p_item_key:'notes',p_action_key:'edit',p_owner_user_id:problemEdit.created_by});if(permissionError||(!manager&&allowed!==true)){ErrorMsg('ليس لديك صلاحية تعديل هذه الملاحظة');return}Busy(true);const {error}=await supabase.from('problem_solution_notes').update({problem:problemEdit.problem,solution:problemEdit.solution}).eq('id',problemEdit.id).eq('branch_id',profile.branch_id);if(error)ErrorMsg('تعذر تعديل الملاحظة: '+error.message);else{ProblemEdit(null);await load()}Busy(false)}
 async function deleteReportProblem(row){const {data:allowed,error:permissionError}=await supabase.rpc('has_item_permission',{p_section_key:'problems',p_item_key:'notes',p_action_key:'delete',p_owner_user_id:row.created_by});if(permissionError||(!manager&&allowed!==true)){ErrorMsg('ليس لديك صلاحية حذف هذه الملاحظة');return}if(!window.confirm('تأكيد حذف الملاحظة؟'))return;Busy(true);const {error}=await supabase.from('problem_solution_notes').delete().eq('id',row.id).eq('branch_id',profile.branch_id);if(error)ErrorMsg('تعذر حذف الملاحظة: '+error.message);else await load();Busy(false)}
 async function print(){try{await shareElementAsPdf(document.querySelector('.reports-content'),{filename:'تقرير-'+sectionNames[section]+'-'+(reportFrom||'من-البداية')+'-'+reportTo,title:'تقرير '+sectionNames[section]+' · '+reportPeriodLabel})}catch(e){ErrorMsg(e.message||'تعذر إنشاء أو مشاركة PDF')}}
 function exportCsv(){
  const rows=[...document.querySelectorAll('.reports-content table')].flatMap(t=>[...t.rows].map(r=>[...r.cells].map(c=>'"'+c.innerText.replace(/"/g,'""')+'"').join(',')));
  if(!rows.length){ErrorMsg('لا توجد بيانات للتصدير');return}
  const blob=new Blob(['\\uFEFF'+rows.join('\\n')],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='تقارير-'+section+'-'+(reportFrom||'all')+'-'+reportTo+'.csv';a.click();URL.revokeObjectURL(url);
 }
 const cashboxRowsFiltered=cashboxRows.filter(x=>!filter.cashBoxId||x.id===filter.cashBoxId);
 const userDisplay=id=>users.find(x=>x.id===id)?.full_name||'—';
 const cashboxLedgerEntries=[
  ...data.vouchers.filter(v=>v.status!=='cancelled'&&(!filter.cashBoxId||v.cash_box_id===filter.cashBoxId)&&(!filter.userId||v.created_by===filter.userId)).flatMap(v=>(v.financial_voucher_lines||[]).map(line=>({id:line.id,date:v.voucher_date,createdAt:v.created_at,number:v.voucher_number,type:v.voucher_type==='payment'?'سند صرف':'سند قبض',party:line.party_name,description:line.description,debit:v.voucher_type==='payment'?Number(line.amount||0):0,credit:v.voucher_type==='receipt'?Number(line.amount||0):0,user:v.created_by}))),
  ...(data.counterMovements||[]).filter(v=>(!filter.cashBoxId||v.cash_box_id===filter.cashBoxId)&&(!filter.userId||v.created_by===filter.userId)).map(cashboxCounterEntry),
  ...data.invoices.filter(v=>v.cash_box_id&&v.payment_method!=='bank'&&v.payment_method!=='credit'&&(!filter.cashBoxId||v.cash_box_id===filter.cashBoxId)&&(!filter.userId||v.created_by===filter.userId)).map(v=>({id:v.id,date:v.issue_date,createdAt:v.created_at,number:v.invoice_number,type:v.invoice_type==='purchase'?'فاتورة شراء':v.invoice_type==='delivery'?'فاتورة توصيل':'فاتورة تغذية',party:v.customer_name||v.nutrition_employee||'—',description:v.notes||'—',debit:v.invoice_type==='purchase'?Number(v.total||0):0,credit:v.invoice_type==='purchase'?0:Number(v.total||0),user:v.created_by}))
 ].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
 const cashboxOpeningBalance=reportFrom?cashboxLedgerEntries.filter(x=>String(x.date)<reportFrom).reduce((n,x)=>n+x.credit-x.debit,0):0;
 let cashboxRunningBalance=cashboxOpeningBalance;
 const cashboxDetailedRows=cashboxLedgerEntries.filter(x=>(!reportFrom||String(x.date)>=reportFrom)&&String(x.date)<=reportTo).map(x=>{cashboxRunningBalance+=x.credit-x.debit;return {...x,balance:cashboxRunningBalance}});
 const cashboxDebitTotal=cashboxDetailedRows.reduce((n,x)=>n+x.debit,0);
 const cashboxCreditTotal=cashboxDetailedRows.reduce((n,x)=>n+x.credit,0);
 const cashboxFinalBalance=cashboxOpeningBalance+cashboxCreditTotal-cashboxDebitTotal;
 const cashboxLedgerTableRows=[
  <tr key="opening"><td colSpan="5"><b>الرصيد السابق قبل بداية الفترة</b></td><td>—</td><td>—</td><td><b>{fmt(cashboxOpeningBalance)}</b></td><td>—</td></tr>,
  ...cashboxDetailedRows.map(x=><tr key={x.id}><td>{dateText(x.date)}</td><td>{x.number||'—'}</td><td>{x.type}</td><td>{x.party}</td><td>{x.description}</td><td>{fmt(x.debit)}</td><td>{fmt(x.credit)}</td><td>{fmt(x.balance)}</td><td>{userDisplay(x.user)}</td></tr>),
  <tr key="totals"><td colSpan="5"><b>الإجماليات</b></td><td><b>{fmt(cashboxDebitTotal)}</b></td><td><b>{fmt(cashboxCreditTotal)}</b></td><td><b>{fmt(cashboxFinalBalance)}</b></td><td>—</td></tr>
 ];

 const allCards=[card('سندات القيد',journalEntries.length,'إجمالي القيم: '+fmt(sum(journalEntries,'total_amount'))),card('فواتير التوصيل',delivery.length,'الإجمالي: '+fmt(deliveryTotal)),card('فواتير التغذية',nutrition.length,'الإجمالي: '+fmt(nutritionTotal)),card('فواتير الشراء',purchaseInvoices.length,'الإجمالي: '+fmt(sum(purchaseInvoices,'total'))),card('سندات الصرف',payments.length,'الإجمالي: '+fmt(paymentTotal)),card('سندات القبض',receipts.length,'الإجمالي: '+fmt(receiptTotal)),card('أصناف مطلوبة',requested.length,'أصناف بوحدات مختلفة'),card('أصناف واصلة',received.length,'أصناف بوحدات مختلفة'),card('المخالفات',data.violations.length,'خلال الفترة المحددة'),card('صافي الحركة المالية',fmt(receiptTotal-paymentTotal),'القبض ناقص الصرف')];
 return <div className="reports-content">
  <div className="reports-hero"><div><small>مركز التحليل والمتابعة</small><h1>{locked||section!=='all'?sectionNames[section]:'التقارير التفصيلية'}</h1><p>{locked?'تحديد الفترة وعرض تفاصيل القسم والطباعة.':'تقارير جميع الأقسام مع تحديد الفترة وعرض التفاصيل والطباعة.'}</p>{locked&&<button type="button" className="soft" onClick={onBack}>العودة إلى القسم</button>}</div><div className="reports-hero-actions"><button className="soft" onClick={()=>{const w=window.open('','_blank');if(!w)return;const node=document.querySelector('.reports-content');w.document.write('<html dir="rtl"><head><meta charset="utf-8"><title>تقرير الرومانسية</title><style>body{font-family:Tahoma,Arial,sans-serif;padding:24px;color:#222}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ddd;padding:8px;text-align:right}button{display:none}</style></head><body>'+node.innerHTML+'</body></html>');w.document.close();w.focus()}}><FileText/> عرض خارجي</button><button className="primary" onClick={()=>shareElementAsPdf(document.querySelector('.reports-content'),{filename:'تقرير-الرومانسية-'+reportTo,title:'تقرير الرومانسية · '+reportTo})}><Printer/> حفظ / مشاركة PDF</button></div><span className="reports-hero-icon"><ChartNoAxesCombined/></span></div>
  <section className="records report-filters">
   <label>عرض التقارير خلال<select value={mode} onChange={e=>Mode(e.target.value)}><option value="day">يوم</option><option value="month">شهر</option><option value="range">الفترة من - إلى</option><option value="until">حتى اليوم</option></select></label>
   {mode==='day'&&<label>التاريخ<input type="date" value={from} onChange={e=>From(e.target.value)}/></label>}
   {mode==='month'&&<label>الشهر<input type="month" value={month} onChange={e=>Month(e.target.value)}/></label>}
   {mode==='range'&&<><label>من<input type="date" value={from} max={to||undefined} onChange={e=>From(e.target.value)}/></label><label>إلى<input type="date" value={to} min={from||undefined} onChange={e=>To(e.target.value)}/></label></>}
   {!locked&&!hideSectionSelector&&<label className="report-section-select">القسم المطلوب<select value={section} onChange={e=>{Section(e.target.value);Filter({customerName:'',customerPhone:'',itemName:'',employee:'',meal:'',category:'',violator:'',userId:'',cashBoxId:'',amount:'all',rank:'all',voucherType:'all'})}}><option value="all">كل الأقسام - تقرير شامل</option><option value="delivery">التوصيل</option><option value="nutrition">التغذية</option><option value="warehouse">المخازن والبضاعة</option><option value="finance">الأستاذ العام - القبض والصرف والقيود</option><option value="purchases">المشتريات</option><option value="cashboxes">الصناديق</option><option value="violations">المخالفات</option><option value="customers">العملاء</option></select></label>}
   <button className="primary" disabled={busy} onClick={load}><RefreshCw/> {busy?'جارٍ إعداد التقارير…':'عرض التقارير'}</button>
  </section>
  {error&&<div className="alert">{error}</div>}
  {<section className="records report-filters report-advanced-filters"><b>فلاتر التقرير</b>
   {section==='delivery'&&<><label>اسم العميل<input list="report-customer-names" value={filter.customerName} onChange={e=>Filter({...filter,customerName:e.target.value})}/><datalist id="report-customer-names">{customersCatalog.map(c=><option key={c.id} value={c.customer_name}/>)}</datalist></label><label>رقم العميل<input list="report-customer-phones" value={filter.customerPhone} onChange={e=>Filter({...filter,customerPhone:e.target.value})}/><datalist id="report-customer-phones">{customersCatalog.filter(c=>c.phone).map(c=><option key={c.id} value={c.phone} label={c.customer_name+' — '+c.phone}/>)}</datalist></label><label>الصنف<input list="report-menu-items" value={filter.itemName} onChange={e=>Filter({...filter,itemName:e.target.value})}/><datalist id="report-menu-items">{menuCatalog.map(x=><option key={x.id} value={x.name}/>)}</datalist></label><label>مبلغ الفاتورة<select value={filter.amount} onChange={e=>Filter({...filter,amount:e.target.value})}><option value="all">كل المبالغ</option><option value="lt1000">أقل من 1000</option><option value="gt1000">أكثر من 1000</option></select></label><label>الأكثر / الأقل طلباً<select value={filter.rank} onChange={e=>Filter({...filter,rank:e.target.value})}><option value="all">الكل</option><option value="topCustomer">العميل الأكثر طلباً</option><option value="lowCustomer">العميل الأقل طلباً</option><option value="topItem">الصنف الأكثر طلباً</option></select></label></>}
   {section==='nutrition'&&<><label>اسم العامل<input list="report-nutrition-employees" value={filter.employee} onChange={e=>Filter({...filter,employee:e.target.value})}/><datalist id="report-nutrition-employees">{employeeCatalog.map(x=><option key={x} value={x}/>)}</datalist></label><label>نوع الوجبة<select value={filter.meal} onChange={e=>Filter({...filter,meal:e.target.value})}><option value="">كل الوجبات</option><option value="breakfast">فطور</option><option value="lunch">غداء</option><option value="dinner">عشاء</option></select></label><label>الأكثر / الأقل طلباً<select value={filter.rank} onChange={e=>Filter({...filter,rank:e.target.value})}><option value="all">الكل</option><option value="topEmployee">الأكثر طلباً</option><option value="lowEmployee">الأقل طلباً</option></select></label></>}
   {section==='warehouse'&&<><label>القسم<select value={filter.category} onChange={e=>Filter({...filter,category:e.target.value})}><option value="">كل الأقسام</option><option value="vegetables">الخضروات</option><option value="fruits">الفواكه</option><option value="dry_goods">المواد الجافة</option></select></label><label>الصنف<input list="report-stock-items" value={filter.itemName} onChange={e=>Filter({...filter,itemName:e.target.value})}/><datalist id="report-stock-items">{stockCatalog.map(x=><option key={x.id} value={x.name}/>)}</datalist></label><label>الأكثر / الأقل<select value={filter.rank} onChange={e=>Filter({...filter,rank:e.target.value})}><option value="all">الكل</option><option value="mostRequested">الأكثر طلباً</option><option value="leastRequested">الأقل طلباً</option><option value="mostReceived">الأكثر وصولاً</option><option value="leastReceived">الأقل وصولاً</option></select></label></>}
   {['cashboxes','purchases'].includes(section)&&<><label>الصندوق<select value={filter.cashBoxId} onChange={e=>Filter({...filter,cashBoxId:e.target.value})}><option value="">كل الصناديق</option>{cashBoxes.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></>}
   {section==='finance'&&<><label>نوع السند<select value={filter.voucherType} onChange={e=>Filter({...filter,voucherType:e.target.value})}><option value="all">الكل</option><option value="receipt">سندات القبض المتعدد</option><option value="payment">سندات الصرف المتعدد</option></select></label><label>الصندوق<select value={filter.cashBoxId} onChange={e=>Filter({...filter,cashBoxId:e.target.value})}><option value="">كل الصناديق</option>{cashBoxes.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></>}
   {section==='violations'&&<><label>اسم المخالف<input value={filter.violator} onChange={e=>Filter({...filter,violator:e.target.value})}/></label><label>الأكثر / الأقل مخالفة<select value={filter.rank} onChange={e=>Filter({...filter,rank:e.target.value})}><option value="all">الكل</option><option value="topViolator">الأكثر مخالفة</option><option value="lowViolator">الأقل مخالفة</option></select></label></>}
   {manager&&<label>المستخدم<select value={filter.userId} onChange={e=>Filter({...filter,userId:e.target.value})}><option value="">كل المستخدمين</option>{users.map(x=><option key={x.id} value={x.id}>{x.full_name}</option>)}</select></label>}<button className="soft" onClick={()=>Filter({customerName:'',customerPhone:'',itemName:'',employee:'',meal:'',category:'',violator:'',userId:'',cashBoxId:'',amount:'all',rank:'all',voucherType:'all'})}>مسح الفلاتر</button></section>}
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
   <section className="records report-section"><h2>فواتير التوصيل والتغذية</h2>{table(['التاريخ','رقم الفاتورة','العميل / العامل','الوجبة','الحالة','الإجمالي','التفاصيل'],invoiceRows(invoices.filter(x=>x.invoice_type!=='purchase')))}</section><section className="records report-section"><h2>فواتير الشراء في الأستاذ العام</h2>{table(['التاريخ','رقم الفاتورة','المورد','الحالة','الإجمالي','التفاصيل'],invoiceRows(invoices.filter(x=>x.invoice_type==='purchase')))}</section>
   <section className="records report-section"><h2>حركة المخازن</h2>{table(['التاريخ','القسم','الصنف','الوحدة','المطلوب','المستلم','الإجراءات'],requested.map((x,i)=><tr key={x.id||i}><td>{x.date}</td><td>{categoryName[x.category]||x.category}</td><td>{x.item_name}</td><td>{x.unit}</td><td>{fmt(x.requested_quantity)}</td><td>{fmt(x.received_quantity)}</td><td><button type="button" className="soft" onClick={()=>editReportStockLine(x,'requested')}><Pencil/> تعديل</button><button type="button" className="soft danger-soft" onClick={()=>deleteReportStockLine(x,'requested')}><Trash2/> حذف</button></td></tr>))}</section>
   <section className="records report-section"><h2>تفاصيل البضاعة الواصلة</h2>{table(['التاريخ','القسم','الصنف','الوحدة','الكمية الواصلة','الملاحظات','الإجراءات'],received.map((x,i)=><tr key={x.id||i}><td>{x.date}</td><td>{categoryName[x.category]||x.category}</td><td>{x.item_name}</td><td>{x.unit}</td><td>{fmt(x.quantity)}</td><td>{x.notes||'—'}</td><td><button type="button" className="soft" disabled={enteredLocked(profile.role,x)} onClick={()=>editReportStockLine(x,'received')}><Pencil/> تعديل</button><button type="button" className="soft danger-soft" disabled={enteredLocked(profile.role,x)} onClick={()=>deleteReportStockLine(x,'received')}><Trash2/> حذف</button></td></tr>))}</section>
   <section className="records report-section"><h2>المشكلات والحلول</h2>{table(['التاريخ','المشكلة','الحل المقترح','الإجراءات'],data.problems.map(x=><tr key={x.id}><td>{dateText(x.created_at)}</td><td>{x.problem}</td><td>{x.solution}</td><td><button type="button" className="soft" onClick={()=>ProblemEdit({...x})}><Pencil/> تعديل</button><button type="button" className="soft danger-soft" onClick={()=>deleteReportProblem(x)}><Trash2/> حذف</button></td></tr>))}</section>
   <section className="records report-section"><h2>الأستاذ العام</h2>{table(['التاريخ','رقم السند','النوع','الصندوق','المستفيد','البيان','طريقة الدفع','المبلغ','الإجراءات'],voucherRows)}</section><section className="records report-section"><h2>سندات القيد</h2>{table(['التاريخ','رقم القيد','الحساب المدين','الحساب الدائن','البيان','المبلغ'],journalEntries.map(entry=>{const lines=entry.journal_entry_lines||[];const debit=lines.find(x=>x.entry_side==='debit'),credit=lines.find(x=>x.entry_side==='credit');return <tr key={entry.id}><td>{dateText(entry.entry_date)}</td><td>{entry.entry_number}</td><td>{debit?.chart_of_accounts?.account_name||'—'}</td><td>{credit?.chart_of_accounts?.account_name||'—'}</td><td>{entry.description}</td><td>{fmt(entry.total_amount)}</td></tr>}))}</section>
   {section==='problems'&&<section className="records report-section"><h2>المشكلات والحلول</h2>{table(['التاريخ','المشكلة','الحل المقترح','الإجراءات'],data.problems.map(x=><tr key={x.id}><td>{dateText(x.created_at)}</td><td>{x.problem}</td><td>{x.solution}</td><td><button type="button" className="soft" onClick={()=>ProblemEdit({...x})}><Pencil/> تعديل</button><button type="button" className="soft danger-soft" onClick={()=>deleteReportProblem(x)}><Trash2/> حذف</button></td></tr>))}</section>}
   <section className="records report-section"><h2>المخالفات</h2>{table(['التاريخ','اسم المخالف','الوصف','الحالة','الإجراءات'],violations.filter(x=>filter.rank==='topViolator'?x.violator_name===rankCount(data.violations,'violator_name')[0]?.[0]:filter.rank==='lowViolator'?x.violator_name===rankCount(data.violations,'violator_name').at(-1)?.[0]:true).map(x=><tr key={x.id}><td>{dateText(x.created_at)}</td><td>{x.violator_name||x.subject}</td><td>{x.description}</td><td>{statusText(x.status)}</td><td>{violationActions(x)}</td></tr>))}</section>
  </>}
  {section==='delivery'&&<><div className="report-grid">{card('عدد الفواتير',delivery.length,'خلال الفترة')}{card('إجمالي التوصيل',fmt(deliveryTotal),'قيمة الفواتير')}{card('عدد العملاء',customers.length,'عملاء لديهم طلبات')}{card('متوسط الفاتورة',fmt(delivery.length?deliveryTotal/delivery.length:0),'متوسط قيمة الطلب')}</div><section className="records report-section"><h2>فواتير التوصيل</h2>{table(['التاريخ','رقم الفاتورة','العميل','الوجبة','الحالة','الإجمالي','التفاصيل'],invoiceRows(delivery))}</section><section className="records report-section"><h2>تفاصيل أصناف التوصيل</h2>{table(['التاريخ','الفاتورة','الصنف','الكمية','الوحدة','سعر الوحدة','الإجمالي'],invoiceItemRows(delivery))}</section></>}
  {section==='nutrition'&&<><div className="report-grid">{card('عدد الفواتير',nutrition.length,'خلال الفترة')}{card('إجمالي التغذية',fmt(nutritionTotal),'قيمة الفواتير')}{card('عدد العاملين',new Set(nutrition.map(x=>x.nutrition_employee).filter(Boolean)).size,'عاملون مسجلون')}{card('متوسط الفاتورة',fmt(nutrition.length?nutritionTotal/nutrition.length:0),'متوسط قيمة الطلب')}</div><section className="records report-section"><h2>فواتير التغذية</h2>{table(['التاريخ','رقم الفاتورة','العامل','نوع الوجبة','الحالة','الإجمالي','التفاصيل'],invoiceRows(nutrition))}</section><section className="records report-section"><h2>تفاصيل أصناف التغذية</h2>{table(['التاريخ','الفاتورة','الصنف','الكمية','الوحدة','سعر الوحدة','الإجمالي'],invoiceItemRows(nutrition))}</section></>}
  {section==='warehouse'&&<><div className="report-grid">{card('بيانات الطلب',data.requested.length,'كشوف طلب')}{card('أصناف مطلوبة',requested.length,'حسب وحدات الأصناف')}{card('كشوف الاستلام',data.received.length,'كشوف استلام')}{card('أصناف مستلمة',received.length,'حسب وحدات الأصناف')}</div><section className="records report-section"><h2>تفاصيل البضاعة المطلوبة</h2>{table(['التاريخ','القسم','الصنف','الوحدة','المطلوب','المستلم','الملاحظات','الإجراءات'],filteredRequested.map((x,i)=><tr key={x.id||i}><td>{x.date}</td><td>{categoryName[x.category]||x.category}</td><td>{x.item_name}</td><td>{x.unit}</td><td>{fmt(x.requested_quantity)}</td><td>{fmt(x.received_quantity)}</td><td>{x.requested_notes||x.received_notes||'—'}</td><td><button type="button" className="soft" onClick={()=>editReportStockLine(x,'requested')}><Pencil/> تعديل</button><button type="button" className="soft danger-soft" onClick={()=>deleteReportStockLine(x,'requested')}><Trash2/> حذف</button></td></tr>))}</section><section className="records report-section"><h2>تفاصيل البضاعة الواصلة</h2>{table(['التاريخ','القسم','الصنف','الوحدة','الكمية الواصلة','الملاحظات','الإجراءات'],filteredReceived.map((x,i)=><tr key={x.id||i}><td>{x.date}</td><td>{categoryName[x.category]||x.category}</td><td>{x.item_name}</td><td>{x.unit}</td><td>{fmt(x.quantity)}</td><td>{x.notes||'—'}</td><td><button type="button" className="soft" disabled={enteredLocked(profile.role,x)} onClick={()=>editReportStockLine(x,'received')}><Pencil/> تعديل</button><button type="button" className="soft danger-soft" disabled={enteredLocked(profile.role,x)} onClick={()=>deleteReportStockLine(x,'received')}><Trash2/> حذف</button></td></tr>))}</section></>}
  {section==='purchases'&&<><div className="report-grid">{card('فواتير الشراء',purchaseInvoices.length,'خلال الفترة')}{card('إجمالي المشتريات',fmt(sum(purchaseInvoices,'total')),'قيمة الفواتير')}{card('أصناف الشراء',purchaseInvoices.reduce((n,x)=>n+(x.invoice_items||[]).length,0),'عدد بنود الفواتير')}</div><section className="records report-section"><h2>فواتير الشراء</h2>{table(['التاريخ','رقم الفاتورة','الصندوق','المورد','الحالة','الإجمالي','التفاصيل'],purchaseInvoiceRows(purchaseInvoices))}</section></>}
  {section==='finance'&&<><div className="report-grid">{card('سندات الصرف',payments.length,'الإجمالي: '+fmt(paymentTotal))}{card('سندات القبض',receipts.length,'الإجمالي: '+fmt(receiptTotal))}{card('سندات القيد',journalEntries.length,'إجمالي القيم: '+fmt(sum(journalEntries,'total_amount')))}{card('صافي السندات',fmt(receiptTotal-paymentTotal),'القبض ناقص الصرف')}</div><section className="records report-section"><h2>تفاصيل سندات القبض والصرف</h2>{table(['التاريخ','رقم السند','النوع','المستفيد','البيان','طريقة الدفع','المبلغ','الإجراءات'],voucherRows)}</section><section className="records report-section"><h2>سندات القيد</h2>{table(['التاريخ','رقم القيد','الحساب المدين','الحساب الدائن','البيان','المبلغ'],journalEntries.map(entry=>{const lines=entry.journal_entry_lines||[];const debit=lines.find(x=>x.entry_side==='debit'),credit=lines.find(x=>x.entry_side==='credit');return <tr key={entry.id}><td>{dateText(entry.entry_date)}</td><td>{entry.entry_number}</td><td>{debit?.chart_of_accounts?.account_name||'—'}</td><td>{credit?.chart_of_accounts?.account_name||'—'}</td><td>{entry.description}</td><td>{fmt(entry.total_amount)}</td></tr>}))}</section></>}
  {section==='cashboxes'&&<><div className="report-grid">{card('عدد الصناديق',cashboxRowsFiltered.length,'صندوق مرتبط بالمستخدمين')}{card('إجمالي القبض',fmt(sum(cashboxRowsFiltered,'receivedValue')),'السندات')}{card('إجمالي الصرف',fmt(sum(cashboxRowsFiltered,'paidValue')),'السندات')}{card('فواتير الشراء',fmt(sum(cashboxRowsFiltered,'purchaseValue')),'إجمالي المشتريات')}</div><section className="records report-section"><h2>حركة كل صندوق</h2>{table(['الصندوق','عدد الحركات','القبض','الصرف','المشتريات','فواتير التوصيل','فواتير التغذية','صافي الحركة'],cashboxRowsFiltered.map(x=><tr key={x.id}><td>{x.name}</td><td>{x.count}</td><td>{fmt(x.receivedValue)}</td><td>{fmt(x.paidValue)}</td><td>{fmt(x.purchaseValue)}</td><td>{fmt(x.deliveryValue)}</td><td>{fmt(x.nutritionValue)}</td><td>{fmt(x.net)}</td></tr>))}</section><section className="records report-section"><h2>كشف حساب تفصيلي للصندوق</h2><p className="hint">{filter.cashBoxId?cashBoxes.find(x=>x.id===filter.cashBoxId)?.name:'جميع الصناديق'} · ترتيب الحركات حسب التاريخ</p>{table(['التاريخ','رقم المستند','نوع الحركة','المستفيد / المورد','البيان','صادر','وارد','الرصيد بعد الحركة','المستخدم'],cashboxLedgerTableRows)}<div className="report-grid cashbox-balance-summary">{card('الرصيد السابق',fmt(cashboxOpeningBalance),'قبل بداية الفترة')}{card('إجمالي الصادر',fmt(cashboxDebitTotal),'حركة الصرف')}{card('إجمالي الوارد',fmt(cashboxCreditTotal),'حركة القبض')}{card('الإجمالي النهائي',fmt(cashboxFinalBalance),'الرصيد الختامي بعد جميع الحركات')}</div></section></>}
  {section==='violations'&&<><div className="report-grid">{card('عدد المخالفات',data.violations.length,'خلال الفترة')}{card('مفتوحة',data.violations.filter(x=>x.status==='open').length,'تحتاج متابعة')}{card('قيد المراجعة',data.violations.filter(x=>x.status==='reviewing').length,'قيد الإجراء')}{card('تمت معالجتها',data.violations.filter(x=>x.status==='resolved').length,'مغلقة بالمعالجة')}</div><section className="records report-section"><h2>سجل المخالفات التفصيلي</h2>{table(['التاريخ','اسم المخالف','العنوان','التفاصيل','مبلغ المخالفة','الحالة','المرفق','الإجراءات'],data.violations.map(x=><tr key={x.id}><td>{dateText(x.created_at)}</td><td>{x.violator_name||'—'}</td><td>{x.subject}</td><td>{x.description}</td><td>{Number(x.fine_amount||0).toLocaleString('en-US')}</td><td>{statusText(x.status)}</td><td>{x.attachment_path?'مرفق محفوظ':'—'}</td><td>{violationActions(x)}</td></tr>))}</section></>}
  {section==='customers'&&<><div className="report-grid">{card('عدد العملاء',customers.length,'لديهم فواتير توصيل')}{card('عدد الطلبات',delivery.length,'طلبات التوصيل')}{card('إجمالي المشتريات',fmt(deliveryTotal),'قيمة الطلبات المعتمدة')}</div><section className="records report-section"><h2>العملاء وعدد الطلبات وإجمالي المشتريات</h2>{table(['اسم العميل','رقم الهاتف','عدد الطلبات','إجمالي المشتريات'],customers.map((x,i)=><tr key={x.phone+'-'+i}><td>{x.name}</td><td>{x.phone}</td><td>{x.count}</td><td>{fmt(x.total)}</td></tr>))}</section></>}
 {problemEdit&&<div className="overlay" onClick={()=>ProblemEdit(null)}><form className="modal operation-form" onSubmit={e=>{e.preventDefault();saveProblemEdit()}} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>التقارير · تعديل عملية</small><h2>تعديل المشكلة والحل</h2></div><button type="button" onClick={()=>ProblemEdit(null)}><CloseIcon/></button></div><label>المشكلة<textarea rows="4" required value={problemEdit.problem||''} onChange={e=>ProblemEdit({...problemEdit,problem:e.target.value})}/></label><label>الحل المقترح<textarea rows="4" required value={problemEdit.solution||''} onChange={e=>ProblemEdit({...problemEdit,solution:e.target.value})}/></label><div className="modal-actions"><button type="button" className="soft" onClick={()=>ProblemEdit(null)}>إلغاء</button><button className="primary" disabled={busy}>حفظ التعديل</button></div></form></div>}
 {violationEdit&&<div className="overlay" onClick={()=>ViolationEdit(null)}><form className="modal operation-form" onSubmit={e=>{e.preventDefault();saveViolationEdit()}} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>التقارير · تعديل عملية</small><h2>تعديل المخالفة</h2></div><button type="button" onClick={()=>ViolationEdit(null)}><CloseIcon/></button></div><label>اسم المخالف<input required value={violationEdit.violator_name||violationEdit.subject||''} onChange={e=>ViolationEdit({...violationEdit,subject:e.target.value,violator_name:e.target.value})}/></label><label>عنوان المخالفة<input value={violationEdit.subject||''} onChange={e=>ViolationEdit({...violationEdit,subject:e.target.value})}/></label><label>التفاصيل<textarea rows="3" value={violationEdit.description||''} onChange={e=>ViolationEdit({...violationEdit,description:e.target.value})}/></label><label>مبلغ المخالفة<MoneyInput type="number" min="0" step="0.01" value={violationEdit.fine_amount||'0'} onChange={e=>ViolationEdit({...violationEdit,fine_amount:e.target.value})}/></label><label>الحالة<select value={violationEdit.status||'open'} onChange={e=>ViolationEdit({...violationEdit,status:e.target.value})}><option value="open">مفتوحة</option><option value="reviewing">قيد المراجعة</option><option value="resolved">تمت المعالجة</option><option value="dismissed">مغلقة</option></select></label><div className="modal-actions"><button type="button" className="soft" onClick={()=>ViolationEdit(null)}>إلغاء</button><button className="primary" disabled={busy}>حفظ التعديل</button></div></form></div>}
 {managerPrintRow&&<ManagerDraftPrint key={managerPrintRow.id} row={managerPrintRow} onClose={()=>ManagerPrintRow(null)} onDone={()=>{ManagerPrintRow(null);InvoiceDetail(null);load()}}/>}
 {invoiceDetail&&<div className="overlay" onClick={()=>{InvoiceDetail(null);InvoiceEdit(null)}}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>بيانات الفاتورة</small><h2>فاتورة رقم {invoiceDetail.invoice_number||'—'}</h2></div><button onClick={()=>{InvoiceDetail(null);InvoiceEdit(null)}}><CloseIcon/></button></div>{invoiceEdit?<><label>اسم العميل / العامل<input value={invoiceEdit.customer_name||invoiceEdit.nutrition_employee||''} onChange={e=>InvoiceEdit({...invoiceEdit,customer_name:e.target.value,nutrition_employee:invoiceEdit.invoice_type==='nutrition'?e.target.value:invoiceEdit.nutrition_employee})}/></label><label>رقم الهاتف<input value={invoiceEdit.delivery_phone||''} onChange={e=>InvoiceEdit({...invoiceEdit,delivery_phone:e.target.value})}/></label><label>العنوان<input value={invoiceEdit.delivery_address||''} onChange={e=>InvoiceEdit({...invoiceEdit,delivery_address:e.target.value})}/></label><label>نوع الوجبة<select value={invoiceEdit.nutrition_meal||'breakfast'} onChange={e=>InvoiceEdit({...invoiceEdit,nutrition_meal:e.target.value})}><option value="breakfast">فطور</option><option value="lunch">غداء</option><option value="dinner">عشاء</option></select></label><h3>أصناف الفاتورة</h3>{(invoiceEdit.invoice_items||[]).map((line,index)=><div className="invoice-edit-line" key={line.id||index}><label>اسم الصنف<input value={line.item_name} onChange={e=>InvoiceEdit({...invoiceEdit,invoice_items:invoiceEdit.invoice_items.map((x,i)=>i===index?{...x,item_name:e.target.value}:x)})}/></label><label>الكمية<input type="number" min="0.001" step="0.001" value={line.quantity} onChange={e=>InvoiceEdit({...invoiceEdit,invoice_items:invoiceEdit.invoice_items.map((x,i)=>i===index?{...x,quantity:e.target.value}:x)})}/></label><label>الوحدة<input value={line.unit||''} onChange={e=>InvoiceEdit({...invoiceEdit,invoice_items:invoiceEdit.invoice_items.map((x,i)=>i===index?{...x,unit:e.target.value}:x)})}/></label><label>السعر<MoneyInput type="number" min="0" step="0.01" value={line.unit_price} onChange={e=>InvoiceEdit({...invoiceEdit,invoice_items:invoiceEdit.invoice_items.map((x,i)=>i===index?{...x,unit_price:e.target.value}:x)})}/></label><button type="button" className="soft" onClick={()=>InvoiceEdit({...invoiceEdit,invoice_items:invoiceEdit.invoice_items.filter((x,i)=>i!==index)})}><Trash2/> حذف الصنف</button></div>)}<button type="button" className="soft" onClick={()=>InvoiceEdit({...invoiceEdit,invoice_items:[...(invoiceEdit.invoice_items||[]),{id:'new-'+Date.now(),item_name:'',quantity:'1',unit:'حبة',unit_price:'0',notes:''}]})}><Plus/> إضافة صنف</button><p>الإجمالي الجديد: {fmt((invoiceEdit.invoice_items||[]).reduce((n,x)=>n+Number(x.quantity||0)*Number(x.unit_price||0),0))}</p><label>ملاحظات<textarea value={invoiceEdit.notes||''} onChange={e=>InvoiceEdit({...invoiceEdit,notes:e.target.value})}/></label><button className="primary" disabled={busy} onClick={saveInvoiceEdit}>حفظ التعديلات</button></>:<><p>التاريخ: {dateText(invoiceDetail.issue_date)} · الحالة: {statusText(invoiceDetail.status)}</p><p>العميل / العامل: {invoiceDetail.customer_name||invoiceDetail.nutrition_employee||'—'}</p><p>الهاتف: {invoiceDetail.delivery_phone||'—'} · العنوان: {invoiceDetail.delivery_address||'—'}</p><p>نوع الوجبة: {invoiceDetail.nutrition_meal||'—'} · الإجمالي: {fmt(invoiceDetail.total)}</p><h3>الأصناف</h3>{(invoiceDetail.invoice_items||[]).map(line=><div className="record" key={line.id}><div><b>{line.item_name}</b><small>{fmt(line.quantity)} {line.unit||''} × {fmt(line.unit_price)}</small></div><b>{fmt(line.line_total)}</b></div>)}{documentEnteredLocked(profile.role,invoiceDetail)&&<small>{enteredLockMessage}</small>}<div className="modal-actions"><button className="soft" disabled={documentEnteredLocked(profile.role,invoiceDetail)} onClick={()=>InvoiceEdit({...invoiceDetail,invoice_items:(invoiceDetail.invoice_items||[]).map(x=>({...x,quantity:String(x.quantity),unit_price:String(x.unit_price)}))})}><Pencil/> تعديل</button><button className="soft" disabled={busy||documentEnteredLocked(profile.role,invoiceDetail)} onClick={()=>deleteInvoice(invoiceDetail)}><Trash2/> حذف</button></div></>}</div></div>}</div>;
}


function ProblemSolutions({profile,targetRecordId=null}){
 const manager=isManagerRole(profile.role);
 const [rows,setRows]=useState([]),[problem,setProblem]=useState(''),[solution,setSolution]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState(''),[recording,setRecording]=useState(''),[access,Access]=useState({create:false,viewOwn:false,viewOthers:false,deleteOwn:false,deleteOthers:false});
 async function permission(action,owner){if(manager)return true;const {data,error}=await supabase.rpc('has_item_permission',{p_section_key:'problems',p_item_key:'notes',p_action_key:action,p_owner_user_id:owner});if(error)throw error;return data===true}
 async function load(){try{const [create,viewOwn,viewOthers,deleteOwn,deleteOthers]=await Promise.all([permission('create',profile.id),permission('view',profile.id),permission('view','00000000-0000-0000-0000-000000000000'),permission('delete',profile.id),permission('delete','00000000-0000-0000-0000-000000000000')]);Access({create,viewOwn,viewOthers,deleteOwn,deleteOthers});if(!viewOwn&&!viewOthers){setRows([]);return}const {data,error}=await supabase.from('problem_solution_notes').select('id,problem,solution,created_at,created_by').eq('branch_id',profile.branch_id).order('created_at',{ascending:false}).limit(200);if(error)throw error;setRows((data||[]).filter(row=>row.created_by===profile.id?viewOwn:viewOthers))}catch(e){setError('تعذر تحميل الصلاحيات أو الملاحظات: '+(e.message||''))}}
 useEffect(()=>{load()},[profile.branch_id,profile.id]);
 useEffect(()=>{if(!targetRecordId)return;const timer=setTimeout(()=>document.getElementById('problem-note-'+targetRecordId)?.scrollIntoView({behavior:'smooth',block:'center'}),350);return()=>clearTimeout(timer)},[targetRecordId,rows]);
 async function dictate(field){setRecording(field);setError('');try{const {available}=await SpeechRecognition.available();if(!available)throw new Error('التعرف الصوتي غير متاح على هذا الجهاز');const permission=await SpeechRecognition.requestPermissions();if(permission.speechRecognition!=='granted')throw new Error('اسمح باستخدام الميكروفون أولاً');const result=await SpeechRecognition.start({language:'ar-SA',maxResults:1,popup:true,partialResults:false});const phrase=(result.matches||[])[0]||'';if(!phrase.trim())throw new Error('لم يتم التقاط كلام واضح');if(field==='problem')setProblem(v=>(v?v+' ':'')+phrase.trim());else setSolution(v=>(v?v+' ':'')+phrase.trim())}catch(e){setError(e.message||'تعذر الإدخال الصوتي')}finally{setRecording('')}}
 async function save(){if(!access.create){setError('ليس لديك صلاحية إضافة ملاحظة');return}if(!problem.trim()||!solution.trim()){setError('اكتب المشكلة والحل قبل الحفظ');return}setBusy(true);setError('');setSuccess('');const {error}=await supabase.from('problem_solution_notes').insert({branch_id:profile.branch_id,created_by:profile.id,problem:problem.trim(),solution:solution.trim()});if(error)setError('تعذر حفظ الملاحظة: '+error.message);else{setProblem('');setSolution('');setSuccess('تم حفظ الملاحظة بنجاح');await load()}setBusy(false)}
 async function remove(row){const allowed=manager||(row.created_by===profile.id?access.deleteOwn:access.deleteOthers);if(!allowed){setError('ليس لديك صلاحية حذف هذه الملاحظة');return}if(!window.confirm('هل تريد حذف هذه الملاحظة؟'))return;const {error}=await supabase.from('problem_solution_notes').delete().eq('id',row.id).eq('branch_id',profile.branch_id);if(error)setError(error.message);else load()}
 const canView=access.viewOwn||access.viewOthers;
 return <div className="problem-solutions"><div className="page-title"><div><small>القسم السابع</small><h1>المشكلات والحلول</h1><p>سجل المشكلة والحل المقترح للرجوع إليهما لاحقاً.</p></div>{access.create&&<button className="primary" onClick={()=>{setProblem('');setSolution('');setError('');document.getElementById('problem-note-form')?.scrollIntoView({behavior:'smooth',block:'start'})}}><Plus/> إنشاء ملاحظة</button>}</div>{access.create&&<section id="problem-note-form" className="records operation-form"><div className="records-head"><b>إنشاء ملاحظة جديدة</b></div><label>المشكلة وتفاصيلها<textarea rows="4" value={problem} onChange={e=>setProblem(e.target.value)} placeholder="اكتب المشكلة وتفاصيلها…"/></label><button type="button" className="soft voice-voucher" disabled={!!recording} onClick={()=>dictate('problem')}><Mic/> {recording==='problem'?'جارٍ الاستماع…':'تسجيل المشكلة بالصوت'}</button><label>الحلول برأيك<textarea rows="4" value={solution} onChange={e=>setSolution(e.target.value)} placeholder="اكتب الحلول المقترحة…"/></label><button type="button" className="soft voice-voucher" disabled={!!recording} onClick={()=>dictate('solution')}><Mic/> {recording==='solution'?'جارٍ الاستماع…':'تسجيل الحل بالصوت'}</button>{error&&<div className="alert">{error}</div>}{success&&<div className="auto-note">{success}</div>}<button type="button" className="primary" disabled={busy} onClick={save}>{busy?'جارٍ الحفظ…':'حفظ الملاحظة'} <CheckCircle2/></button></section>}{!access.create&&error&&<div className="alert">{error}</div>}{canView?<section className="records"><div className="records-head"><b>الملاحظات المحفوظة</b><small>{rows.length} ملاحظة</small><button className="soft" onClick={load}><RefreshCw/></button></div>{rows.length?rows.map(row=><article id={'problem-note-'+row.id} data-operation-id={row.id} className={'problem-note-card '+(targetRecordId===row.id?'notification-target':'')} key={row.id}><div className="problem-note-date">{new Date(row.created_at).toLocaleString('ar-YE')}</div><h3>المشكلة</h3><p>{row.problem}</p><h3>الحلول برأيك</h3><p>{row.solution}</p>{(manager||(row.created_by===profile.id?access.deleteOwn:access.deleteOthers))&&<button type="button" className="soft danger-soft" onClick={()=>remove(row)}><Trash2/> حذف</button>}</article>):<div className="empty"><Lightbulb/><b>لا توجد ملاحظات مسموح بعرضها</b></div>}</section>:!access.create&&<div className="empty"><Lightbulb/><b>ليس لديك صلاحية عرض أو إضافة المشكلات والحلول</b></div>}</div>
}

function WalletHub({profile,targetRecordId=null,reportOnly=false}){
 const wallets=[
  {id:'kuraimi',name:'الكريمي – أم فلوس',packageName:'wallet.mfloos.com.mflooswallet.customer',storeUrl:'https://play.google.com/store/apps/details?id=wallet.mfloos.com.mflooswallet.customer',logo:'https://play-lh.googleusercontent.com/KJ9gWWojVRQ_-pEK2-4RYOLu6fvbAIuaPPMLCC5TNwDq7NKtYilo-4k9Pgqe-_jU-0xHrDvDuOor2ceHpwX0Pw=w240-h480'},
  {id:'jeeb',name:'جيب',packageName:'com.ahd.jaib',storeUrl:'https://play.google.com/store/apps/details?id=com.ahd.jaib',logo:'https://play-lh.googleusercontent.com/DD6sJ8x9gQZ0uu84r5xD7-yUR2Ckc8CotMJmAhTrTM5pl8NEUdZA0rqBtXUqOyzoSzWC0OfuMvyvoDRRO6EpjQ=w240-h480'},
  {id:'flousak',name:'فلوسك',packageName:'co.ysys.floosak',storeUrl:'https://play.google.com/store/apps/details?id=co.ysys.floosak',logo:'https://play-lh.googleusercontent.com/zFQM3P20sCb90Z6JHrp7vHAPJAPxXNDyMzVHxABxSMTWVA6i2mCKPQJhtLf3FUlV01jkVS87iDT_wa80NUaQLw=w240-h480'},
  {id:'jawali',name:'جوالي',packageName:'com.ama.wecashmobileapp',storeUrl:'https://play.google.com/store/apps/details?id=com.ama.wecashmobileapp',logo:'https://play-lh.googleusercontent.com/cdKHQ0C8LHUZ957w5cNWEXtZzCwntobKsfM4cipF0KR9_1Tv9ys0_5oNh0RCSwjpTzosfJ5J-fQGFvBq3vH2YA=w240-h480'},
  {id:'onecash',name:'ون كاش',packageName:'com.one.onecustomer',storeUrl:'https://play.google.com/store/apps/details?id=com.one.onecustomer',logo:'https://play-lh.googleusercontent.com/WqrsU_pFeqT63UuvAH8vavDeee22oJWtrp6TuVyqbWddB8EtkSToVwPUzp-arwD_3em6VnzDHF-8STWhujko1Q=w240-h480'}
 ];
 const [opening,setOpening]=useState(null),[showReport,ShowReport]=useState(reportOnly);
 const [message,setMessage]=useState('');
 const [balances,setBalances]=useState({}),[balanceRecordIds,setBalanceRecordIds]=useState({});
 const [balanceInputs,setBalanceInputs]=useState({});
 const [savingBalance,setSavingBalance]=useState(null);
 useEffect(()=>{supabase.from('wallet_balances').select('id,wallet_key,balance').eq('branch_id',profile.branch_id).then(({data,error})=>{if(!error){const next={},ids={};(data||[]).forEach(x=>{next[x.wallet_key]=Number(x.balance);ids[x.wallet_key]=x.id});setBalances(next);setBalanceRecordIds(ids);setBalanceInputs(Object.fromEntries((data||[]).map(x=>[x.wallet_key,String(x.balance)])))}})},[profile.branch_id]);
 useEffect(()=>{if(!targetRecordId)return;const wallet=wallets.find(w=>balanceRecordIds[w.id]===targetRecordId);if(!wallet)return;const timer=setTimeout(()=>document.getElementById('wallet-'+wallet.id)?.scrollIntoView({behavior:'smooth',block:'center'}),350);return()=>clearTimeout(timer)},[targetRecordId,balanceRecordIds]);
 async function saveBalance(wallet){const raw=String(balanceInputs[wallet.id]??'').trim();if(!raw||!Number.isFinite(Number(raw))||Number(raw)<0){setMessage('أدخل رصيداً صحيحاً للمحفظة');return}setSavingBalance(wallet.id);setMessage('');const {error}=await supabase.from('wallet_balances').upsert({branch_id:profile.branch_id,wallet_key:wallet.id,balance:Number(raw),updated_by:profile.id,updated_at:new Date().toISOString()},{onConflict:'branch_id,wallet_key'});if(error)setMessage('تعذر حفظ الرصيد: '+error.message);else setBalances(old=>({...old,[wallet.id]:Number(raw)}));setSavingBalance(null)}
 async function openWallet(wallet){
  setOpening(wallet.id);setMessage('');
  try{
   const result=await AppLauncher.openUrl({url:wallet.packageName});
   if(result?.completed===false)throw new Error('التطبيق غير مثبت');
  }catch(error){
   setMessage('لم يتم العثور على التطبيق أو تعذر فتحه. سيتم فتح صفحة تحميله.');
   window.location.href=wallet.storeUrl;
  }finally{setOpening(null)}
 }
 return <div className="wallet-hub">
  <div className="page-title"><div><h1>المحافظ الإلكترونية</h1></div></div>
  {!reportOnly&&<div className="section-report-link"><button type="button" className="soft section-report-button" onClick={()=>ShowReport(v=>!v)}><ChartNoAxesCombined/> {showReport?'العودة إلى المحافظ':'تقارير المحافظ الإلكترونية'}</button></div>}
  {showReport?<section className="records report-section"><h2>بيان الأرصدة الحالية للمحافظ</h2><p>الأرصدة المسجلة حالياً في النظام.</p><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>المحفظة</th><th>الرصيد الحالي</th></tr></thead><tbody>{wallets.map(w=><tr key={w.id}><td>{w.name}</td><td>{balances[w.id]===undefined?'—':balances[w.id].toLocaleString('en-US')}</td></tr>)}</tbody></table></div><button className="soft" onClick={()=>shareElementAsPdf(document.querySelector('.wallet-hub .report-section'),{filename:'أرصدة-المحافظ',title:'بيان الأرصدة الحالية للمحافظ'})}><Printer/> حفظ / مشاركة PDF</button></section>:<div className="wallet-icon-grid">{wallets.map(w=><article id={'wallet-'+w.id} data-operation-id={balanceRecordIds[w.id]} className={'wallet-icon-tile wallet-icon-'+w.id+(targetRecordId===balanceRecordIds[w.id]?' notification-target':'')} key={w.id}>
   <button type="button" className="wallet-open-button" onClick={()=>openWallet(w)} disabled={opening!==null} aria-label={'فتح '+w.name}><img className="wallet-official-logo" src={w.logo} alt={w.name} loading="lazy"/><b>{w.name}</b>{opening===w.id&&<small>جارٍ الفتح</small>}</button><div className="wallet-balance-box"><span>الرصيد الحالي</span><strong>{balances[w.id]===undefined?'—':balances[w.id].toLocaleString('en-US')}</strong><div><MoneyInput type="number" min="0" step="0.01" inputMode="decimal" value={balanceInputs[w.id]??''} onChange={e=>setBalanceInputs(old=>({...old,[w.id]:e.target.value}))} placeholder="تحديث الرصيد"/><button type="button" className="soft" disabled={savingBalance===w.id} onClick={()=>saveBalance(w)}>{savingBalance===w.id?'حفظ…':'حفظ'}</button></div></div></article>)}</div>}
  {message&&<div className="wallet-hub-note"><b>{message}</b></div>}
 </div>;
}

function AddonSalesStatement({rows,period,profile,busy=false,setBusy,onChanged,heading='مبيعات قسم الإضافات والنكهات'}){
 const [draft,Draft]=useState(null),[status,Status]=useState('');
 const records=useMemo(()=>rows.filter(x=>isAddonsDepartment(x.department)&&(x.source_kind===undefined||x.source_kind==='manual')).sort((a,b)=>b.sale_date.localeCompare(a.sale_date)||String(a.product_name).localeCompare(String(b.product_name),'ar')),[rows]);
 const totals=useMemo(()=>{const map=new Map();for(const row of records){const key=JSON.stringify([row.product_name,row.unit]);const t=map.get(key)||{name:row.product_name,unit:row.unit,quantity:0};t.quantity+=Number(row.quantity)||0;map.set(key,t)}return [...map.values()]},[records]);
 const format=q=>Number(q||0).toLocaleString('en-US',{maximumFractionDigits:3});
 function begin(row){Draft({id:row.id,name:row.product_name,quantity:String(row.quantity)});Status('')}
 async function mutate(row,remove=false){
  if(busy||!row.id||!isAddonsDepartment(row.department)||!profile.branch_id)return;
  let payload=null;
  if(remove){if(!window.confirm('حذف مبيعات «'+row.product_name+'» بتاريخ '+row.sale_date+'؟'))return}
  else{
   if(draft?.id!==row.id)return;
   const qty=Number(draft.quantity),item=flavorAddonSales.find(x=>x.product_name===draft.name);
   if(!draft.quantity.trim()||!Number.isFinite(qty)||qty<=0||(!item&&draft.name!==row.product_name)){Status('اختر الصنف وأدخل كمية صحيحة أكبر من صفر.');return}
   payload={product_name:draft.name,quantity:qty,unit:draft.name===row.product_name?row.unit:item.output_unit};
  }
  setBusy(true);Status('');
  try{
   const table=supabase.from('consumption_daily_sales');
   let q=(remove?table.delete():table.update(payload)).eq('id',row.id).eq('branch_id',profile.branch_id).eq('department',row.department).eq('sale_date',row.sale_date).eq('source_kind','manual').select('id').single();
   const {error}=await q;if(error)throw error;
   Draft(null);
   await onChanged(remove?'تم حذف الصنف وتحديث البيان':'تم تعديل الصنف وتحديث البيان');
  }catch(e){Status(e.message||'تعذر حفظ التغيير. حاول مرة أخرى.')}
  finally{setBusy(false)}
 }
 return <article className="stocktake-report-card"><div className="stocktake-report-card-head"><h3>{heading}</h3><span>{periodLabel(period)}</span></div>
 <p>تُحتسب المواد المستخدمة ضمن الأقسام المسؤولة عنها. التعديل والحذف يخصان السطر وتاريخه الأصلي.</p>
 <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>الصنف</th><th>الكمية المباعة</th><th>الوحدة</th><th>الإجراءات</th></tr></thead><tbody>{records.map(row=>{
  const editing=draft?.id===row.id,chosen=editing?flavorAddonSales.find(x=>x.product_name===draft.name):null;
  return <tr key={row.id}><td>{row.sale_date}</td>
   <td>{editing?<select aria-label="صنف المبيعات" disabled={busy} value={draft.name} onChange={e=>Draft(old=>({...old,name:e.target.value}))}>{!flavorAddonSales.some(x=>x.product_name===row.product_name)&&<option value={row.product_name}>{row.product_name}</option>}{flavorAddonSales.map(x=><option key={x.id} value={x.product_name}>{x.product_name}</option>)}</select>:row.product_name}</td>
   <td>{editing?<input aria-label="الكمية المباعة" type="number" min="0.001" step="0.001" disabled={busy} value={draft.quantity} onChange={e=>Draft(old=>({...old,quantity:e.target.value}))}/>:format(row.quantity)}</td>
   <td>{editing&&draft.name!==row.product_name?chosen?.output_unit||'—':row.unit||'—'}</td>
   <td><div className="stocktake-row-actions">{editing?<><button type="button" className="icon-button" title="حفظ التعديل" disabled={busy} onClick={()=>mutate(row)}>حفظ</button><button type="button" className="icon-button" title="إلغاء" disabled={busy} onClick={()=>{Draft(null);Status('')}}>إلغاء</button></>:<><button type="button" className="icon-button" title="تعديل" aria-label="تعديل" disabled={busy} onClick={()=>begin(row)}><Pencil/></button><button type="button" className="icon-button" title="حذف" aria-label="حذف" disabled={busy} onClick={()=>mutate(row,true)}><Trash2/></button></>}</div></td>
  </tr>
 })}</tbody></table></div>
 {!records.length&&<p>لا توجد مبيعات للإضافات والنكهات خلال الفترة.</p>}
 {records.length>totals.length&&<><h3>إجمالي المبيعات حسب الصنف</h3><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>الصنف</th><th>إجمالي الكمية</th><th>الوحدة</th></tr></thead><tbody>{totals.map(t=><tr key={JSON.stringify([t.name,t.unit])}><td>{t.name}</td><td>{format(t.quantity)}</td><td>{t.unit||'—'}</td></tr>)}</tbody></table></div></>}
 {status&&<p className="alert" role="alert">{status}</p>}
 </article>
}

function StocktakeReports({profile,isVisible=true,reportOnly=false}){
 const manager=isManagerRole(profile.role);
 const departments=['المضغوط','الرز الأبيض','المشكلات والملوخية','الطعميه','الفلافل','المطبق','الشوايه','الشاورما','المشروبات الساخنه','الكاونتر','المقبلات','العصائر',COLD_DRINKS_DEPARTMENT,'البروست','المحروقات',ADDONS_DEPARTMENT];
 const manufacturingDepartments=[...departments,'الخبز'];
 const breadConsumptionDepartments=['الفلافل','البروست','الشاورما','الخبز'];
 const remainingDepartments=['المضغوط','الرز الأبيض','المشكلات والملوخية','الشواية','الشوايه','البروست'];
 const isGasMaterial=name=>['الغاز','غاز'].includes(String(name||'').trim());

 const [view,View]=useState(reportOnly?'manufacturing-report-menu':'home'),[reportDate,ReportDate]=useState(localDate()),[lines,Lines]=useState([{department:'المضغوط',statement:'',notes:'',editing:true}]);
 const [reports,Reports]=useState([]),[busy,Busy]=useState(false),[message,Message]=useState(''),[selected,Selected]=useState(null),[permissions,Permissions]=useState({create:false,view:false,deleteOwn:false});
 const [legacyPeriod,LegacyPeriod]=useState(()=>({...makeManufacturingPeriod(),mode:'month'})),[search,SearchText]=useState('');
 const [manufacturingDepartment,ManufacturingDepartment]=useState(''),[manufacturingRecipes,ManufacturingRecipes]=useState([]),[manufacturingRuns,ManufacturingRuns]=useState([]),[manufacturingRecipeMaterials,ManufacturingRecipeMaterials]=useState([]),[selectedManufacturingRecipe,SelectedManufacturingRecipe]=useState(''),[recipeEditingId,RecipeEditingId]=useState(null),[recipeForm,RecipeForm]=useState({product_name:'',output_quantity:'5.5',output_unit:'نفر'}),[recipeMaterialDrafts,RecipeMaterialDrafts]=useState([{material_name:'',standard_quantity:'1',standard_unit:'كيلو',is_yield_basis:true}]),[batchDate,BatchDate]=useState(localDate()),[batchConsumed,BatchConsumed]=useState({}),[batchActualOutput,BatchActualOutput]=useState(''),[batchNotes,BatchNotes]=useState('');
 const [departmentMaterials,DepartmentMaterials]=useState([]),[entryKind,EntryKind]=useState('sales'),[entryDate,EntryDate]=useState(localDate()),[entryRows,EntryRows]=useState([{item_name:'',quantity:''}]),[entryPaste,EntryPaste]=useState(''),[entryBusy,EntryBusy]=useState(false);
 const [departmentInvoiceSales,DepartmentInvoiceSales]=useState([]);
 const [departmentIncoming,DepartmentIncoming]=useState([]),[departmentSales,DepartmentSales]=useState([]),[departmentRemaining,DepartmentRemaining]=useState([]),[departmentTourism,DepartmentTourism]=useState([]);
 const [entryTableOpen,EntryTableOpen]=useState(false),[entryPasteOpen,EntryPasteOpen]=useState(false);
 const [manufacturingMenuPeriod,ManufacturingMenuPeriod]=useState(()=>makeManufacturingPeriod()),manufacturingMenuPeriodRef=useRef(makeManufacturingPeriod());
 const [missingModelNames,MissingModelNames]=useState([]);
 const [manufacturingReportPeriod,ManufacturingReportPeriod]=useState(()=>makeManufacturingPeriod()),[manufacturingReportRows,ManufacturingReportRows]=useState([]),[manufacturingReportBusy,ManufacturingReportBusy]=useState(false),[manufacturingReportLoaded,ManufacturingReportLoaded]=useState(false);
 const [manufacturingReportDepartment,ManufacturingReportDepartment]=useState(''),[reportStatus,ReportStatus]=useState('all'),[reportMovements,ReportMovements]=useState([]),[movementKind,MovementKind]=useState('damage');
 const [departmentPeriod,DepartmentPeriod]=useState(()=>makeManufacturingPeriod()),departmentPeriodRef=useRef(makeManufacturingPeriod());
 const [reportProduction,ReportProduction]=useState(0),[reportAddonSales,ReportAddonSales]=useState([]);
 const [departmentCarry,DepartmentCarry]=useState([]),[warehouseCarry,WarehouseCarry]=useState([]),[warehouseDraft,WarehouseDraft]=useState({}),[warehouseDaily,WarehouseDaily]=useState([]);
 const warehouseRequest=useRef(0);
 const [chickenPeriod,ChickenPeriod]=useState(()=>makeManufacturingPeriod()),[chickenHistory,ChickenHistory]=useState([]);
 const manufacturingReportOrigin=useRef('manufacturing-report-menu'),manufacturingReportRequest=useRef(0);
 const [chickenDate,ChickenDate]=useState(localDate()),[chickenBusy,ChickenBusy]=useState(false),[chickenMessage,ChickenMessage]=useState('');
 const entryAutoSaved=useRef(new Set());
 const departmentStatementsScope=useRef({department:'',request:0});
 const [salesNew,SalesNew]=useState({item_name:'',quantity:''}),[editingStatements,EditingStatements]=useState({}),[statementEditDrafts,StatementEditDrafts]=useState({});
 function selectManufacturingMenuPeriod(period){manufacturingMenuPeriodRef.current=period;ManufacturingMenuPeriod(period)}
 function rememberManufacturingMenuPeriod(period){if(manufacturingPeriodBounds(period).valid)selectManufacturingMenuPeriod(period)}
 function openChickenWarehouse(){const selected=manufacturingMenuPeriodRef.current;const p=manufacturingPeriodBounds(selected).valid?selected:makeManufacturingPeriod();changeChickenPeriod(p);View('chicken-warehouse')}
 async function changeChickenPeriod(period){
  const request=++warehouseRequest.current;
  ChickenPeriod(period);rememberManufacturingMenuPeriod(period);ChickenMessage('');ChickenHistory([]);WarehouseDaily([]);WarehouseCarry([]);WarehouseDraft({});
  const bounds=manufacturingPeriodBounds(period);if(!bounds.valid)return;
  ChickenDate(manufacturingEntryDate(period));
  ChickenBusy(true);
  try{
   const full={mode:'range',from:'1900-01-01',to:bounds.to};
   const [saved,issues,opening,breadPurchases]=await Promise.all([
    fetchManufacturingPeriodRows(()=>supabase.from('stocktake_chicken_reconciliation').select('report_date,remaining_from_yesterday,purchases_today,chicken_opening_manual,breasts_opening,breasts_purchases_today,cheese_opening,cheese_purchases_today').eq('branch_id',profile.branch_id),'report_date',full,null),
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_issue_feed').select('id,issue_date,department,material_name,issued_quantity,remaining_quantity,entered_gross_quantity,unit,source_order_id,source_document,source_ordinal,recorded_at,inventory_item_code').eq('branch_id',profile.branch_id),'issue_date',full),
    fetchManufacturingPeriodRows(()=>supabase.from('stocktake_opening_balances').select('balance_date,department,material_name,quantity,unit').eq('branch_id',profile.branch_id),'balance_date',full,'material_name'),
    fetchManufacturingPeriodRows(()=>supabase.rpc('warehouse_bread_purchase_totals',{p_to:bounds.to}),'purchase_date',full,null)
   ]);
   const error=saved.error||issues.error||opening.error||breadPurchases.error;if(error)throw error;
   if(request!==warehouseRequest.current)return;
   const rows=warehouseHistory(saved.data||[],issues.data||[],opening.data||[],bounds.from,bounds.to,breadPurchases.data||[]);
   ChickenHistory(rows);
   WarehouseCarry(carriedMaterialRows((opening.data||[]).filter(x=>x.department!=='المخزون'),issues.data||[],bounds.from,bounds.to));
   if(period.mode==='day'){
    const items=rows.find(x=>x.date===period.day)?.items||[];
    WarehouseDaily(items);WarehouseDraft(Object.fromEntries(items.map(x=>[x.key,{opening:x.manual?String(x.opening):'',purchases:String(x.purchases)}])));
   }
  }catch(e){if(request===warehouseRequest.current)ChickenMessage(e.message||'تعذر تحميل مطابقة المخزون')}
  finally{if(request===warehouseRequest.current)ChickenBusy(false)}
 }
 async function saveChickenReconciliation(){
  const payload={branch_id:profile.branch_id,report_date:chickenDate,created_by:profile.id};
  for(const item of warehouseItems){
   if(item.automaticPurchases)continue;
   const draft=warehouseDraft[item.key]||{},raw=draft.opening??'',opening=raw===''?null:Number(raw),purchases=Number(draft.purchases||0);
   if(opening!==null&&(!Number.isFinite(opening)||opening<0)||!Number.isFinite(purchases)||purchases<0){ChickenMessage('أدخل كميات صحيحة لا تقل عن صفر');return}
   payload[item.purchases]=purchases;
   payload[item.opening]=item.key==='chicken'?(opening??0):opening;
   if(item.key==='chicken')payload.chicken_opening_manual=opening!==null;
  }
  ChickenBusy(true);ChickenMessage('');
  try{
   const {error}=await supabase.from('stocktake_chicken_reconciliation').upsert(payload,{onConflict:'branch_id,report_date'});
   if(error)throw error;
   await changeChickenPeriod(makeManufacturingPeriod(chickenDate));ChickenMessage('تم حفظ وارد المخزون وتحديث المطابقة');
  }catch(e){ChickenMessage(e.message||'تعذر حفظ المطابقة')}finally{ChickenBusy(false)}
 }
 async function refresh(value=legacyPeriod){
  const period=value?.mode?value:legacyPeriod;Busy(true);Message('');
  try{
   const {data,error}=await fetchManufacturingPeriodRows(()=>supabase.from('stocktake_department_reports').select('id,report_date,created_at,created_by').eq('branch_id',profile.branch_id),'report_date',period);
   if(error)throw error;
   const ids=(data||[]).map(x=>x.id);
   const [detail,users]=ids.length?await Promise.all([
    supabase.from('stocktake_department_report_lines').select('id,report_id,department,statement,notes,line_number').in('report_id',ids).order('line_number'),
    supabase.from('profiles').select('id,full_name').in('id',[...new Set((data||[]).map(x=>x.created_by))])
   ]):[{data:[],error:null},{data:[],error:null}];
   if(detail.error)throw detail.error;if(users.error)throw users.error;
   const names=Object.fromEntries((users.data||[]).map(x=>[x.id,x.full_name]));
   const grouped=Object.create(null);(detail.data||[]).forEach(x=>{if(!grouped[x.report_id])grouped[x.report_id]=[];grouped[x.report_id].push(x)});
   Reports((data||[]).map(x=>({...x,creator:names[x.created_by]||'مستخدم',lines:grouped[x.id]||[]})));
  }catch(e){Message(e.message||'تعذر تحميل تقارير الأقسام')}finally{Busy(false)}
 }
 useEffect(()=>{let live=true;(async()=>{if(manager){Permissions({create:true,view:true,deleteOwn:true});return}const [create,view,del]=await Promise.all([supabase.rpc('has_item_permission',{p_section_key:'stocktake_reports',p_item_key:'create_report',p_action_key:'create',p_owner_user_id:profile.id}),supabase.rpc('has_item_permission',{p_section_key:'stocktake_reports',p_item_key:'department_reports',p_action_key:'view',p_owner_user_id:profile.id}),supabase.rpc('has_item_permission',{p_section_key:'stocktake_reports',p_item_key:'department_reports',p_action_key:'delete',p_owner_user_id:profile.id})]);if(live)Permissions({create:create.data===true,view:view.data===true,deleteOwn:del.data===true})})();return()=>{live=false}},[profile.id,profile.role]);
 // لا نحمل كل التقارير عند فتح القسم؛ يتم التحميل فقط عند اختيار «تقارير الأقسام» لتجنب تجميد شاشة الإنشاء.
 async function saveReport(e){
  e.preventDefault();if(!permissions.create){Message('ليست لديك صلاحية إنشاء تقرير');return}const valid=lines.map(x=>({...x,department:x.department.trim(),statement:x.statement.trim(),notes:x.notes.trim()})).filter(x=>x.department&&x.statement);
  if(!valid.length){Message('أدخل القسم والبيان في سطر واحد على الأقل');return}
  Busy(true);Message('');
  try{
   const {data:head,error:headError}=await supabase.from('stocktake_department_reports').insert({branch_id:profile.branch_id,created_by:profile.id,report_date:reportDate}).select('id').single();
   if(headError)throw headError;
   const payload=valid.map((x,i)=>({report_id:head.id,line_number:i+1,department:x.department,statement:x.statement,notes:x.notes||null}));
   const {error:lineError}=await supabase.from('stocktake_department_report_lines').insert(payload);
   if(lineError){await supabase.from('stocktake_department_reports').delete().eq('id',head.id);throw lineError}
   Message('تم إنشاء تقرير الجرد وحفظه بنجاح');Lines([{department:'البروست',statement:'',notes:'',editing:true}]);View('list');await refresh();
  }catch(e){Message(e.message||'تعذر حفظ التقرير')}finally{Busy(false)}
 }
 async function deleteReport(report){
  if(!manager&&(report.created_by!==profile.id||!permissions.deleteOwn))return;
  if(!window.confirm('هل تريد حذف تقرير الجرد هذا؟'))return;
  Busy(true);Message('');
  const {error}=await supabase.from('stocktake_department_reports').delete().eq('id',report.id);
  if(error)Message(error.message);else{Message('تم حذف التقرير');Selected(null);await refresh()}
  Busy(false);
 }
 const legacyBounds=manufacturingPeriodBounds(legacyPeriod);
 const filtered=reports.filter(r=>legacyBounds.valid&&(!legacyBounds.from||r.report_date>=legacyBounds.from)&&r.report_date<=legacyBounds.to&&(!search||r.lines.some(x=>(x.department+' '+x.statement+' '+(x.notes||'')).includes(search))));
 const updateLine=(i,key,value)=>Lines(old=>old.map((x,j)=>i===j?{...x,[key]:value}:x));
 async function loadManufacturingDepartment(department,selectedPeriod=manufacturingMenuPeriodRef.current){
  const period=asManufacturingPeriod(selectedPeriod);
  if(!manufacturingPeriodBounds(period).valid){Message('اختر فترة تاريخ صحيحة أولاً');return}
  rememberManufacturingMenuPeriod(period);
  departmentStatementsScope.current={department,request:departmentStatementsScope.current.request+1};
  DepartmentIncoming([]);DepartmentSales([]);DepartmentInvoiceSales([]);DepartmentRemaining([]);DepartmentTourism([]);DepartmentCarry([]);EditingStatements({});StatementEditDrafts({});
  ManufacturingDepartment(department);ManufacturingRecipes([]);ManufacturingRuns([]);SelectedManufacturingRecipe('');Busy(true);Message('');
  try{
   const [recipesResult,runsResult]=await Promise.all([
    supabase.from('manufacturing_recipes').select('id,department,product_name,output_quantity,output_unit,is_active,manufacturing_recipe_materials(material_name,standard_quantity,standard_unit)').eq('branch_id',profile.branch_id).in('department',isGrillDepartment(department)?[...departmentNames(department),'الرز الأبيض']:departmentNames(department)).eq('is_active',true).order('product_name'),
    fetchManufacturingPeriodRows(()=>supabase.from('manufacturing_runs').select('id,recipe_id,department,product_name,run_date,expected_output,actual_output,output_unit,notes,created_at,manufacturing_run_materials(id,material_name,consumed_quantity,consumed_unit,is_yield_basis)').eq('branch_id',profile.branch_id).in('department',departmentNames(department)),'run_date',period)
   ]);
   if(recipesResult.error)throw recipesResult.error;if(runsResult.error)throw runsResult.error;
   const recipeIds=(recipesResult.data||[]).filter(r=>departmentNames(department).includes(r.department)).map(x=>x.id);
   const materialsResult=recipeIds.length?await supabase.from('manufacturing_recipe_materials').select('material_name,standard_unit,recipe_id').in('recipe_id',recipeIds).order('material_name'):{data:[],error:null};
   if(materialsResult.error)throw materialsResult.error;
   const uniqueMaterials=[...new Map((materialsResult.data||[]).map(x=>[String(x.material_name||'').trim().toLocaleLowerCase('ar'),{item_name:String(x.material_name||'').trim(),unit:x.standard_unit||''}])).values()].filter(x=>x.item_name);
   const isBreadDepartment=department==='الخبز';
   const isCounterDepartment=department==='الكاونتر';
   const isFlavorAddonsDepartment=isAddonsDepartment(department);
   const coldDrinksDepartment=isColdDrinksDepartment(department);
   const isFuelDepartment=department==='المحروقات';
   const falafelDepartment=isFalafelDepartment(department);
   const baseMaterials=isBreadDepartment?[{item_name:'خبز عيش',unit:'كيس'},{item_name:'الخبز العربي',unit:'حبة'}]:isCounterDepartment?[{item_name:'صحون سفري',unit:'حبة'},{item_name:'علب سحاوق',unit:'علبة'},{item_name:'علب ملوخيه',unit:'علبة'},{item_name:'زبادي صغير',unit:'حبة'}]:isFlavorAddonsDepartment?[]:coldDrinksDepartment?coldDrinksItems.map(([item_name,unit])=>({item_name,unit})):falafelDepartment?falafelIncomingMaterials:isFuelDepartment?[...uniqueMaterials.filter(x=>x.item_name!=='كبده مخزن'),{item_name:'كبده مخزن',unit:'نفر'}]:uniqueMaterials;
   const readyMaterials=baseMaterials;

   if(departmentStatementsScope.current.department!==department)return;
   ManufacturingRecipes(departmentSalesCatalog(department,recipesResult.data||[],true));ManufacturingRuns(runsResult.data||[]);DepartmentMaterials(correctedIncomingMaterials(department,readyMaterials));EntryKind('sales');EntryDate(manufacturingEntryDate(period));BatchDate(manufacturingEntryDate(period));EntryRows([{item_name:'',quantity:''}]);EntryPaste('');EntryPasteOpen(false);departmentPeriodRef.current=period;DepartmentPeriod(period);await refreshDepartmentStatements(period,department);if(departmentStatementsScope.current.department===department)View('manufacturing-dept');
  }catch(e){Message(e.message||'تعذر تحميل بيانات التصنيع')}finally{Busy(false)}
 }
 function incomingName(name,unit){
  const f=canonicalFalafelMaterial(manufacturingDepartment,name,unit),g=canonicalGrillMaterial(manufacturingDepartment,f.name,f.unit),h=canonicalHotDrinksMaterial(manufacturingDepartment,g.name,g.unit);
  return isGasMaterial(h.name)?'الغاز':canonicalFormMaterial(h.name,h.unit,0,manufacturingDepartment).name;
 }
 function statementSource(kind){return kind==='incoming'?departmentMaterials:manufacturingRecipes}
 function statementName(kind,item){return kind==='incoming'?item.item_name:item.product_name}
 function statementUnit(kind,item){return kind==='incoming'?(item.unit||''):(item.output_unit||'')}
 function existingStatement(kind,itemName,date){
  const incoming=kind==='incoming',rows=incoming?departmentIncoming:kind==='remaining'?departmentRemaining:kind==='tourism'?departmentTourism:departmentSales;
  const key=name=>incoming?incomingName(name,''):departmentProductName(manufacturingDepartment,name);
  return rows.find(x=>(!incoming||!x.source_order_id)&&key(incoming?x.material_name:x.product_name)===key(itemName)&&(incoming?x.issue_date:x.sale_date)===date&&departmentNames(manufacturingDepartment).includes(x.department));
 }
 function statementDepartment(kind,itemName,date){
  return existingStatement(kind,itemName,date)?.department||departmentStorageName(manufacturingDepartment);
 }
 function beginStatementEdit(kind,row){
  if(kind==='incoming'&&row.source_order_id){Message('عدّل أمر الصرف من إدارة المخزون');return;}
  const id=row.id;EditingStatements(old=>({...old,[id]:true}));
  StatementEditDrafts(old=>({...old,[id]:{item_name:kind==='incoming'?incomingName(row.material_name,row.unit):departmentProductName(manufacturingDepartment,row.product_name),quantity:String(kind==='incoming'?grossQuantity(row):row.quantity),remaining:kind==='incoming'?String(row.remaining_quantity??0):''}}));
 }
 async function saveDepartmentStatement(kind,row=null){
  if(kind==='incoming'&&(!row||row.source_order_id)){Message('سجّل وعدّل أوامر الصرف من إدارة المخزون');return;}
  const draft=row?statementEditDrafts[row.id]:salesNew;
  if(!draft?.item_name){Message('اختر الصنف أولاً');return}
  const net=kind==='incoming'?issueQuantities(draft.quantity,draft.remaining):null;
  const qty=Number(draft.quantity);if(kind==='incoming'?!net:(!Number.isFinite(qty)||qty<=0)){Message(kind==='incoming'?'أدخل كمية مصروفة أو متبقية صحيحة (صفر أو أكثر)':'أدخل كمية صحيحة أكبر من صفر');return}
  const item=statementSource(kind).find(x=>statementName(kind,x)===draft.item_name)||(row&&kind==='incoming'&&draft.item_name===incomingName(row.material_name,row.unit)?{item_name:row.material_name,unit:row.unit}:null);
  if(!item){Message('الصنف غير موجود في قائمة القسم');return}
  const incoming=kind==='incoming',table=incoming?'consumption_material_issues':'consumption_daily_sales';
  const sourceKind=kind==='remaining'?'remaining':kind==='tourism'?'tourism':'manual';
  const targetDate=row?(incoming?row.issue_date:row.sale_date):departmentPeriodRef.current.mode==='day'?departmentPeriodRef.current.day:'';
  if(!targetDate)return;
  const targetDepartment=row?.department||statementDepartment(kind,draft.item_name,targetDate);
  if(!departmentNames(manufacturingDepartment).includes(targetDepartment))return;
  const existing=!row&&existingStatement(kind,draft.item_name,targetDate);
  const sameIncoming=row&&incoming&&draft.item_name===incomingName(row.material_name,row.unit);
  const savedName=sameIncoming?row.material_name:(incoming?existing?.material_name:existing?.product_name)||draft.item_name;
  const payload=incoming?{issue_date:targetDate,department:targetDepartment,material_name:savedName,...net,unit:sameIncoming?row.unit:(incoming&&existing?existing.unit:statementUnit(kind,item))}:{sale_date:targetDate,department:targetDepartment,product_name:savedName,quantity:qty,unit:statementUnit(kind,item),source_kind:sourceKind};
  EntryBusy(true);Message('');
  try{
   let query;
   if(row){const date=incoming?row.issue_date:row.sale_date;query=supabase.from(table).update(payload).eq('id',row.id).eq('branch_id',profile.branch_id).eq('department',targetDepartment).eq(incoming?'issue_date':'sale_date',date);if(!incoming)query=query.eq('source_kind',sourceKind);query=query.select('id').single();}
   else query=supabase.from(table).upsert({...payload,branch_id:profile.branch_id,created_by:profile.id},{onConflict:incoming?'branch_id,issue_date,department,material_name':'branch_id,sale_date,department,product_name,source_kind'});
   const {error}=await query;if(error)throw error;
   if(row){EditingStatements(old=>({...old,[row.id]:false}));StatementEditDrafts(old=>{const n={...old};delete n[row.id];return n})}
   else SalesNew({item_name:'',quantity:''});
   await refreshDepartmentStatements();Message(row?'تم تعديل السطر بنجاح':'تمت إضافة الصنف إلى البيان');
  }catch(e){Message(e.message||'تعذر حفظ السطر')}finally{EntryBusy(false)}
 }
 async function deleteDepartmentStatement(kind,row){
  if(kind==='incoming'&&row.source_order_id){Message('احذف أمر الصرف من إدارة المخزون');return;}
  if(!window.confirm('هل تريد حذف هذا الصنف من البيان؟'))return;
  EntryBusy(true);Message('');
  try{const incoming=kind==='incoming',table=incoming?'consumption_material_issues':'consumption_daily_sales',date=incoming?row.issue_date:row.sale_date;let query=supabase.from(table).delete().eq('id',row.id).eq('branch_id',profile.branch_id).in('department',departmentNames(manufacturingDepartment)).eq(incoming?'issue_date':'sale_date',date);if(!incoming)query=query.eq('source_kind',kind==='remaining'?'remaining':kind==='tourism'?'tourism':'manual');const {error}=await query.select('id').single();if(error)throw error;await refreshDepartmentStatements();Message('تم حذف الصنف من البيان')}
  catch(e){Message(e.message||'تعذر حذف الصنف')}finally{EntryBusy(false)}
 }
 async function autoSaveDepartmentEntry(row,rowIndex){
  if(entryKind==='incoming'){Message('سجّل الكميات الواصلة من إدارة المخزون');return;}
  const itemName=String(row?.item_name||'').trim(),quantity=Number(row?.quantity);
  const net=entryKind==='incoming'?issueQuantities(row?.quantity,row?.remaining):null;
  if(!itemName)return;
  if(entryKind==='incoming'?!net:(!Number.isFinite(quantity)||quantity<=0)){if(row?.quantity!==''||row?.remaining!=='')Message('تحقق من الكمية المصروفة والمتبقية');return;}
  const saveKey=[entryKind,entryDate,manufacturingDepartment,rowIndex].join('|');
  if(entryAutoSaved.current.has(saveKey))return;
  const source=entryKind==='incoming'?departmentMaterials:manufacturingRecipes;
  const item=source.find(x=>(entryKind==='incoming'?x.item_name:x.product_name)===itemName);
  if(!item){Message('الصنف غير موجود في قائمة القسم');return}
  entryAutoSaved.current.add(saveKey);EntryBusy(true);Message('');
  try{
   const incoming=entryKind==='incoming';
   const sourceKind=entryKind==='remaining'?'remaining':entryKind==='tourism'?'tourism':'manual';
   const targetDepartment=statementDepartment(entryKind,itemName,entryDate);
   const existing=existingStatement(entryKind,itemName,entryDate);
   if(incoming&&!existing&&Number(row.quantity)>0&&departmentIncoming.some(x=>x.source_order_id&&x.issue_date===entryDate&&incomingName(x.material_name,x.unit)===itemName)){entryAutoSaved.current.delete(saveKey);Message('سجّل المصروف الإضافي من إدارة المخزون حتى لا يتكرر الصرف.');return;}
   const savedName=(incoming?existing?.material_name:existing?.product_name)||itemName;
   const payload=incoming?{branch_id:profile.branch_id,issue_date:entryDate,department:targetDepartment,material_name:savedName,...net,unit:row.unit||item.unit||'',created_by:profile.id}:{branch_id:profile.branch_id,sale_date:entryDate,department:targetDepartment,product_name:savedName,quantity,unit:item.output_unit||'',source_kind:sourceKind,created_by:profile.id};
   const table=incoming?'consumption_material_issues':'consumption_daily_sales';
   const conflict=incoming?'branch_id,issue_date,department,material_name':'branch_id,sale_date,department,product_name,source_kind';
   const {error}=await supabase.from(table).upsert(payload,{onConflict:conflict});
   if(error)throw error;
   await refreshDepartmentStatements();
   Message('تم حفظ '+itemName+' تلقائياً');
  }catch(e){entryAutoSaved.current.delete(saveKey);Message(e.message||'تعذر حفظ الصنف تلقائياً')}
  finally{EntryBusy(false)}
 }
 function openManufacturingReport(department='',origin='manufacturing-report-menu',date=manufacturingMenuPeriodRef.current){
  const period=asManufacturingPeriod(date);if(!manufacturingPeriodBounds(period).valid){Message('اختر فترة تاريخ صحيحة أولاً');return}
  rememberManufacturingMenuPeriod(period);
  manufacturingReportOrigin.current=origin;
  ManufacturingReportDepartment(departmentReportName(department));
  ManufacturingReportPeriod(period);ManufacturingReportLoaded(false);
  View(department?'manufacturing-report-dept':'manufacturing-reports');
  loadManufacturingDailyReport(period);
 }
 function closeManufacturingReport(){
  ++manufacturingReportRequest.current;
  ManufacturingReportBusy(false);Message('');
  View(manufacturingReportOrigin.current);
 }
 async function loadManufacturingDailyReport(value=manufacturingReportPeriod){
  const period=asManufacturingPeriod(value);
  const request=++manufacturingReportRequest.current;
  ManufacturingReportBusy(true);Message('');
  try{
   const bounds=manufacturingPeriodBounds(period);
   if(!bounds.valid)throw new Error('حدد فترة تاريخ صحيحة');
   const openingPeriod={mode:'range',from:'1900-01-01',to:bounds.to};
   const [recipesResult,salesResult,issuesResult,openingResult,movementsResult,posResult,invoiceSalesResult]=await Promise.all([
    supabase.from('manufacturing_recipes').select('id,department,product_name,output_quantity,output_unit,manufacturing_recipe_materials(material_name,standard_quantity,standard_unit)').eq('branch_id',profile.branch_id).eq('is_active',true),
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_daily_sales').select('id,sale_date,department,product_name,quantity,unit,source_kind').eq('branch_id',profile.branch_id),'sale_date',period),
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_issue_feed').select('id,issue_date,department,material_name,issued_quantity,gross_issued_quantity,entered_gross_quantity,remaining_quantity,unit,source_order_id,source_document,source_ordinal,recorded_at,inventory_item_code').eq('branch_id',profile.branch_id),'issue_date',openingPeriod),
    fetchManufacturingPeriodRows(()=>supabase.from('stocktake_opening_balances').select('balance_date,department,material_name,quantity,unit').eq('branch_id',profile.branch_id),'balance_date',openingPeriod,'material_name'),
    fetchManufacturingPeriodRows(()=>supabase.from('manufacturing_movements').select('*').eq('branch_id',profile.branch_id),'movement_date',openingPeriod,'id'),
    fetchManufacturingPeriodRows(()=>supabase.from('pos_sales_daily').select('id,sale_date,mapped_department,mapped_product,mapped_quantity,actual_quantity').eq('branch_id',profile.branch_id),'sale_date',period,'id'),
    fetchOperationalInvoiceSales(supabase,profile.branch_id,period)
   ]);
   const err=recipesResult.error||salesResult.error||issuesResult.error||openingResult.error||movementsResult.error||posResult.error||invoiceSalesResult.error;if(err)throw err;
   const productionSales=[...(salesResult.data||[]),...operationalInvoiceSales(invoiceSalesResult.data||[],recipesResult.data||[])];
   const soldSales=productionSales.filter(s=>s.source_kind!=='remaining');
   const isBreadSale=isRecordedSale;
   const norm=v=>String(v||'').replace(/[\u064B-\u065F\u0670]/g,'').replace(/\s+/g,' ').trim().toLocaleLowerCase('ar');
   const isBreadMaterial=name=>norm(name)==='خبز عيش'||isArabicBread(name);
   const isDirectBreadSale=sale=>sale.department==='الخبز'&&['خبز عيش','حبة خبز عيش','حبه خبز عيش','كيس خبز عيش'].includes(norm(departmentProductName(sale.department,sale.product_name)));
   const kg=['كيلو','كجم','كغ','kg','كجم.'],weight=[...kg,'جرام','غرام','جم','g'];
   const isWeight=u=>weight.includes(String(u||'').trim().toLowerCase());
   const factor=u=>kg.includes(String(u||'').trim().toLowerCase())?1000:1;
   const family=u=>isWeight(u)?'weight':String(u||'').trim();
   const dbRecipes=recipesResult.data||[];
   const coldFallback=coldDrinksSales.filter(r=>!dbRecipes.some(x=>isColdDrinksDepartment(x.department)&&norm(x.product_name)===norm(r.product_name)));
   const allRecipes=correctedDepartmentRecipes([...dbRecipes,...coldFallback],'',true);
   const totals=new Map(),recipeMap=new Map(allRecipes.map(r=>[r.department+'¦'+norm(r.product_name),r]));
   const normalizeReportMaterial=(department,name,qty,unit,code)=>{
    let itemName=String(name||'').trim(),itemUnit=String(unit||'').trim(),amount=Number(qty||0);
    department=departmentReportName(department);
    itemName=modelMaterialKey(department,itemName,code);
    const material=canonicalFalafelMaterial(department,itemName,itemUnit);const grill=canonicalGrillMaterial(department,material.name,material.unit);const hot=canonicalHotDrinksMaterial(department,grill.name,grill.unit);itemName=canonicalTaamiyaRawName(department,hot.name);itemUnit=hot.unit;
    const canonical=canonicalFormMaterial(itemName,itemUnit,amount,department);itemName=canonical.name;itemUnit=canonical.unit;amount=canonical.quantity;
    if(isGasMaterial(itemName)){itemName='الغاز';}
    const breadName=norm(itemName);
    if(breadName==='خبز عيش'){
     itemName='خبز عيش';
     if(['رغيف','أرغفة','ارغفة','حبة','حبه','حبات','قطعة','قطعه','عدد'].includes(norm(itemUnit))){amount/=5;itemUnit='كيس'}
     else if(['كيس','أكياس','اكياس'].includes(norm(itemUnit)))itemUnit='كيس';
    }
    if(isArabicBread(itemName))itemName='الخبز العربي';
    if(['حبة','حبه'].includes(itemUnit))itemUnit='حبة';
    if(['علبة','علبه'].includes(itemUnit))itemUnit='علبة';
    if(['مل','مليلتر','ml'].includes(formKey(itemUnit))){const ref=modelMaterialIdentity(department,itemName);if(ref?.unit==='لتر'){amount/=1000;itemUnit='لتر'}}
    if(['لتر','لترات','l'].includes(formKey(itemUnit))&&modelMaterialIdentity(department,itemName)?.unit==='مل'){amount*=1000;itemUnit='مل'}
    const reference=modelMaterialIdentity(department,itemName,code);
    if(reference&&['حبه','علبه'].includes(formKey(itemUnit))&&['حبه','علبه'].includes(formKey(reference.unit)))itemUnit=reference.unit;
    if(formKey(itemUnit)==='شده')itemUnit='شدة';
    const key=department+'¦'+(reference?.code||norm(itemName))+'¦'+family(itemUnit);
    return {key,department,name:itemName,unit:isWeight(itemUnit)?'جرام':itemUnit,amount:amount*factor(itemUnit)};
   };
   const movements=movementsResult.data||[],periodMovements=movements.filter(x=>(!bounds.from||x.movement_date>=bounds.from)&&x.movement_date<=bounds.to);
   const effectiveIssues=departmentActualUsage(issuesResult.data||[],openingResult.data||[],bounds.from,bounds.to,normalizeReportMaterial,movements);
   const add=(department,name,qty,unit,kind,code)=>{
    const item=normalizeReportMaterial(department,name,qty,unit,code);
    const row=totals.get(item.key)||{department:item.department,name:item.name,unit:item.unit,expected:0,received:0};
    if(kind==='warehouse'){row.warehouseIssued=(row.warehouseIssued||0)+item.amount;}else if(kind==='expected')row.expected+=item.amount;else if(kind==='documented')row.documented=(row.documented||0)+item.amount;else {row.received+=item.amount;row.hasActual=true;}
    totals.set(item.key,row);
   };
   const standardRecipes=[...allRecipes.filter(r=>!r.batch&&!isFalafelDepartment(r.department)&&!isDirectBreadSale(r)),...falafelRecipeCatalog(dbRecipes),{department:'الخبز',product_name:'خبز عيش',output_quantity:1,output_unit:'كيس',manufacturing_recipe_materials:[{material_name:'خبز عيش',standard_quantity:1,standard_unit:'كيس'}]}];
   const pendingFormMaterials=[];
   const packagingSalesIndex=buildPackagingSalesIndex(posResult.data||[]);
   const missingModels=new Map();
   const findFormSale=sale=>{
    const d=departmentReportName(sale.department);
    if(d==='المحروقات')return findFuelSaleRecipe(allRecipes,sale);
    return importedFormRecipe(d,departmentProductName(d,sale.product_name,sale.unit))||allRecipes.find(r=>r.department===d&&formKey(r.product_name)===formKey(departmentProductName(d,sale.product_name,sale.unit))&&isFormRecipe(r));
   };
   function addFormMaterials(recipe,sale,kind){
    if(Number(sale.quantity)>0)pendingFormMaterials.push(...(recipe.form_review||[]));
    for(const m of recipe.materials||recipe.manufacturing_recipe_materials||[]){
     const d=m.material_department||recipe.department;
     const q=modelMaterialConsumption(recipe,m,sale,kind==='expected'?packagingSalesIndex:undefined);
     if(isBreadMaterial(m.material_name)&&kind==='expected'&&!isBreadSale(sale))continue;
     // The bread balance owns the physical item; keep source breakdown for the bread-specific report.
     if(isBreadMaterial(m.material_name)&&d==='الخبز'&&recipe.department!=='الخبز')add(recipe.department,m.material_name,q,m.standard_unit,kind);
     add(d,m.material_name,q,m.standard_unit,kind);
    }
   }
   soldSales.forEach(sale=>{
    if(sale.is_service)return;
    if(sale.invoice_unmatched){missingModels.set(sale.department+'¦'+sale.product_name,{department:sale.department,name:sale.product_name});return;}
    const falafel=isFalafelDepartment(sale.department);
    // Internal production is not a customer sale: count raw usage from the downstream falafel sales once.
    if(isTaamiyaProductionProduct(departmentReportName(sale.department),sale.product_name))return;
    if((falafel||isHotDrinksDepartment(sale.department)||sale.department==='المقبلات')&&!isRecordedSale(sale))return;
    if(departmentReportName(sale.department)==='المحروقات'&&isForbiddenFuelHalf(sale.product_name,sale.unit)){if(Number(sale.quantity)>0)missingModels.set(sale.department+'¦'+sale.product_name,{department:sale.department,name:sale.product_name});return;}
    const imported=findFormSale(sale);if(imported){if(!imported.batch)addFormMaterials(imported,sale,'expected');return;}
    const d=departmentReportName(sale.department),candidate=allRecipes.find(r=>r.department===d&&formKey(r.product_name)===formKey(departmentProductName(d,sale.product_name)));
    if(!candidate?.direct_sale&&!isDirectBreadSale(sale)&&Number(sale.quantity)>0)missingModels.set(d+'¦'+sale.product_name,{department:d,name:sale.product_name});
    const product=norm(departmentProductName(sale.department,sale.product_name));
     const recipe=falafel?getFalafelStandard(sale):(recipeMap.get(sale.department+'¦'+product)||departmentNames(sale.department).map(name=>recipeMap.get(name+'¦'+product)).find(Boolean));if(!recipe)return;
    (recipe.manufacturing_recipe_materials||[]).forEach(material=>{
     const bread=isBreadMaterial(material.material_name);
     if(bread&&(!isBreadSale(sale)||!breadConsumptionDepartments.includes(departmentReportName(sale.department))))return;
     if(isDirectBreadSale(sale)&&norm(material.material_name)==='خبز عيش')return;
     const qty=Number(sale.quantity)*Number(material.standard_quantity)/Number(recipe.output_quantity||1);
     if(falafel&&isFalafelMaterial(material.material_name)){add('الطعميه','طعمية',qty,material.standard_unit,'expected');return;}
     add(material.material_department||sale.department,material.material_name,qty,material.standard_unit,'expected');
     
     if(bread&&departmentReportName(sale.department)!=='الخبز')add('الخبز',material.material_name,qty,material.standard_unit,'expected');
    });
   });
   productionSales.filter(s=>isBreadSale(s)&&isDirectBreadSale(s)).forEach(s=>add('الخبز','خبز عيش',Number(s.quantity),s.unit||'كيس','expected'));
   add('الخبز','خبز عيش',0,'كيس','expected');
   // No packaging or additive consumption is inferred for products without a source model.
   // Damage and non-invoiced withdrawals explain actual use, but never become sales.
   for(const movement of periodMovements){
    if(movement.kind==='transfer')continue;
    const dept=departmentReportName(movement.source_department);
    if(movement.item_kind==='raw'){add(dept,movement.item_name,movement.quantity,movement.unit,'documented');continue}
    const sale={department:dept,product_name:movement.item_name,unit:movement.unit,quantity:movement.quantity};
    if(dept==='المحروقات'&&isForbiddenFuelHalf(sale.product_name,sale.unit))continue;
    const imported=findFormSale(sale);if(imported&&formKey(imported.output_unit)===formKey(movement.unit)){if(imported.batch)add(imported.department,imported.product_name,movement.quantity,movement.unit,'documented');else addFormMaterials(imported,sale,'documented');continue;}
    const recipe=isFalafelDepartment(dept)?getFalafelStandard(sale):(recipeMap.get(dept+'¦'+norm(departmentProductName(dept,movement.item_name)))||departmentNames(dept).map(n=>recipeMap.get(n+'¦'+norm(departmentProductName(dept,movement.item_name)))).find(Boolean));
    if(!recipe||!recipe.output_unit||norm(recipe.output_unit).replace(/ة/g,'ه')!==norm(movement.unit).replace(/ة/g,'ه'))continue;
    for(const m of recipe.manufacturing_recipe_materials||recipe.materials||[]){
     const q=Number(movement.quantity)*Number(m.standard_quantity)/Number(recipe.output_quantity||1);
     if(isFalafelDepartment(dept)&&isFalafelMaterial(m.material_name)){add('الطعميه','طعمية',q,m.standard_unit,'documented');continue;}
     add(m.material_department||dept,m.material_name,q,m.standard_unit,'documented');
     
     if(isBreadMaterial(m.material_name)&&dept!=='الخبز'&&breadConsumptionDepartments.includes(dept))add('الخبز',m.material_name,q,m.standard_unit,'documented');
    }
   }
   for(const issue of issuesResult.data||[])if(issue.source_order_id&&(!bounds.from||issue.issue_date>=bounds.from)&&issue.issue_date<=bounds.to)add(issue.department,issue.material_name,grossQuantity(issue),issue.unit,'warehouse',issue.inventory_item_code);
   effectiveIssues.forEach(issue=>{if(departmentReportName(issue.department)==='البروست'&&norm(issue.material_name)==='خبز عيش')return;
    add(issue.department||'',issue.material_name,issue.issued_quantity,issue.unit,'received');
    const row=totals.get(normalizeReportMaterial(issue.department,issue.material_name,0,issue.unit,issue.inventory_item_code).key);
    if(issue.unexplained_quantity>0.0005){row.review=true;(row.reviewNotes??=[]).push(issue.issue_date+': المتبقي يزيد على المتاح بمقدار '+Number(issue.unexplained_quantity.toFixed(3))+' '+issue.unit)}
    else if(issue.unclosed){row.review=true;(row.reviewNotes??=[]).push(issue.issue_date+': الكمية المصروفة ظاهرة؛ الاستهلاك الفعلي ينتظر تسجيل المتبقي')}
   });
   for(const row of totals.values())if(row.department==='البروست'&&row.name==='خبز عيش')row.received=row.expected;
   const taamiyaDays=new Map();
   effectiveIssues.forEach(i=>{if(departmentReportName(i.department)!=='الطعميه'||!isWeight(i.unit))return;const rows=taamiyaDays.get(i.issue_date)||[];rows.push({department:'الطعميه',name:i.material_name,unit:'جرام',received:Number(i.issued_quantity||0)*factor(i.unit)});taamiyaDays.set(i.issue_date,rows)});
   const produced=[...taamiyaDays.values()].reduce((n,rows)=>n+calculateTaamiyaBalance(rows).produced,0);
   if(request!==manufacturingReportRequest.current)return;
   MissingModelNames([...missingModels.values()]);
   for(const issue of missingModels.values())for(const row of totals.values())if(row.department===issue.department){row.review=true;(row.reviewNotes??=[]).push('لا يوجد نموذج تصنيع للصنف: '+issue.name);}
   for(const problem of pendingFormMaterials){
    const canonical=canonicalFormMaterial(problem.name,problem.unit,0);
    for(const row of totals.values())if(row.department===problem.department&&formKey(row.name)===formKey(canonical.name)){
     row.review=true;(row.reviewNotes??=[]).push(problem.reason);
    }
   }
   const equivalentIndex=buildSalesEquivalentIndex(standardRecipes,(recipe,material)=>{
    const source=material.material_department||recipe.equivalentDepartment||recipe.department;
    if(isFormRecipe(recipe))return [normalizeReportMaterial(source,material.material_name,material.standard_quantity,material.standard_unit)];
    const bread=isBreadMaterial(material.material_name);
    if(bread&&!breadConsumptionDepartments.includes(departmentReportName(source)))return [];
    const items=[normalizeReportMaterial(source,material.material_name,material.standard_quantity,material.standard_unit)];
    
    if(bread&&departmentReportName(source)!=='الخبز')items.push(normalizeReportMaterial('الخبز',material.material_name,material.standard_quantity,material.standard_unit));
    return items;
   });
   ManufacturingReportRows([...totals.entries()].map(([key,row])=>{const finalized=finalizeManufacturingReportRow(row);return {...finalized,displayName:modelMaterialName(row.department,row.name),equivalents:finalized.varianceExempt?[]:salesEquivalents(equivalentIndex,key,finalized.difference)}}).sort((a,b)=>a.department.localeCompare(b.department,'ar')||a.name.localeCompare(b.name,'ar')));
   ReportAddonSales(soldSales.filter(s=>isAddonsDepartment(s.department)&&s.source_kind==='manual'));
   ReportProduction(produced);ReportMovements(periodMovements);ManufacturingReportLoaded(true);
  }catch(e){if(request===manufacturingReportRequest.current){ManufacturingReportLoaded(false);Message(e.message||'تعذر إنشاء تقرير التصنيع اليومي')}}
  finally{if(request===manufacturingReportRequest.current)ManufacturingReportBusy(false)}
 }
 useEffect(()=>{
  let live=true;
  const handler=async()=>{
   if(!manufacturingDepartment)return;
   const d=manufacturingDepartment;
   const {data,error}=await supabase.from('manufacturing_recipes').select('id,department,product_name,output_quantity,output_unit,is_active,manufacturing_recipe_materials(material_name,standard_quantity,standard_unit)').eq('branch_id',profile.branch_id).in('department',isGrillDepartment(d)?[...departmentNames(d),'الرز الأبيض']:departmentNames(d)).eq('is_active',true);
   if(live&&!error){ManufacturingRecipes(departmentSalesCatalog(d,data||[],true));DepartmentMaterials(old=>correctedIncomingMaterials(d,old));}
  };
  window.addEventListener(FORM_REVIEW_CHANGED,handler);return()=>{live=false;window.removeEventListener(FORM_REVIEW_CHANGED,handler)};
 },[profile.branch_id,manufacturingDepartment]);
 useEffect(()=>{const handler=()=>{if(manufacturingDepartment)refreshDepartmentStatements(departmentPeriodRef.current);if(manufacturingReportLoaded)loadManufacturingDailyReport(manufacturingReportPeriod);};window.addEventListener('romansiah:warehouse-changed',handler);window.addEventListener('romansiah:pos-sales-changed',handler);return()=>{window.removeEventListener('romansiah:warehouse-changed',handler);window.removeEventListener('romansiah:pos-sales-changed',handler)}},[manufacturingDepartment,manufacturingReportLoaded,manufacturingReportPeriod]);
 function changeDepartmentPeriod(period,syncEntry=true){
  departmentPeriodRef.current=period;DepartmentPeriod(period);rememberManufacturingMenuPeriod(period);EditingStatements({});StatementEditDrafts({});DepartmentIncoming([]);DepartmentSales([]);DepartmentInvoiceSales([]);DepartmentRemaining([]);DepartmentTourism([]);DepartmentCarry([]);
  if(syncEntry&&manufacturingPeriodBounds(period).valid)EntryDate(manufacturingEntryDate(period));
  refreshDepartmentStatements(period);
 }
 async function refreshDepartmentStatements(value=departmentPeriodRef.current,department=manufacturingDepartment){
  const period=asManufacturingPeriod(value);
  if(!department||departmentStatementsScope.current.department!==department)return;
  const request=++departmentStatementsScope.current.request;
  const bounds=manufacturingPeriodBounds(period);if(!bounds.valid){DepartmentIncoming([]);DepartmentSales([]);DepartmentInvoiceSales([]);DepartmentRemaining([]);DepartmentTourism([]);DepartmentCarry([]);return}
  try{
   const carryPeriod=bounds.from?{mode:'range',from:dayShift(bounds.from,-1),to:bounds.to}:period;
   const [incomingResult,salesResult,remainingResult,tourismResult,openingResult,returnResult,invoiceResult,invoiceRecipesResult]=await Promise.all([
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_issue_feed').select('id,department,material_name,issued_quantity,gross_issued_quantity,entered_gross_quantity,remaining_quantity,unit,issue_date,created_at,source_order_id,source_document,source_ordinal,recorded_at,inventory_item_code').eq('branch_id',profile.branch_id).in('department',departmentNames(department)),'issue_date',period),
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_daily_sales').select('id,department,product_name,quantity,unit,sale_date,created_at').eq('branch_id',profile.branch_id).in('department',departmentNames(department)).eq('source_kind','manual'),'sale_date',period),
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_daily_sales').select('id,department,product_name,quantity,unit,sale_date,created_at').eq('branch_id',profile.branch_id).in('department',departmentNames(department)).eq('source_kind','remaining'),'sale_date',period),
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_daily_sales').select('id,department,product_name,quantity,unit,sale_date,created_at').eq('branch_id',profile.branch_id).in('department',departmentNames(department)).eq('source_kind','tourism'),'sale_date',period),
    fetchManufacturingPeriodRows(()=>supabase.from('stocktake_opening_balances').select('balance_date,department,material_name,quantity,unit').eq('branch_id',profile.branch_id).in('department',departmentNames(department)),'balance_date',carryPeriod,'material_name'),
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_issue_feed').select('id,department,material_name,remaining_quantity,unit,issue_date,source_order_id,source_document,source_ordinal,recorded_at,inventory_item_code').eq('branch_id',profile.branch_id).in('department',departmentNames(department)),'issue_date',carryPeriod),
    fetchOperationalInvoiceSales(supabase,profile.branch_id,period),
    supabase.from('manufacturing_recipes').select('id,department,product_name,output_quantity,output_unit,manufacturing_recipe_materials(material_name,standard_quantity,standard_unit)').eq('branch_id',profile.branch_id).eq('is_active',true)
   ]);
   if(incomingResult.error)throw incomingResult.error;if(salesResult.error)throw salesResult.error;if(remainingResult.error)throw remainingResult.error;if(tourismResult.error)throw tourismResult.error;if(openingResult.error)throw openingResult.error;if(returnResult.error)throw returnResult.error;if(invoiceResult.error)throw invoiceResult.error;if(invoiceRecipesResult.error)throw invoiceRecipesResult.error;
   if(departmentStatementsScope.current.department!==department||departmentStatementsScope.current.request!==request)return;
   DepartmentIncoming(incomingResult.data||[]);DepartmentSales(salesResult.data||[]);DepartmentInvoiceSales(operationalInvoiceSales(invoiceResult.data||[],invoiceRecipesResult.data||[]).filter(s=>departmentReportName(s.department)===departmentReportName(department)));DepartmentRemaining(remainingResult.data||[]);DepartmentTourism(tourismResult.data||[]);DepartmentCarry(carriedMaterialRows(openingResult.data||[],returnResult.data||[],bounds.from,bounds.to));
  }catch(e){if(departmentStatementsScope.current.department===department&&departmentStatementsScope.current.request===request)Message(e.message||'تعذر تحميل كشوف القسم')}
 }
 useEffect(()=>{
  if(!isVisible)return;
  const onBack=()=>{
   if(selected){Selected(null);return}
   if(view==='department-entry'&&entryPasteOpen){if(!entryBusy)EntryPasteOpen(false);return}
   if(view==='department-entry'||view==='recipe-editor'||view==='department-movements'){View('manufacturing-dept');Message('');return}
   if(view==='manufacturing-dept'||view==='chicken-warehouse'){View('manufacturing');Message('');return}
   if(view==='manufacturing-report-dept'||view==='manufacturing-reports'){closeManufacturingReport();return}
   if(view!=='home'&&!reportOnly){View('home');Message('');return}
   window.dispatchEvent(new Event('romansiah:back-root'));
  };
  window.addEventListener('romansiah:back-inner',onBack);
  return()=>window.removeEventListener('romansiah:back-inner',onBack);
 },[entryPasteOpen,entryBusy,view,selected,isVisible]);
 async function chooseManufacturingRecipe(recipeId){
  if(String(recipeId||'').startsWith('derived-')){Message('هذا الصنف مخصص للمبيعات؛ اختر صنف الإنتاج الأساسي.');return}
  SelectedManufacturingRecipe(recipeId);BatchConsumed({});BatchActualOutput('');BatchNotes('');
  if(!recipeId){ManufacturingRecipeMaterials([]);return}
  Busy(true);try{const {data,error}=await supabase.from('manufacturing_recipe_materials').select('id,material_name,standard_quantity,standard_unit,is_yield_basis').eq('recipe_id',recipeId).order('created_at');if(error)throw error;ManufacturingRecipeMaterials(data||[]);BatchConsumed(Object.fromEntries((data||[]).map(x=>[x.id,''])))}catch(e){Message(e.message||'تعذر تحميل معيار الصنف')}finally{Busy(false)}
 }
 const basisMaterials=manufacturingRecipeMaterials.filter(x=>x.is_yield_basis);
 const selectedRecipe=manufacturingRecipes.find(x=>x.id===selectedManufacturingRecipe);
 const basisRatios=basisMaterials.map(x=>({material:x,ratio:Number(batchConsumed[x.id]||0)/Number(x.standard_quantity)}));
 const allBasisMaterialsEntered=basisRatios.length>0&&basisRatios.every(x=>x.ratio>0);
 const expectedManufacturingOutput=allBasisMaterialsEntered ? Math.min(...basisRatios.map(x=>x.ratio))*Number(selectedRecipe?.output_quantity||0) : 0;
 async function saveManufacturingRun(e){
  e.preventDefault();if(!permissions.create){Message('ليست لديك صلاحية تسجيل عملية تصنيع');return}if(!selectedRecipe||!basisMaterials.length){Message('اختر صنفاً له معيار إنتاج محفوظ');return}
  if(!allBasisMaterialsEntered){Message('أدخل الكمية المصروفة لكل المواد الأساسية المحددة في المعيار');return}
  const rows=manufacturingRecipeMaterials.map(x=>({material_name:x.material_name,consumed_quantity:Number(batchConsumed[x.id]||0),consumed_unit:x.standard_unit,standard_quantity:x.standard_quantity,standard_unit:x.standard_unit,is_yield_basis:x.is_yield_basis})).filter(x=>x.consumed_quantity>0);
  Busy(true);Message('');
  try{
   const expected=Math.min(...basisRatios.map(x=>x.ratio))*Number(selectedRecipe.output_quantity);
   const {data,error}=await supabase.from('manufacturing_runs').insert({branch_id:profile.branch_id,recipe_id:selectedRecipe.id,department:selectedRecipe.department||departmentStorageName(manufacturingDepartment),product_name:selectedRecipe.product_name,run_date:batchDate,expected_output:expected,actual_output:batchActualOutput===''?null:Number(batchActualOutput),output_unit:selectedRecipe.output_unit,notes:batchNotes.trim()||null,created_by:profile.id}).select('id').single();
   if(error)throw error;
   const {error:linesError}=await supabase.from('manufacturing_run_materials').insert(rows.map(x=>({...x,run_id:data.id})));
   if(linesError)throw linesError;
   Message('تم حفظ عملية التصنيع وحساب الناتج المتوقع');BatchConsumed({});BatchActualOutput('');BatchNotes('');await loadManufacturingDepartment(manufacturingDepartment);
  }catch(e){Message(e.message||'تعذر حفظ عملية التصنيع')}finally{Busy(false)}
 }

 const remainingStatement=<article className="stocktake-report-card"><div className="stocktake-report-card-head"><div><small>بيان الكمية المتبقية</small><h3>{departmentRemaining.length} صنف</h3></div><b>{departmentRemaining.reduce((n,x)=>n+Number(x.quantity||0),0).toLocaleString('en-US')}</b></div><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>الصنف</th><th>الكمية المتبقية</th><th>الوحدة</th><th>الإجراءات</th></tr></thead><tbody>{departmentRemaining.map(x=>{const editing=!!editingStatements[x.id],draft=statementEditDrafts[x.id]||{};return <tr key={x.id}><td>{x.sale_date}</td>
       <td>{editing?<select value={draft.item_name||''} onChange={e=>StatementEditDrafts(old=>({...old,[x.id]:{...old[x.id],item_name:e.target.value}}))}><option value="">اختر الصنف</option>{manufacturingRecipes.map(m=><option key={m.id} value={m.product_name}>{m.product_name}</option>)}</select>:x.product_name}</td>
       <td>{editing?<input type="number" min="0.001" step="0.001" value={draft.quantity||''} onChange={e=>StatementEditDrafts(old=>({...old,[x.id]:{...old[x.id],quantity:e.target.value}}))}/>:Number(x.quantity).toLocaleString('en-US')}</td>
       <td>{editing?(manufacturingRecipes.find(m=>m.product_name===draft.item_name)?.output_unit||'—'):(x.unit||'—')}</td>
       <td><div className="stocktake-row-actions">{editing?<><button type="button" className="icon-button" title="حفظ التعديل" disabled={entryBusy} onClick={()=>saveDepartmentStatement('remaining',x)}>حفظ</button><button type="button" className="icon-button" title="إلغاء" onClick={()=>EditingStatements(old=>({...old,[x.id]:false}))}>إلغاء</button></>:<><button type="button" className="icon-button" title="تعديل" disabled={entryBusy} onClick={()=>beginStatementEdit('remaining',x)}><Pencil/></button><button type="button" className="icon-button" title="حذف" disabled={entryBusy} onClick={()=>deleteDepartmentStatement('remaining',x)}><Trash2/></button></>}</div></td>
      </tr>})}</tbody></table></div></article>;
 const tourismStatement=<article className="stocktake-report-card"><div className="stocktake-report-card-head"><div><small>بيان الكميات السياحية</small><h3>{departmentTourism.length} صنف</h3></div><b>{departmentTourism.reduce((n,x)=>n+Number(x.quantity||0),0).toLocaleString('en-US')}</b></div><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>الصنف</th><th>الكمية السياحية</th><th>الوحدة</th><th>الإجراءات</th></tr></thead><tbody>{departmentTourism.map(x=>{const editing=!!editingStatements[x.id],draft=statementEditDrafts[x.id]||{};return <tr key={x.id}><td>{x.sale_date}</td>
       <td>{editing?<select value={draft.item_name||''} onChange={e=>StatementEditDrafts(old=>({...old,[x.id]:{...old[x.id],item_name:e.target.value}}))}><option value="">اختر الصنف</option>{manufacturingRecipes.map(m=><option key={m.id} value={m.product_name}>{m.product_name}</option>)}</select>:x.product_name}</td>
       <td>{editing?<input type="number" min="0.001" step="0.001" value={draft.quantity||''} onChange={e=>StatementEditDrafts(old=>({...old,[x.id]:{...old[x.id],quantity:e.target.value}}))}/>:Number(x.quantity).toLocaleString('en-US')}</td>
       <td>{editing?(manufacturingRecipes.find(m=>m.product_name===draft.item_name)?.output_unit||'—'):(x.unit||'—')}</td>
       <td><div className="stocktake-row-actions">{editing?<><button type="button" className="icon-button" title="حفظ التعديل" disabled={entryBusy} onClick={()=>saveDepartmentStatement('tourism',x)}>حفظ</button><button type="button" className="icon-button" title="إلغاء" onClick={()=>EditingStatements(old=>({...old,[x.id]:false}))}>إلغاء</button></>:<><button type="button" className="icon-button" title="تعديل" disabled={entryBusy} onClick={()=>beginStatementEdit('tourism',x)}><Pencil/></button><button type="button" className="icon-button" title="حذف" disabled={entryBusy} onClick={()=>deleteDepartmentStatement('tourism',x)}><Trash2/></button></>}</div></td>
      </tr>})}</tbody></table></div></article>;
 const carryStatement=(rows,warehouse=false)=><article className="stocktake-report-card"><div className="stocktake-report-card-head"><h3>{warehouse?'أرصدة الأقسام والمواد المرتجعة إلى المخزن':'رصيد أول المدة والكميات المتبقية المرحّلة'}</h3></div><p>يُحتسب رصيد القسم الافتتاحي ضمن الكمية المصروفة في اليوم التالي مرة واحدة، دون تسجيل حركة صرف جديدة من المخزن. المتبقي يُرحّل إلى اليوم التالي حتى عند عدم وجود صرف جديد.</p><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>تاريخ المتبقي</th><th>متاح من يوم</th>{warehouse&&<th>القسم</th>}<th>الصنف</th><th>الكمية</th><th>الوحدة</th><th>النوع</th></tr></thead><tbody>{rows.map((x,i)=><tr key={x.department+'|'+x.material_name+'|'+x.balance_date+'|'+i}><td>{x.balance_date}</td><td>{x.available_date}</td>{warehouse&&<td>{departmentReportName(x.department)}</td>}<td>{x.material_name}</td><td>{Number(x.quantity).toLocaleString('en-US',{maximumFractionDigits:3})}</td><td>{x.unit}</td><td>{x.kind==='opening'?'رصيد افتتاحي':'متبقي اليوم السابق'}</td></tr>)}</tbody></table></div>{!rows.length&&<p>لا توجد أرصدة مرحلة للفترة المحددة.</p>}</article>;
 const warehouseFmt=n=>n===null||n===undefined?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:3});
 const departmentBounds=manufacturingPeriodBounds(departmentPeriod);
 const openingIssues=departmentBounds.valid?departmentOpeningIssues(departmentCarry.filter(x=>x.kind==='opening'),departmentBounds.from,departmentBounds.to):[];
 const incomingStatement=!isAddonsDepartment(manufacturingDepartment)&&<article className="stocktake-report-card">
     <div className="stocktake-report-card-head"><div><small>بيان الكمية الواصلة للقسم</small><h3>{departmentIncoming.length+openingIssues.length} صنف</h3></div></div>
     {dailyOrderIssueTotals(departmentIncoming).length>0&&<div className="stocktake-table-wrap"><h4>إجمالي الصرف اليومي المرتبط بأوامر المخزون</h4><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>الصنف</th><th>إجمالي المصروف</th><th>آخر متبقي مؤكد</th><th>صافي كمية اليوم</th><th>الوحدة</th><th>عدد الأوامر</th></tr></thead><tbody>{dailyOrderIssueTotals(departmentIncoming).map((r,i)=><tr key={i}><td>{r.issue_date}</td><td>{modelMaterialName(r.department,r.material_name)}</td><td>{warehouseFmt(r.gross)}</td><td>{warehouseFmt(r.remaining)}</td><td>{warehouseFmt(r.remaining===null?null:Math.max(0,r.gross-r.remaining))}</td><td>{r.unit}</td><td>{r.orders.size}</td></tr>)}</tbody></table></div>}
     <p className="hint">تُضاف الكميات الجديدة وتُعدّل أوامر الصرف من إدارة المخزون.</p>
     {openingIssues.length>0&&<p>الرصيد الافتتاحي مُدرج تلقائياً ضمن الكمية المصروفة؛ لا تُدخله مرة أخرى.</p>}
     <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>الصنف</th><th>الكمية المصروفة اليوم</th><th>الكمية المتبقية اليوم</th><th>صافي كمية اليوم</th><th>الوحدة</th><th>الإجراءات</th></tr></thead><tbody>
      {openingIssues.map((x,i)=><tr key={'opening-'+x.issue_date+'-'+x.material_name+'-'+i}><td>{x.issue_date}</td><td>{modelMaterialName(x.department,x.material_name)} <small>رصيد افتتاحي</small></td><td>{warehouseFmt(x.gross_issued_quantity)}</td><td>0</td><td>{warehouseFmt(x.issued_quantity)}</td><td>{x.unit||'—'}</td><td>مرحّل تلقائياً</td></tr>)}
      {departmentIncoming.map(x=>{const editing=!!editingStatements[x.id],draft=statementEditDrafts[x.id]||{};return <tr key={x.id}><td>{x.issue_date}</td>
       <td>{editing?<select value={draft.item_name||''} onChange={e=>StatementEditDrafts(old=>({...old,[x.id]:{...old[x.id],item_name:e.target.value}}))}><option value="">اختر الصنف</option>{!departmentMaterials.some(m=>m.item_name===draft.item_name)&&draft.item_name&&<option value={draft.item_name}>{draft.item_name}</option>}{departmentMaterials.map(m=><option key={m.item_name} value={m.item_name}>{modelMaterialName(manufacturingDepartment,m.item_name,m.inventory_item_code)}</option>)}</select>:modelMaterialName(manufacturingDepartment,x.material_name,x.inventory_item_code)}</td>
       <td>{editing?<input type="number" min="0" step="0.001" value={draft.quantity??''} onChange={e=>StatementEditDrafts(old=>({...old,[x.id]:{...old[x.id],quantity:e.target.value}}))}/>:warehouseFmt(grossQuantity(x))}</td>
       <td>{editing?<input type="number" min="0" step="0.001" value={draft.remaining??''} onChange={e=>StatementEditDrafts(old=>({...old,[x.id]:{...old[x.id],remaining:e.target.value}}))}/>:warehouseFmt(x.remaining_quantity)}</td>
       <td>{editing?warehouseFmt(issueQuantities(draft.quantity,draft.remaining)?.issued_quantity):x.source_order_id?'—':warehouseFmt(x.issued_quantity)}</td>
       <td>{editing?(draft.item_name===incomingName(x.material_name,x.unit)?x.unit:departmentMaterials.find(m=>m.item_name===draft.item_name)?.unit||'—'):(x.unit||'—')}</td>
       <td><div className="stocktake-row-actions">{x.source_order_id?<small>أمر صرف {x.source_document||x.source_order_id.slice(0,8)} — يُعدّل من المخزون</small>:editing?<><button type="button" className="icon-button" title="حفظ التعديل" disabled={entryBusy} onClick={()=>saveDepartmentStatement('incoming',x)}>حفظ</button><button type="button" className="icon-button" title="إلغاء" onClick={()=>EditingStatements(old=>({...old,[x.id]:false}))}>إلغاء</button></>:<><button type="button" className="icon-button" title="تعديل" disabled={entryBusy} onClick={()=>beginStatementEdit('incoming',x)}><Pencil/></button><button type="button" className="icon-button" title="حذف" disabled={entryBusy} onClick={()=>deleteDepartmentStatement('incoming',x)}><Trash2/></button></>}</div></td>
      </tr>})}
     </tbody></table></div>
    </article>;
 const taamiyaConsumption=calculateTaamiyaBalance(manufacturingReportRows).consumed;
 const taamiyaBalance={produced:reportProduction,consumed:taamiyaConsumption,balance:reportProduction-taamiyaConsumption};
 const taamiyaReconciliation=<article className="stocktake-report-card"><div className="stocktake-report-card-head"><div><small>الإنتاج والاستهلاك — بالحبة</small><h3>إنتاج الطعمية واستهلاك الفلافل</h3></div></div><p>الناتج النظري من دال وحمص مستخدمين في الإنتاج حسب النموذج المعتمد. استهلاك المبيعات يُحتسب بالحبة الجاهزة فقط، والمتبقي رصيد إنتاج وليس عجزاً أو زيادة.</p><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>ناتج الطعمية النظري</th><th>استهلاك الفلافل النظري</th><th>المتبقي النظري</th></tr></thead><tbody><tr><td>{taamiyaBalance.produced.toLocaleString('en-US')} حبة</td><td>{taamiyaBalance.consumed.toLocaleString('en-US',{maximumFractionDigits:3})} حبة</td><td>{taamiyaBalance.balance.toLocaleString('en-US',{maximumFractionDigits:3})} حبة</td></tr></tbody></table></div></article>;
 const visibleManufacturingReportRows=manufacturingReportRows.filter(x=>!(isFalafelDepartment(x.department)&&isFalafelTransferredMaterial(x.name))&&!(x.department!=='الخبز'&&isArabicBread(x.name))&&manufacturingReportRowVisible(x,reportStatus));
 const reportScope=reportMovements.filter(x=>!manufacturingReportDepartment||departmentReportName(x.source_department)===manufacturingReportDepartment||departmentReportName(x.target_department)===manufacturingReportDepartment);
 const reportFilters=<><p className="hint">الخلطات والمواد المصنّعة تُحسب بناتجها الجاهز فقط، ولا تدخل في العجز والزيادة. المواد المشتركة مع الإنتاج تظهر دون فرق إلى أن يُفصل صرفها.</p><div className="stocktake-filters"><label>القسم<select aria-label="القسم" value={manufacturingReportDepartment} onChange={e=>{ManufacturingReportDepartment(e.target.value);View(e.target.value?'manufacturing-report-dept':'manufacturing-reports')}}><option value="">كل الأقسام</option>{manufacturingDepartments.map(d=><option key={d}>{d}</option>)}</select></label><label>حالة المطابقة<select aria-label="حالة المطابقة" value={reportStatus} onChange={e=>ReportStatus(e.target.value)}><option value="all">الكل</option><option value="matched">الأصناف المطابقة</option><option value="deficit">أصناف العجز</option><option value="surplus">أصناف الزيادة</option></select></label></div></>;
 const departmentReportRows=visibleManufacturingReportRows.filter(x=>x.department===manufacturingReportDepartment);
 const warehouseIssuedRows=manufacturingReportRows.filter(x=>Number(x.warehouseIssued||0)>0&&(!manufacturingReportDepartment||x.department===manufacturingReportDepartment));
 const warehouseIssuedStatement=warehouseIssuedRows.length>0&&<article className="stocktake-report-card"><div className="stocktake-report-card-head"><h3>بيان المصروف المخزني الواصل</h3><span>{periodLabel(manufacturingReportPeriod)}</span></div><p>الكميات الواصلة من الأوامر المعتمدة قبل خصم المتبقي؛ تظهر فور الاعتماد دون اعتبارها استهلاكاً فعلياً قبل تسجيل المتبقي.</p><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>القسم</th><th>المادة الأولية</th><th>الكمية الواصلة</th></tr></thead><tbody>{warehouseIssuedRows.map(x=><tr key={x.department+'|'+x.name+'|'+x.unit}><td>{x.department}</td><td>{x.displayName||x.name}</td><td>{Number(x.warehouseIssued).toLocaleString('en-US',{maximumFractionDigits:3})} {x.unit}</td></tr>)}</tbody></table></div></article>;

 const addonsSalesStatement=<AddonSalesStatement key={periodLabel(manufacturingReportPeriod)} rows={reportAddonSales} period={manufacturingReportPeriod} profile={profile} busy={entryBusy||manufacturingReportBusy} setBusy={EntryBusy} onChanged={async notice=>{await loadManufacturingDailyReport(manufacturingReportPeriod);if(isAddonsDepartment(manufacturingDepartment))await refreshDepartmentStatements();Message(notice)}}/>;

 const breadBagRows=manufacturingReportRows.filter(x=>x.name==='خبز عيش'&&x.unit==='كيس');
 const breadTotal=breadBagRows.find(x=>x.department==='الخبز')||{expected:0,received:0};
 const breadSectionNames=breadConsumptionDepartments.filter(d=>d!=='الخبز'&&d!=='الشاورما');
 const breadSections=breadSectionNames.map(department=>{const row=breadBagRows.find(x=>x.department===department);return {department,expected:row?.expected||0,received:department==='البروست'?(row?.expected||0):(row?.received||0),equivalents:department==='البروست'?[]:(row?.equivalents||[])}});
 const breadSectionExpected=breadSections.reduce((total,x)=>total+x.expected,0);
 const breadDirectExpected=Math.max(0,breadTotal.expected-breadSectionExpected);
 const formatBread=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:3});
 const breadBreakdown=<article className="stocktake-report-card"><div className="stocktake-report-card-head"><div><small>خبز العيش — الوحدة: كيس (5 أرغفة)</small><h3>استهلاك خبز العيش حسب القسم</h3></div></div>
 <p>الاستهلاك النظري للخبز يقتصر على مبيعات الفلافل والبروست وقسم الخبز حسب معيار الوصفة. الكمية الواصلة ليست استهلاكاً فعلياً مقاساً.</p>
 <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>القسم</th><th>الاستهلاك النظري (كيس)</th><th>الكمية الواصلة (كيس)</th><th>الفرق (كيس)</th><th>الفارق بما يعادل المبيعات</th></tr></thead><tbody>
 {breadSections.map(x=><tr key={x.department} className={isFalafelDepartment(x.department)?undefined:manufacturingVarianceRowClass(manufacturingVariance(x.expected,x.received))}><td>{x.department}</td><td>{formatBread(x.expected)}</td><td>{isFalafelDepartment(x.department)?'—':formatBread(x.received)}</td><td>{isFalafelDepartment(x.department)?'—':<VarianceQuantity value={manufacturingVariance(x.expected,x.received)} unit=""/>}</td><td>{isFalafelDepartment(x.department)?'—':<SalesEquivalentCell row={x}/>}</td></tr>)}
 <tr><td>مجموع الأقسام</td><td>{formatBread(breadSectionExpected)}</td><td>—</td><td>—</td><td>—</td></tr>
 <tr><td>مبيعات قسم الخبز المباشرة</td><td>{formatBread(breadDirectExpected)}</td><td>—</td><td>—</td><td>—</td></tr>
 <tr><td><b>إجمالي الاستهلاك النظري للخبز</b></td><td><b>{formatBread(breadTotal.expected)}</b></td><td>—</td><td>—</td><td>—</td></tr>
 </tbody></table></div></article>;

 const arabicBreadRows=manufacturingReportRows.filter(x=>isArabicBread(x.name)&&x.department==='الخبز');
 const arabicBreadBreakdown=<article className="stocktake-report-card"><div className="stocktake-report-card-head"><h3>بيان حركة الخبز العربي</h3></div><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>الوحدة</th><th>الكمية الواصلة لقسم الخبز</th><th>استهلاك الشاورما</th><th>إجمالي الاستهلاك النظري</th><th>المتبقي النظري</th></tr></thead><tbody>{arabicBreadRows.map(x=><tr key={x.unit}><td>{x.unit}</td><td>{formatBread(x.received)}</td><td>{formatBread(manufacturingReportRows.filter(y=>y.department==='الشاورما'&&isArabicBread(y.name)&&y.unit===x.unit).reduce((n,y)=>n+y.expected,0))}</td><td>{formatBread(x.expected)}</td><td>{formatBread(x.received-x.expected)}</td></tr>)}</tbody></table></div>{!arabicBreadRows.length&&<p>لا توجد حركة للخبز العربي خلال الفترة.</p>}</article>;
 return <div className="stocktake-page">
  <div className="page-title"><div><small>إدارة المخزون والمتابعة</small><h1>{reportOnly?'تقارير التصنيع':'إدارة التصنيع'}</h1><p>إدارة نماذج التصنيع ومتابعة المبيعات والكميات المرحلة تلقائياً من إدارة المخزون.</p></div>{permissions.view&&<button className="soft" onClick={refresh}><RefreshCw/> تحديث</button>}</div>
  {reportOnly&&['manufacturing-reports','manufacturing-report-dept'].includes(view)&&<button className="soft" onClick={closeManufacturingReport}>العودة إلى قائمة تقارير التصنيع</button>}
  {view==='home'&&!reportOnly&&<div className="modules stocktake-menu">
   <button className="module" onClick={()=>{ManufacturingReportPeriod(manufacturingMenuPeriodRef.current);ManufacturingReportLoaded(false);ManufacturingReportDepartment('');View('manufacturing-report-menu')}}><span className="module-icon orange"><ChartNoAxesCombined/></span><span className="module-text"><b>تقارير التصنيع</b><small>تقارير يومية مفصلة لكل قسم والتقرير العام</small></span><ChevronLeft/></button>
   {permissions.create&&<button className="module" onClick={()=>{View('manufacturing');Message('')}}><span className="module-icon green"><Boxes/></span><span className="module-text"><b>نماذج التصنيع</b><small>نماذج إدخال وحفظ التصنيع لكل قسم</small></span><ChevronLeft/></button>}
   <button className="module" onClick={()=>{View('department-transfers');Message('')}}><span className="module-icon green"><RefreshCw/></span><span className="module-text"><b>التحويل بين الأقسام</b><small>تحويل الأصناف من قسم إلى قسم</small></span><ChevronLeft/></button>
  </div>}
  {view==='department-transfers'&&<DepartmentMovements key="transfer" profile={profile} kind="transfer" departments={manufacturingDepartments} initialPeriod={manufacturingMenuPeriod} canCreate={permissions.create} canDelete={manager||permissions.deleteOwn}/>}
  {view==='department-movements'&&<DepartmentMovements key={manufacturingDepartment+'-'+movementKind} profile={profile} kind={movementKind} department={manufacturingDepartment} departments={manufacturingDepartments} rawItems={departmentMaterials} finishedItems={manufacturingRecipes} initialPeriod={departmentPeriod} canCreate={permissions.create} canDelete={manager||permissions.deleteOwn}/>}
  {message&&<div className="alert stocktake-message">{message}</div>}
  {view==='home'&&<div className="empty-state"><ClipboardList/><b>اختر إحدى الأيقونات للمتابعة</b><span>{permissions.create||permissions.view?'يمكنك إدارة نماذج التصنيع والكميات لكل قسم.':'لا توجد لديك صلاحيات لهذا القسم.'}</span></div>}
  {view==='manufacturing-report-menu'&&<section className="stocktake-list">
   <div className="stocktake-form-head"><div><small>إدارة التصنيع / تقارير التصنيع</small><h2>اختر التقرير المطلوب</h2><p>تقارير يومية مفصلة حسب القسم أو تقرير عام يجمع جميع الأقسام.</p></div></div>
   <ManufacturingPeriodFilter period={manufacturingMenuPeriod} onChange={selectManufacturingMenuPeriod}/>
   <div className="modules stocktake-menu">
    <button className="module" disabled={!manufacturingPeriodBounds(manufacturingMenuPeriod).valid} onClick={()=>openManufacturingReport()}><span className="module-icon orange"><ChartNoAxesCombined/></span><span className="module-text"><b>التقرير العام لليوم</b><small>تقرير كامل مفصل ومقسم حسب جميع الأقسام</small></span><ChevronLeft/></button>
    {manufacturingDepartments.map((department,i)=><button className="module" key={department} disabled={!manufacturingPeriodBounds(manufacturingMenuPeriod).valid} onClick={()=>openManufacturingReport(department)}><span className={'module-icon '+(['red','orange','green','blue','gold'][i%5])}><Boxes/></span><span className="module-text"><b>تقرير {department}</b><small>كل تفاصيل التصنيع والمواد الخاصة بالقسم</small></span><ChevronLeft/></button>)}
   </div>
  </section>}
  {view==='manufacturing-report-dept'&&<section className="stocktake-list">
   <div className="stocktake-form-head"><div><small>تقارير التصنيع / {manufacturingReportDepartment}</small><h2>التقرير التفصيلي للقسم</h2><p>تفاصيل المبيعات والاستهلاك النظري والكميات الواصلة والفروقات. الكمية الفعلية = رصيد أول اليوم + المصروف الجديد + التحويل الوارد − التحويل الصادر − المتبقي. الفرق = الاستهلاك المعياري + التالف والصرف المسجل بمعادل المواد − الكمية الفعلية. التحويل بين الأقسام لا يعتبر مبيعات. السالب عجز والموجب زيادة. معادل المبيعات نظري لكل صنف ولا تُجمع البدائل.</p></div></div>
   <ManufacturingPeriodFilter period={manufacturingReportPeriod} disabled={entryBusy} onChange={p=>{ManufacturingReportPeriod(p);rememberManufacturingMenuPeriod(p);loadManufacturingDailyReport(p)}}><button type="button" className="soft" disabled={entryBusy||manufacturingReportBusy||!manufacturingPeriodBounds(manufacturingReportPeriod).valid} onClick={()=>loadManufacturingDailyReport()}><RefreshCw/> تحديث التقرير</button></ManufacturingPeriodFilter>
   {reportFilters}
   {manufacturingReportBusy?<div className="empty-state">جارٍ إعداد التقرير…</div>:manufacturingReportLoaded?<>
    {missingModelNames.filter(x=>x.department===manufacturingReportDepartment).length>0&&<p className="alert">مبيعات دون نموذج معتمد: {missingModelNames.filter(x=>x.department===manufacturingReportDepartment).map(x=>x.name).join('، ')}</p>}
    {manufacturingReportDepartment==='الخبز'?<div className="stocktake-report-grid"><article className="stocktake-report-card"><small>الاستهلاك النظري لخبز العيش</small><h3>{formatBread(breadTotal.expected)} كيس</h3></article><article className="stocktake-report-card"><small>الكمية الواصلة إلى قسم الخبز</small><h3>{formatBread(breadTotal.received)} كيس</h3></article><article className="stocktake-report-card"><small>الفرق</small><h3><VarianceQuantity value={manufacturingVariance(breadTotal.expected,breadTotal.received)} unit="كيس"/></h3></article></div>:null}
    <div className="stocktake-report-grid"><ManufacturingVarianceCards rows={departmentReportRows}/></div>{warehouseIssuedStatement}{reportScope.length>0&&<MovementStatement rows={reportScope} title="بيان التالف والصرف والتحويلات خلال الفترة"/>}
    {reportStatus==='all'&&manufacturingReportDepartment==='الخبز'&&breadBreakdown}
    {reportStatus==='all'&&manufacturingReportDepartment==='الخبز'&&arabicBreadBreakdown}
    {reportStatus==='all'&&['الطعميه','الفلافل'].includes(manufacturingReportDepartment)&&taamiyaReconciliation}
    {reportStatus==='all'&&isAddonsDepartment(manufacturingReportDepartment)&&addonsSalesStatement}
    <div className="stocktake-report-card"><div className="stocktake-report-card-head"><h3>{manufacturingReportDepartment}</h3><span>{periodLabel(manufacturingReportPeriod)}</span></div><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>المادة</th><th>الاستهلاك النظري حسب المبيعات</th><th>تالف / صرف مسجل (معادل المواد)</th><th>الاستهلاك الفعلي بعد خصم المتبقي</th><th>الفرق</th><th>الفارق بما يعادل المبيعات</th><th>الحالة</th></tr></thead><tbody>{visibleManufacturingReportRows.filter(x=>x.department===manufacturingReportDepartment).map((x,i)=><tr key={manufacturingReportDepartment+'-'+x.name+'-'+i} className={x.review||x.varianceExempt?'manufacturing-variance-row':manufacturingVarianceRowClass(x.difference)}><td>{x.displayName||x.name}</td><td>{x.expected.toLocaleString('en-US',{maximumFractionDigits:3})} {x.unit}</td><td>{Number(x.documented||0).toLocaleString('en-US',{maximumFractionDigits:3})} {x.unit}</td><td>{x.review||x.varianceExempt&&!x.hasActual?'—':x.received.toLocaleString('en-US',{maximumFractionDigits:3})+' '+x.unit}</td><td>{x.review||x.varianceExempt?'—':<VarianceQuantity value={x.difference} unit={x.unit}/>}</td><td>{x.review||x.varianceExempt?'—':<SalesEquivalentCell row={x}/>}</td><td>{x.varianceExempt?productionReportStatus(x):x.review?<><b>يحتاج مراجعة</b><small style={{display:'block'}}>{x.reviewNotes.join('؛ ')}</small></>:varianceStatus(x.difference)}</td></tr>)}</tbody></table></div></div>
    {!isAddonsDepartment(manufacturingReportDepartment)&&!visibleManufacturingReportRows.some(x=>x.department===manufacturingReportDepartment)&&<div className="empty-state"><ClipboardList/><b>لا توجد بيانات لهذا القسم في الفترة المحددة</b></div>}
   </>:<div className="empty-state">اختر الفترة لإعداد التقرير.</div>}
  </section>}
  {view==='manufacturing-reports'&&<section className="stocktake-list">
   <div className="stocktake-form-head"><div><small>إدارة التصنيع / تقارير التصنيع</small><h2>تقرير الأقسام حسب الفترة</h2><p>مقارنة الاستهلاك النظري مع الكميات الواصلة. الكمية الفعلية = رصيد أول اليوم + المصروف الجديد + التحويل الوارد − التحويل الصادر − المتبقي. الفرق = الاستهلاك المعياري + التالف والصرف المسجل بمعادل المواد − الكمية الفعلية. التحويل بين الأقسام لا يعتبر مبيعات. السالب عجز والموجب زيادة. معادل المبيعات نظري لكل صنف ولا تُجمع البدائل.</p></div></div>
   <ManufacturingPeriodFilter period={manufacturingReportPeriod} disabled={entryBusy} onChange={p=>{ManufacturingReportPeriod(p);rememberManufacturingMenuPeriod(p);loadManufacturingDailyReport(p)}}><button type="button" className="soft" disabled={entryBusy||manufacturingReportBusy||!manufacturingPeriodBounds(manufacturingReportPeriod).valid} onClick={()=>loadManufacturingDailyReport()}><RefreshCw/> تحديث التقرير</button></ManufacturingPeriodFilter>
   {reportFilters}
   {manufacturingReportBusy?<div className="empty-state">جارٍ إعداد تقرير التصنيع…</div>:manufacturingReportLoaded?<>
    {missingModelNames.length>0&&<p className="alert">مبيعات دون نموذج معتمد؛ تحتاج مراجعة: {missingModelNames.map(x=>x.department+' / '+x.name).join('، ')}</p>}
    <div className="stocktake-report-grid">
     <article className="stocktake-report-card"><small>عدد الأقسام</small><h3>{new Set([...visibleManufacturingReportRows.map(x=>x.department),...(reportAddonSales.length?[ADDONS_DEPARTMENT]:[])]).size}</h3></article>
     <ManufacturingVarianceCards rows={visibleManufacturingReportRows}/>
    </div>{warehouseIssuedStatement}
    {reportScope.length>0&&<MovementStatement rows={reportScope} title="بيان التالف والصرف والتحويلات خلال الفترة"/>}
    {reportStatus==='all'&&taamiyaReconciliation}
    {reportStatus==='all'&&reportAddonSales.length>0&&addonsSalesStatement}
    {[...new Set(visibleManufacturingReportRows.map(x=>x.department))].map(department=><article className="stocktake-report-card" key={department}>
     <div className="stocktake-report-card-head"><div><small>تقرير القسم</small><h3>{department||'قسم غير محدد'}</h3></div><span>{visibleManufacturingReportRows.filter(x=>x.department===department).length} مواد</span></div>
     <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>المادة</th><th>الاستهلاك النظري حسب المبيعات</th><th>تالف / صرف مسجل (معادل المواد)</th><th>الاستهلاك الفعلي بعد خصم المتبقي</th><th>الفرق</th><th>الفارق بما يعادل المبيعات</th><th>الحالة</th></tr></thead><tbody>{visibleManufacturingReportRows.filter(x=>x.department===department).map((x,i)=><tr key={department+'-'+x.name+'-'+i} className={x.review||x.varianceExempt?'manufacturing-variance-row':manufacturingVarianceRowClass(x.difference)}><td>{x.displayName||x.name}</td><td>{x.expected.toLocaleString('en-US',{maximumFractionDigits:3})} {x.unit}</td><td>{Number(x.documented||0).toLocaleString('en-US',{maximumFractionDigits:3})} {x.unit}</td><td>{x.review||x.varianceExempt&&!x.hasActual?'—':x.received.toLocaleString('en-US',{maximumFractionDigits:3})+' '+x.unit}</td><td>{x.review||x.varianceExempt?'—':<VarianceQuantity value={x.difference} unit={x.unit}/>}</td><td>{x.review||x.varianceExempt?'—':<SalesEquivalentCell row={x}/>}</td><td>{x.varianceExempt?productionReportStatus(x):x.review?<><b>يحتاج مراجعة</b><small style={{display:'block'}}>{x.reviewNotes.join('؛ ')}</small></>:varianceStatus(x.difference)}</td></tr>)}</tbody></table></div>
    </article>)}
    {!visibleManufacturingReportRows.length&&!reportAddonSales.length&&<div className="empty-state"><ClipboardList/><b>لا توجد بيانات في الفترة المحددة</b><span>سيظهر التقرير تلقائياً بعد تسجيل الكميات الواصلة والمبيعات ووجود معايير تصنيع للأصناف.</span></div>}
   </>:<div className="empty-state">اختر الفترة لإعداد التقرير.</div>}
  </section>}
  {view==='manufacturing'&&<section className="stocktake-list"><div className="stocktake-form-head"><div><small>نماذج التصنيع</small><h2>اختر القسم</h2></div></div><ManufacturingPeriodFilter period={manufacturingMenuPeriod} onChange={selectManufacturingMenuPeriod} disabled={busy||entryBusy}/><div className="modules stocktake-menu">{manufacturingDepartments.map((department,i)=><button className="module" key={department} disabled={busy||!manufacturingPeriodBounds(manufacturingMenuPeriod).valid} onClick={()=>loadManufacturingDepartment(department,manufacturingMenuPeriod)}><span className={'module-icon '+(['red','orange','green','blue','gold'][i%5])}><Boxes/></span><span className="module-text"><b>{department}</b><small>معايير الإنتاج وعمليات التصنيع</small></span><ChevronLeft/></button>)}<button className="module" disabled={busy||!manufacturingPeriodBounds(manufacturingMenuPeriod).valid} onClick={openChickenWarehouse}><span className="module-icon gold"><WarehouseMark/></span><span className="module-text"><b>قسم المخزون</b><small>مطابقة الدجاج وصدور الدجاج والجبن المالح والخبز العيش</small></span><ChevronLeft/></button></div></section>}

  {view==='chicken-warehouse'&&<section className="stocktake-list">
   <div className="stocktake-form-head"><div><small>إدارة التصنيع / قسم المخزون</small><h2>مطابقة المخزون</h2><p>مطابقة الوارد مع المصروف الجديد للأقسام والمتبقي. الرصيد التلقائي مستمد من آخر رصيد وحركة محفوظة.</p></div></div>
   <ManufacturingPeriodFilter period={chickenPeriod} onChange={changeChickenPeriod} disabled={chickenBusy}><button type="button" className="soft" disabled={chickenBusy||!manufacturingPeriodBounds(chickenPeriod).valid} onClick={()=>changeChickenPeriod(chickenPeriod)}><RefreshCw/> تحديث</button></ManufacturingPeriodFilter>
   {chickenPeriod.mode==='day'&&chickenPeriod.day?<><div className="stocktake-report-grid">{warehouseDaily.map(item=>{const draft=warehouseDraft[item.key]||{},opening=item.automaticPurchases?item.opening:(draft.opening!==''&&draft.opening!=null?Number(draft.opening):item.automaticOpening),purchases=item.automaticPurchases?item.purchases:Number(draft.purchases||0),closing=item.seed??(opening==null?null:opening+purchases-item.issued);return <article key={item.key} className="stocktake-report-card"><h3>مطابقة {item.name} ({item.unit})</h3><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>البيان</th><th>الكمية ({item.unit})</th></tr></thead><tbody>
    <tr><td>الكمية المتبقية من أمس</td><td>{item.automaticPurchases?<>{warehouseFmt(item.opening)}<small>ترحيل تلقائي من رصيد الجرد</small></>:<><input type="number" min="0" step="0.001" value={draft.opening??''} placeholder={item.automaticOpening==null?'أدخل رصيداً افتتاحياً':String(item.automaticOpening)} onChange={e=>WarehouseDraft(old=>({...old,[item.key]:{...old[item.key],opening:e.target.value}}))}/><small>{draft.opening===''?'ترحيل تلقائي':'رصيد يدوي'} {draft.opening!==''&&<button type="button" className="soft" onClick={()=>WarehouseDraft(old=>({...old,[item.key]:{...old[item.key],opening:''}}))}>استعادة الترحيل</button>}</small></>}</td></tr>
    <tr><td>مشتريات اليوم</td><td>{item.automaticPurchases?<>{warehouseFmt(item.purchases)}<small>من فواتير الشراء تلقائياً</small></>:<input type="number" min="0" step="0.001" value={draft.purchases??''} onChange={e=>WarehouseDraft(old=>({...old,[item.key]:{...old[item.key],purchases:e.target.value}}))}/>}</td></tr>
    {Object.entries(item.outgoing).map(([dept,qty])=><tr key={dept}><td>المصروف إلى {departmentReportName(dept)}</td><td>{warehouseFmt(qty)}</td></tr>)}
    <tr><td>إجمالي المصروف</td><td>{warehouseFmt(item.issued)}</td></tr>
    {item.seed!=null&&<tr><td>رصيد الجرد في نهاية اليوم</td><td>{warehouseFmt(item.seed)}</td></tr>}
    <tr><td><b>الكمية المتبقية اليوم في المخزون</b></td><td><b>{warehouseFmt(closing)}</b></td></tr>
    </tbody></table></div></article>})}</div>{warehouseDaily.length>0&&<div className="stocktake-actions"><button type="button" className="primary" disabled={chickenBusy} onClick={saveChickenReconciliation}>{chickenBusy?'جارٍ الحفظ…':'حفظ وارد المخزون'}</button></div>}</>:<article className="stocktake-report-card"><h3>مطابقة المخزون خلال الفترة</h3><p>رصيد نهاية كل يوم مستقل؛ لا نجمع الأرصدة اليومية.</p><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>الصنف</th><th>الوحدة</th><th>رصيد بداية اليوم</th><th>المشتريات</th><th>المصروف</th><th>المتبقي نهاية اليوم</th></tr></thead><tbody>{chickenHistory.flatMap(x=>x.items.map(y=><tr key={x.date+'|'+y.key}><td>{x.date}</td><td>{y.name}</td><td>{y.unit}</td><td>{warehouseFmt(y.opening)}</td><td>{warehouseFmt(y.purchases)}</td><td>{warehouseFmt(y.issued)}</td><td>{warehouseFmt(y.closing)}</td></tr>))}</tbody></table></div></article>}
   {carryStatement(warehouseCarry,true)}
   {chickenMessage&&<div className="alert stocktake-message">{chickenMessage}</div>}
  </section>}
  {view==='manufacturing-dept'&&<section className="stocktake-list">
   <div className="stocktake-form-head"><div><small>إدارة التصنيع / {manufacturingDepartment}</small><h2>{manufacturingDepartment}</h2><p>تُرحّل الكميات الواصلة تلقائياً من أوامر الصرف في إدارة المخزون.</p></div></div>
   <div className="modules stocktake-menu">

    <button className="module" onClick={()=>{MovementKind('damage');View('department-movements')}}><span className="module-icon red"><Trash2/></span><span className="module-text"><b>أصناف تالفة في القسم</b><small>تسجيل توالف المواد الأولية والأصناف المنتجة</small></span><ChevronLeft/></button>
    <button className="module" onClick={()=>{MovementKind('unbilled');View('department-movements')}}><span className="module-icon orange"><PackageOpen/></span><span className="module-text"><b>أصناف صرفت من القسم بدون فواتير</b><small>تسجيل الصرف غير المرتبط بالمبيعات</small></span><ChevronLeft/></button>
    {remainingDepartments.includes(manufacturingDepartment)&&<button className="module" onClick={()=>{EntryTableOpen(false);EntryKind('remaining');EntryDate(manufacturingEntryDate(departmentPeriod));EntryRows([{item_name:'',quantity:''}]);entryAutoSaved.current.clear();EntryPaste('');EntryPasteOpen(false);View('department-entry')}}><span className="module-icon green"><PackageCheck/></span><span className="module-text"><b>الكمية المتبقية</b><small>تسجيل المتبقي ويحتسب ضمن الإنتاج</small></span><ChevronLeft/></button>}
    {['الرز الأبيض','المشكلات والملوخية'].includes(manufacturingDepartment)&&<button className="module" onClick={()=>{EntryTableOpen(false);EntryKind('tourism');EntryDate(manufacturingEntryDate(departmentPeriod));EntryRows([{item_name:'',quantity:''}]);EntryPaste('');EntryPasteOpen(false);View('department-entry')}}><span className="module-icon orange"><ClipboardList/></span><span className="module-text"><b>الكميات السياحية</b><small>تسجيل الكميات السياحية وتحتسب ضمن الإنتاج</small></span><ChevronLeft/></button>}
   </div>
   {manager&&!isColdDrinksDepartment(manufacturingDepartment)&&<div className="stocktake-actions"><button type="button" className="soft" onClick={()=>View('recipe-editor')}><Pencil/> نماذج التصنيع المعتمدة</button></div>}
   <ManufacturingPeriodFilter period={departmentPeriod} onChange={changeDepartmentPeriod}><button type="button" className="soft" disabled={!manufacturingPeriodBounds(departmentPeriod).valid} style={{flex:'0 1 auto',width:'auto',minHeight:44}} onClick={()=>openManufacturingReport(manufacturingDepartment,'manufacturing-dept',departmentPeriod)}><ChartNoAxesCombined/> تقرير قسم {manufacturingDepartment}</button></ManufacturingPeriodFilter>
   {departmentPeriod.mode!=='day'&&<p className="hint">لإضافة كمية جديدة اختر يومًا محددًا أو افتح نموذج الإدخال. يمكن تعديل السجلات الموجودة بتاريخها الأصلي.</p>}
   <div className="stocktake-report-grid">
    {incomingStatement}
    {!isAddonsDepartment(manufacturingDepartment)&&carryStatement(departmentCarry)}
    <article className="stocktake-report-card">
     <div className="stocktake-report-card-head"><div><small>بيان كميات المبيعات المنسوخة من النظام</small><h3>{departmentSales.length} صنف</h3></div><b>{departmentSales.reduce((n,x)=>n+Number(x.quantity||0),0).toLocaleString('en-US')}</b></div>
     <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>الصنف</th><th>الكمية</th><th>الوحدة</th></tr></thead><tbody>{departmentSales.map(x=><tr key={x.id}><td>{x.sale_date}</td><td>{x.product_name}</td><td>{Number(x.quantity).toLocaleString('en-US')}</td><td>{x.unit||'—'}</td></tr>)}</tbody></table></div>
    </article>
    <article className="stocktake-report-card">
     <div className="stocktake-report-card-head"><div><small>مبيعات التوصيل والتغذية — تلقائياً</small><h3>{departmentInvoiceSales.length} سطر فاتورة</h3></div></div>
     <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>المصدر</th><th>الصنف</th><th>الكمية المعيارية</th><th>الوحدة</th></tr></thead><tbody>{departmentInvoiceSales.map(x=><tr key={x.id}><td>{x.sale_date}</td><td>{x.invoice_type==='nutrition'?'التغذية':'التوصيل'}</td><td>{x.product_name}{x.invoice_unmatched?' — يحتاج مطابقة معيار':''}</td><td>{Number(x.quantity).toLocaleString('en-US')}</td><td>{x.unit||'—'}</td></tr>)}</tbody></table>{!departmentInvoiceSales.length&&<p>لا توجد فواتير لهذا القسم في الفترة.</p>}</div>
    </article>
    {remainingDepartments.includes(manufacturingDepartment)&&remainingStatement}
    {['الرز الأبيض','المشكلات والملوخية'].includes(manufacturingDepartment)&&tourismStatement}
   </div>
  </section>}
  {view==='department-entry'&&<section className="stocktake-list">
   <div className="stocktake-form-head"><div><small>{manufacturingDepartment} / {entryKind==='incoming'?'الكمية الواصلة للقسم':entryKind==='remaining'?'الكمية المتبقية':entryKind==='tourism'?'الكميات السياحية':'كمية المبيعات'}</small><h2>{entryKind==='incoming'?'الكمية الواصلة للقسم':entryKind==='remaining'?'الكمية المتبقية':entryKind==='tourism'?'الكميات السياحية':'كمية المبيعات'}</h2></div></div>
   <div className="stocktake-filters"><label>تاريخ الإدخال<input type="date" value={entryDate} disabled={entryBusy} onChange={e=>{EntryDate(e.target.value);entryAutoSaved.current.clear();EntryTableOpen(false);EntryRows([]);if(departmentPeriod.mode==='day'&&e.target.value)changeDepartmentPeriod({...departmentPeriod,day:e.target.value},false)}}/></label><label>القسم<input value={manufacturingDepartment} readOnly/></label></div>
   {!entryTableOpen&&!entryPasteOpen&&<div className="stocktake-actions"><button type="button" className="primary" onClick={()=>{EntryRows((entryKind==='incoming'?departmentMaterials:manufacturingRecipes).map(item=>{const name=entryKind==='incoming'?item.item_name:item.product_name,existing=existingStatement(entryKind,name,entryDate);return {item_name:name,quantity:existing?String(entryKind==='incoming'?grossQuantity(existing):existing.quantity):'',remaining:existing&&entryKind==='incoming'?String(existing.remaining_quantity||0):'',unit:existing&&entryKind==='incoming'?existing.unit:item.unit}}));entryAutoSaved.current.clear();EntryTableOpen(true);Message('')}}><Plus/> {entryKind==='sales'?'إنشاء كمية جديدة بالإدخال':'إنشاء كمية جديدة'}</button>{entryKind==='sales'&&permissions.create&&<button type="button" className="primary" onClick={()=>{EntryPasteOpen(true);Message('')}}><ClipboardList/> إنشاء كمية جديدة بالنسخ واللصق</button>}</div>}
   {entryKind==='sales'&&['المضغوط','الشوايه','الشواية'].includes(manufacturingDepartment)&&<p className="auto-note">معيار الدجاج للحبة الكاملة: الربع 0.25، النصف 0.5، ثلاثة أرباع 0.75. أدخل عدد الوحدات المباعة كما هو؛ يحسب النظام الاستهلاك تلقائياً.</p>}
   {entryKind==='sales'&&entryPasteOpen&&<SalesPasteEntry profile={profile} department={manufacturingDepartment} departments={manufacturingDepartments} date={entryDate} busy={entryBusy} setBusy={EntryBusy} onSaved={()=>refreshDepartmentStatements()}/>} 
   {entryTableOpen&&<div className="stocktake-form">
    <h3>{entryKind==='remaining'?'بيان الكميات المتبقية':entryKind==='tourism'?'بيان الكميات السياحية':'بيان أصناف القسم'} — أدخل الكميات فقط</h3>
    <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>الصنف</th>{entryKind==='incoming'?<><th>الكمية المصروفة اليوم</th><th>الكمية المتبقية اليوم</th><th>صافي كمية اليوم</th></>:<th>الكمية</th>}<th>الوحدة</th>{entryKind==='incoming'&&<th>حفظ</th>}</tr></thead><tbody>
     {entryRows.map((row,i)=>{const source=entryKind==='incoming'?departmentMaterials:manufacturingRecipes;const chosen=source.find(x=>(entryKind==='incoming'?x.item_name:x.product_name)===row.item_name);return <tr key={i}>
      <td>{entryKind==='incoming'?modelMaterialName(manufacturingDepartment,row.item_name,chosen?.inventory_item_code):row.item_name}</td>
      <td><input type="number" min={entryKind==='incoming'?'0':'0.001'} step="0.001" value={row.quantity} placeholder="أدخل الكمية" onChange={e=>{entryAutoSaved.current.delete([entryKind,entryDate,manufacturingDepartment,i].join('|'));EntryRows(old=>old.map((x,j)=>j===i?{...x,quantity:e.target.value}:x))}} onBlur={()=>{if(entryKind!=='incoming'&&!entryBusy&&row.quantity!==''&&Number(row.quantity)>0)autoSaveDepartmentEntry(row,i)}}/></td>
      {entryKind==='incoming'&&<><td><input type="number" min="0" step="0.001" placeholder="المتبقي" value={row.remaining??''} onChange={e=>{entryAutoSaved.current.delete([entryKind,entryDate,manufacturingDepartment,i].join('|'));EntryRows(old=>old.map((x,j)=>j===i?{...x,remaining:e.target.value}:x))}}/></td><td>{warehouseFmt(issueQuantities(row.quantity,row.remaining)?.issued_quantity)}</td></>}
      <td>{chosen?(entryKind==='incoming'?(row.unit||chosen.unit):chosen.output_unit)||'—':'—'}</td>
      {entryKind==='incoming'&&<td><button type="button" className="soft" disabled={entryBusy||!issueQuantities(row.quantity,row.remaining)} onClick={()=>autoSaveDepartmentEntry(row,i)}>حفظ</button></td>}
     </tr>})}
    </tbody></table></div>
    {!entryRows.length&&<div className="empty-state"><ClipboardList/><b>لا توجد أصناف محفوظة لهذا القسم</b><span>أضف مواد القسم أو معايير أصناف المبيعات أولاً.</span></div>}
    <div className="auto-note">{entryKind==='incoming'?'يمكن حفظ المتبقي وحده وترك المصروف فارغاً أو صفراً. صافي الصرف الجديد لا يقل عن صفر، ويُرحّل المتبقي لليوم التالي.':'أدخل الكمية أمام كل صنف؛ يحفظ السطر عند مغادرة حقل الكمية.'}</div>
   </div>}
   <ManufacturingPeriodFilter period={departmentPeriod} disabled={entryBusy} onChange={p=>changeDepartmentPeriod(p,false)}/>
   {entryKind==='remaining'?remainingStatement:entryKind==='tourism'?tourismStatement:entryKind==='incoming'?<>{incomingStatement}{carryStatement(departmentCarry)}</>:isAddonsDepartment(manufacturingDepartment)?<AddonSalesStatement key={periodLabel(departmentPeriod)} heading="البيان المحفوظ للفترة" rows={departmentSales} period={departmentPeriod} profile={profile} busy={entryBusy} setBusy={EntryBusy} onChanged={async notice=>{await refreshDepartmentStatements();EntryTableOpen(false);EntryRows([]);entryAutoSaved.current.clear();Message(notice)}}/>:<article className="stocktake-report-card"><h3>البيان المحفوظ للفترة</h3><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>الصنف</th><th>الكمية</th><th>الوحدة</th></tr></thead><tbody>{(entryKind==='incoming'?departmentIncoming:entryKind==='tourism'?departmentTourism:departmentSales).map(x=><tr key={x.id}><td>{x.issue_date||x.sale_date}</td><td>{x.material_name||x.product_name}</td><td>{Number(x.issued_quantity??x.quantity).toLocaleString('en-US')}</td><td>{x.unit||'—'}</td></tr>)}</tbody></table></div></article>}
  </section>}
  {view==='recipe-editor'&&manager&&<ManufacturingFormReview key={manufacturingDepartment} department={manufacturingDepartment} profile={profile}/>}


  {view==='create'&&permissions.create&&<form className="stocktake-form" onSubmit={saveReport}>
   <div className="stocktake-form-head"><div><small>نموذج جرد الأقسام</small><h2>إنشاء تقرير جديد</h2></div><label>تاريخ التقرير<input type="date" required value={reportDate} onChange={e=>ReportDate(e.target.value)}/></label></div>
   <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>القسم</th><th>البيان</th><th>الملاحظات</th><th></th></tr></thead><tbody>{lines.map((line,i)=><tr key={i}><td><select disabled={!line.editing} value={line.department} onChange={e=>updateLine(i,'department',e.target.value)}><option value="">اختر القسم</option>{departments.map(d=><option key={d}>{d}</option>)}</select></td><td><input disabled={!line.editing} value={line.statement} onChange={e=>updateLine(i,'statement',e.target.value)} placeholder="اكتب البيان"/></td><td><input disabled={!line.editing} value={line.notes} onChange={e=>updateLine(i,'notes',e.target.value)} placeholder="الملاحظات"/></td><td><div className="stocktake-row-actions"><button type="button" className="icon-button" aria-label="تعديل السطر" title="تعديل" disabled={line.editing} onClick={()=>updateLine(i,'editing',true)}><Pencil/></button><button type="button" className="icon-button" aria-label="حفظ السطر" title="حفظ" disabled={!line.editing} onClick={()=>updateLine(i,'editing',false)}><Check/></button><button type="button" className="icon-button" aria-label="حذف السطر" title="حذف" onClick={()=>Lines(old=>old.filter((_,j)=>j!==i))}><Trash2/></button></div></td></tr>)}</tbody></table></div>
   <div className="stocktake-actions"><button type="button" className="soft" onClick={()=>Lines(old=>[...old,{department:old[old.length-1]?.department||'',statement:'',notes:'',editing:true}])}><Plus/> إضافة بيان للقسم</button><button className="primary" disabled={busy}>{busy?'جارٍ الحفظ…':'حفظ التقرير'}</button></div>
  </form>}
  {view==='list'&&permissions.view&&<section className="stocktake-list">
   <ManufacturingPeriodFilter period={legacyPeriod} onChange={p=>{LegacyPeriod(p);refresh(p)}}><label className="stocktake-search">بحث<input value={search} onChange={e=>SearchText(e.target.value)} placeholder="القسم أو البيان أو الملاحظات"/></label></ManufacturingPeriodFilter>
   {busy?<div className="empty-state">جارٍ تحميل التقارير…</div>:filtered.length?<div className="stocktake-report-grid">{filtered.map(report=><article className="stocktake-report-card" key={report.id}><div className="stocktake-report-card-head"><div><small>تقرير المطبخ</small><h3>{report.report_date}</h3></div><span>{report.lines.length} أسطر</span></div><p>أنشأه: {report.creator}</p><div className="stocktake-preview-lines">{report.lines.slice(0,3).map(line=><div key={line.id}><b>{line.department}</b><span>{line.statement}</span></div>)}</div><div className="stocktake-card-actions"><button className="soft" onClick={()=>Selected(report)}>عرض التفاصيل</button>{(manager||(report.created_by===profile.id&&permissions.deleteOwn))&&<button className="icon-button" aria-label="حذف التقرير" onClick={()=>deleteReport(report)}><Trash2/></button>}</div></article>)}</div>:<div className="empty-state"><ClipboardList/><b>لا توجد تقارير في الفترة المحددة</b><span>غيّر التاريخ أو أنشئ تقرير جرد جديداً.</span></div>}
  </section>}
  {selected&&<div className="stocktake-detail-backdrop" onClick={()=>Selected(null)}><section className="stocktake-detail" onClick={e=>e.stopPropagation()}><div className="stocktake-detail-head"><div><small>تفاصيل تقرير الجرد</small><h2>تقرير بتاريخ {selected.report_date}</h2><p>أنشأه: {selected.creator}</p></div><button className="icon-button" onClick={()=>Selected(null)}><CloseIcon/></button></div><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>القسم</th><th>البيان</th><th>الملاحظات</th></tr></thead><tbody>{selected.lines.map(line=><tr key={line.id}><td>{line.department}</td><td>{line.statement}</td><td>{line.notes||'—'}</td></tr>)}</tbody></table></div><button className="primary" onClick={()=>Selected(null)}>إغلاق</button></section></div>}
 </div>;
}

// Retain visited screens in the current signed-in workspace, including filters and drafts.
function RetainedPage({shown,children,screen}){
 const [visited,Visited]=useState(shown);
 if(shown&&!visited)Visited(true);
 if(!shown&&!visited)return null;
 return <div data-retained-screen={screen} hidden={!shown} style={{display:shown?'contents':'none'}} aria-hidden={!shown||undefined}>{children}</div>;
}
function App(){
const notificationActionRef=useRef(null),loadedProfileId=useRef(null);
const[session,S]=useState(null),[profile,P]=useState(null),[sectionPermissions,SetSectionPermissions]=useState([]),[loading,L]=useState(true),[username,E]=useState(()=>localStorage.getItem('romansiah_last_username')||''),[password,W]=useState(''),[showPassword,ShowPassword]=useState(false),[error,X]=useState(''),[busy,B]=useState(false),[page,T]=useState(()=>(localStorage.getItem('romansiah_page')==='consumption'?'home':localStorage.getItem('romansiah_page'))||'home'),[active,A]=useState(()=>localStorage.getItem('romansiah_active')||null),[rows,R]=useState([]),[query,Q]=useState(''),[modal,M]=useState(false),[editingViolation,EditingViolation]=useState(null),[toast,Z]=useState(''),[greeting,Greeting]=useState(''),[form,F]=useState({subject:'',description:'',customer:'',total:'',fine_amount:'0',notes:'',violation_type:'سلوكية',severity:'متوسطة',location:''}),[violationFile,ViolationFile]=useState(null),[notifications,Notifications]=useState([]),[notificationsOpen,NotificationsOpen]=useState(false),[operationsTargetRecordId,SetOperationsTargetRecordId]=useState(null),[documentsTargetRecordId,SetDocumentsTargetRecordId]=useState(null),[moduleTargetRecordId,SetModuleTargetRecordId]=useState(null);
const manufacturingReviewSync=useManufacturingReviewSync(profile);
const teamCall=useTeamCall(profile,!!(session?.user?.id&&profile?.is_active&&(isManagerRole(profile.role)||sectionPermissions.some(p=>p.section_key==='team_messages'&&p.can_access===true))));
const [recordPeriodMode,RecordPeriodMode]=useState('until'),[recordPeriodFrom,RecordPeriodFrom]=useState(localDate()),[recordPeriodTo,RecordPeriodTo]=useState(localDate()),[recordPeriodMonth,RecordPeriodMonth]=useState(localDate().slice(0,7));
const[operationsInitialView,SetOperationsInitialView]=useState('home'),[documentsInitialView,SetDocumentsInitialView]=useState('home');
const [operationsNavigation,OperationsNavigation]=useState({type:null,id:0}),[documentsNavigation,DocumentsNavigation]=useState(0);
function openOperationsView(view,type){SetOperationsInitialView(view);OperationsNavigation(n=>({type,id:n.id+1}))}
function openDocumentsView(view){SetDocumentsInitialView(view);DocumentsNavigation(n=>n+1)}
 const [pendingType,PendingType]=useState('delivery'),[reportSection,ReportSection]=useState('all'),[reportLocked,ReportLocked]=useState(false),[teamTarget,TeamTarget]=useState(null);
 const reportOriginRef=useRef(null);
 const[dashboardStats,DashboardStats]=useState({loading:true,cashBalance:0,cashboxCount:0,deliveryCount:0,purchaseCount:0,requestedCount:0,receivedCount:0,problemsCount:0,nutritionTotal:0,unreadMessages:0,pending:{},error:''});
const[inspirationIndex,InspirationIndex]=useState(0);
const[loadingMessage,SetLoadingMessage]=useState('لحظات ونفتح لك أبواب الرومانسية ✨');
useEffect(()=>{const messages=['رجعت لنا؟ نورت الرومانسية! ✨','نرتّب لك المكان… والقهوة علينا ☕','أهلاً بعودتك، يومك جميل بإذن الله 🌷','لحظات ونكون معك… لا تروح بعيد 😄','الرومانسية تجهّز لك كل شيء بحب ❤️','يا هلا! النظام يصحصح ويرتب أوراقه 😎'];const choose=()=>SetLoadingMessage(messages[Math.floor(Math.random()*messages.length)]);const onVisible=()=>{if(document.visibilityState==='visible')choose()};document.addEventListener('visibilitychange',onVisible);let appListener;if(window.Capacitor?.isNativePlatform?.()){CapacitorApp.addListener('appStateChange',state=>{if(state.isActive)choose()}).then(handle=>{appListener=handle}).catch(error=>console.warn('App state listener unavailable:',error))}return()=>{document.removeEventListener('visibilitychange',onVisible);appListener?.remove()}},[]);
useEffect(()=>{NotificationsOpen(false)},[page,active]);
useEffect(()=>{const timer=setInterval(()=>InspirationIndex(index=>(index+1)%6),6500);return()=>clearInterval(timer)},[]);
 useEffect(()=>{if(session?.user?.id){localStorage.setItem('romansiah_page',page);if(active)localStorage.setItem('romansiah_active',active);else localStorage.removeItem('romansiah_active');}},[page,active,session?.user?.id]);
useEffect(()=>{const persistRoute=()=>{if(!session?.user?.id)return;try{localStorage.setItem('romansiah_page',page);if(active)localStorage.setItem('romansiah_active',active);else localStorage.removeItem('romansiah_active')}catch{}};window.addEventListener('pagehide',persistRoute);document.addEventListener('visibilitychange',persistRoute);return()=>{window.removeEventListener('pagehide',persistRoute);document.removeEventListener('visibilitychange',persistRoute)}},[page,active,session?.user?.id]);
const routeRef=useRef({page,active,modal,notificationsOpen,callOpen:false,ready:false});
 useEffect(()=>{routeRef.current={page,active,modal,notificationsOpen,callOpen:!!teamCall.view,ready:!!(session?.user?.id&&profile?.id&&!loading&&profile.is_active)}},[page,active,modal,notificationsOpen,teamCall.view?.id,session?.user?.id,profile?.id,profile?.is_active,loading]);
 const routeURL=route=>window.location.pathname+window.location.search+'#'+route.page+(route.active?'-'+route.active:'');
 useEffect(()=>{
  let listener,disposed=false;
  const native=!!window.Capacitor?.isNativePlatform?.();
  const canGoBack=route=>route.ready&&(route.callOpen||route.modal||route.notificationsOpen||route.page!=='home'||!!route.active);
  const onBack=()=>{
   const route=routeRef.current;
   if(!canGoBack(route))return false;
   if(!window.dispatchEvent(new Event('romansiah:back-call',{cancelable:true})))return true;
   if(route.modal){M(false);return true}
   if(route.notificationsOpen){NotificationsOpen(false);return true}
   if(route.page==='reports'&&reportOriginRef.current){const origin=reportOriginRef.current;reportOriginRef.current=null;T(origin.page);A(origin.active);return true}
   if(['purchases','documents','operations','cashboxes','stocktake_reports','warehouse_management','file','team_messages'].includes(route.page)){window.dispatchEvent(new Event('romansiah:back-inner'));return true}
   if(route.page!=='home'){T('home');A(null);return true}
   if(route.active){A(null);return true}
   return false;
  };
  const onRootBack=()=>{T('home');A(null)};
  // A single in-app history entry keeps browser Back aligned with the app dispatcher.
  const onPopState=()=>{
   const route=routeRef.current;
   if(!canGoBack(route))return;
   if(!window.history.state?.romansiahBackEntry){
    window.history.pushState({romansiah:true,romansiahBackEntry:true,page:route.page,active:route.active},'',routeURL(route));
   }
   onBack();
  };
  const onKeyDown=e=>{
   if(e.repeat||e.defaultPrevented)return;
   if(e.key==='BrowserBack'||(e.altKey&&!e.ctrlKey&&!e.metaKey&&e.key==='ArrowLeft')){
    if(canGoBack(routeRef.current)){e.preventDefault();onBack()}
   }
  };
  window.addEventListener('romansiah:back-root',onRootBack);
  if(native){CapacitorApp.addListener('backButton',onBack).then(handle=>{if(disposed)handle.remove();else listener=handle}).catch(error=>console.warn('Android back listener unavailable:',error))}
  else{window.addEventListener('popstate',onPopState);window.addEventListener('keydown',onKeyDown)}
  return()=>{disposed=true;listener?.remove();window.removeEventListener('romansiah:back-root',onRootBack);window.removeEventListener('popstate',onPopState);window.removeEventListener('keydown',onKeyDown)};
 },[]);
 useEffect(()=>{
  const route=routeRef.current;
  if(!route.ready)return;
  const url=routeURL(route),state={romansiah:true,page,active};
  if(window.Capacitor?.isNativePlatform?.()){window.history.replaceState(state,'',url);return}
  if(window.history.state?.romansiahBackEntry){window.history.replaceState({...state,romansiahBackEntry:true},'',url);return}
  window.history.replaceState({...state,romansiahBackBase:true},'',url);
  if(page!=='home'||active||modal||notificationsOpen||teamCall.view)window.history.pushState({...state,romansiahBackEntry:true},'',url);
 },[page,active,modal,notificationsOpen,teamCall.view?.id,session?.user?.id,profile?.id,profile?.is_active,loading]);
useEffect(()=>{if(!session?.user?.id||!profile?.id)return;let greetingTimer;const key='romansiah_greeting_at_'+profile.id;const check=()=>{if(document.visibilityState==='hidden')return;const last=Number(localStorage.getItem(key)||0),now=Date.now();if(!last||now-last>=3600000){const h=new Date().getHours();Greeting((h>=5&&h<12?'صباح الخير يا رومانسي':h>=12&&h<18?'أهلاً يا رومانسي':'مساء الخير يا رومانسي')+' 💖😍💕');localStorage.setItem(key,String(now));clearTimeout(greetingTimer);greetingTimer=setTimeout(()=>Greeting(''),4500)}};check();const timer=setInterval(check,60000);document.addEventListener('visibilitychange',check);return()=>{clearInterval(timer);clearTimeout(greetingTimer);Greeting('');document.removeEventListener('visibilitychange',check)}},[session?.user?.id,profile?.id]);
useEffect(()=>{if(!supabase){L(false);return}supabase.auth.getSession().then(({data})=>{S(data.session);if(data.session)loadProfile(data.session.user.id);else L(false)});const{data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>{S(s);if(s)loadProfile(s.user.id);else{loadedProfileId.current=null;P(null);L(false)}});return()=>subscription.unsubscribe()},[]);
async function loadProfile(id){if(loadedProfileId.current!==id)L(true);const{data,error}=await supabase.from('profiles').select('id,full_name,role,is_active,branch_id,department_id,cash_box_id').eq('id',id).maybeSingle();if(data&&isAndroidPhone()){try{const device=await deviceId();const gate=await supabase.rpc('register_mobile_device',{p_device:device});if(gate.error||gate.data!==true)throw Error(gate.error?.message||'حسابك مرتبط بهاتف آخر؛ يرجى طلب السماح من المدير')}catch(e){P(null);await supabase.auth.signOut({scope:'local'});X(e.message);L(false);return}}P(data||null);if(error)X(error.message);const{data:perms}=await supabase.from('user_section_permissions').select('section_key,can_access').eq('user_id',id);SetSectionPermissions(perms||[]);loadedProfileId.current=id;L(false)}
async function auth(e){e.preventDefault();B(true);X('');try{const raw=username.trim();const phone=raw.replace(/[^0-9]/g,'');const clean=/^\d{7,15}$/.test(phone)?phone:raw.toLowerCase();if(!/^\d{7,15}$/.test(clean)&&!/^[a-z0-9._-]{3,32}$/.test(clean))throw new Error('أدخل رقم الهاتف الصحيح.');localStorage.setItem('romansiah_last_username',raw);const{error}=await supabase.auth.signInWithPassword({email:clean+'@romansiah.app',password});if(error)throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة.')}catch(e){X(e.message)}finally{B(false)}}
useEffect(()=>{if(!profile?.id)return;let alive=true;const update=async()=>{if(!navigator.onLine)return;await supabase.rpc('team_presence_ping',{p_online:true,p_signed_in:true});await supabase.rpc('ack_team_group_messages',{p_ids:null,p_read:false});const pending=await supabase.from('team_messages').select('id').eq('recipient_id',profile.id).is('delivered_at',null).limit(100);if(!pending.error&&pending.data?.length)await supabase.rpc('ack_team_messages',{p_ids:pending.data.map(x=>x.id),p_read:false});const r=await supabase.rpc('team_unread_count');if(alive&&!r.error){updateBadge(r.data);DashboardStats(old=>({...old,unreadMessages:Number(r.data)||0}))}};update();const timer=setInterval(update,25000);window.addEventListener('online',update);return()=>{alive=false;clearInterval(timer);window.removeEventListener('online',update);updateBadge(0)}},[profile?.id]);
async function logout(){if(teamCall.view)await teamCall.end();if(profile?.id)await supabase.rpc('team_presence_ping',{p_online:false,p_signed_in:false});await updateBadge(0);const savedPushToken=localStorage.getItem('romansiah_push_token');if(savedPushToken&&profile?.id){await supabase.from('user_push_tokens').delete().eq('user_id',profile.id).eq('token',savedPushToken);localStorage.removeItem('romansiah_push_token')}await supabase.auth.signOut();T('home');A(null);localStorage.removeItem('romansiah_page');localStorage.removeItem('romansiah_active');['delivery','nutrition'].forEach(k=>{localStorage.removeItem('romansiah_draft_'+k);localStorage.removeItem('romansiah_current_invoice_'+k)})}
async function loadNotifications(){if(!profile?.id)return;const {data,error}=await supabase.from('user_notifications').select('id,title,body,created_at,read_at,sound_enabled,operation_type,target_table,target_id,section_key,conversation_key').eq('recipient_id',profile.id).order('created_at',{ascending:false}).limit(30);if(!error)Notifications(data||[])}
function openPending(type){PendingType(type);A(null);T('pending')}
function openReport(section,locked=false){reportOriginRef.current=locked?{page,active}:null;ReportSection(section);ReportLocked(locked);A(null);T('reports')}
function returnFromReport(){const origin=reportOriginRef.current;reportOriginRef.current=null;T(origin?.page||'home');A(origin?.active||null)}
async function loadDashboardStats(){
 if(!profile?.branch_id)return;
 const today=localDate();
 const [boxesResult,vouchersResult,invoicesResult,requestedResult,receivedResult,problemsResult,pendingResult,unreadResult,counterResult]=await Promise.all([
  supabase.from('cash_boxes').select('id,name').eq('branch_id',profile.branch_id).eq('is_active',true),
  supabase.from('financial_vouchers').select('cash_box_id,voucher_type,amount').eq('branch_id',profile.branch_id).neq('status','cancelled').limit(10000),
  supabase.from('invoices').select('cash_box_id,invoice_type,total,payment_method,issue_date,status,created_by,invoice_items(id)').eq('branch_id',profile.branch_id).limit(10000),
  supabase.from('stock_daily_statements').select('id,stock_daily_statement_items(id,requested_quantity)').eq('branch_id',profile.branch_id).eq('statement_date',today),
  supabase.from('stock_daily_receipts').select('id,stock_daily_receipt_items(id,quantity)').eq('branch_id',profile.branch_id).eq('receipt_date',today),
  Promise.resolve({count:0}),
  isManagerRole(profile.role)?supabase.rpc('romansiah_pending_counts'):Promise.resolve({data:{}}),
  (isManagerRole(profile.role)||sectionPermissions.find(x=>x.section_key==='team_messages')?.can_access===true)?supabase.rpc('team_unread_count'):Promise.resolve({data:0}),
  fetchCashboxCounterMovements(supabase,today).then(data=>({data})).catch(error=>({error}))
 ]);
 const failed=[boxesResult,vouchersResult,invoicesResult,requestedResult,receivedResult,problemsResult,counterResult].find(x=>x.error);
 if(failed){DashboardStats(old=>({...old,loading:false,error:failed.error.message}));return}
 const allBoxes=boxesResult.data||[],boxes=isManagerRole(profile.role)?allBoxes:allBoxes.filter(box=>box.id===profile.cash_box_id),vouchers=vouchersResult.data||[],invoices=invoicesResult.data||[];
 const cashBalance=boxes.reduce((total,box)=>{
  const boxInvoices=invoices.filter(x=>x.cash_box_id===box.id);
  const boxVouchers=vouchers.filter(x=>x.cash_box_id===box.id);
  const received=boxVouchers.filter(x=>x.voucher_type==='receipt').reduce((n,x)=>n+Number(x.amount||0),0);
  const paid=boxVouchers.filter(x=>x.voucher_type==='payment').reduce((n,x)=>n+Number(x.amount||0),0);
  const purchases=boxInvoices.filter(x=>x.invoice_type==='purchase'&&x.payment_method!=='bank'&&x.payment_method!=='credit').reduce((n,x)=>n+Number(x.total||0),0);
  const delivery=boxInvoices.filter(x=>x.invoice_type==='delivery'&&x.payment_method!=='bank'&&x.payment_method!=='credit').reduce((n,x)=>n+Number(x.total||0),0);
  const nutrition=boxInvoices.filter(x=>x.invoice_type==='nutrition'&&x.payment_method!=='bank'&&x.payment_method!=='credit').reduce((n,x)=>n+Number(x.total||0),0);
  return total+received+delivery+nutrition-paid-purchases+cashboxCounterNet(counterResult.data||[],box.id);
 },0);
 const requestedCount=(requestedResult.data||[]).reduce((n,x)=>n+(x.stock_daily_statement_items||[]).length,0);
 const receivedCount=(receivedResult.data||[]).reduce((n,x)=>n+(x.stock_daily_receipt_items||[]).length,0);
 if(!unreadResult.error)updateBadge(unreadResult.data);DashboardStats({loading:false,cashBalance,cashboxCount:boxes.length,deliveryCount:invoices.filter(x=>x.invoice_type==='delivery'&&x.issue_date===today).length,purchaseCount:invoices.filter(x=>x.invoice_type==='purchase'&&x.issue_date===today).reduce((n,x)=>n+(x.invoice_items||[]).length,0),requestedCount,receivedCount,problemsCount:0,nutritionTotal:invoices.filter(x=>x.invoice_type==='nutrition'&&x.issue_date===today&&x.status==='printed').reduce((n,x)=>n+Number(x.total||0),0),unreadMessages:Number(unreadResult.data)||0,pending:pendingResult.data||{},error:pendingResult.error?.message||unreadResult.error?.message||''});
}
async function markNotificationRead(id){const {error}=await supabase.from('user_notifications').update({read_at:new Date().toISOString()}).eq('id',id).eq('recipient_id',profile.id);if(!error)Notifications(old=>old.map(n=>n.id===id?{...n,read_at:new Date().toISOString()}:n))}
async function markAllNotificationsRead(){const {error}=await supabase.from('user_notifications').update({read_at:new Date().toISOString()}).eq('recipient_id',profile.id).is('read_at',null);if(!error)Notifications(old=>old.map(n=>({...n,read_at:n.read_at||new Date().toISOString()})))}
async function openNotification(source){
 if(!profile?.id){const pendingId=source?.id||source?.notification_id||source?.extra?.notification_id||source?.data?.notification_id;if(pendingId)localStorage.setItem('romansiah_pending_notification_id',String(pendingId));return;}
 let notification=source||{};
 const notificationId=notification.id||notification.notification_id||notification.extra?.notification_id||notification.data?.notification_id;
 if(notificationId){const {data,error}=await supabase.from('user_notifications').select('id,title,body,created_at,read_at,operation_type,target_table,target_id,section_key').eq('id',notificationId).eq('recipient_id',profile.id).maybeSingle();if(!error&&data)notification=data;}
 const legacyText=String(notification.title||'')+' '+String(notification.body||'');
 const section=notification.section_key||({invoices:'delivery',stock_daily_statements:'warehouse',stock_daily_receipts:'warehouse',stock_requests:'warehouse',financial_vouchers:'documents',violations:'violations',problem_solution_notes:'problems',wallet_balances:'wallets'}[notification.target_table]||(/توصيل/.test(legacyText)?'delivery':/تغذية/.test(legacyText)?'nutrition':/بضاعة/.test(legacyText)?'warehouse':/مخالفات/.test(legacyText)?'violations':/مشكلات|الحلول/.test(legacyText)?'problems':/سندات|مشتريات|الأستاذ العام/.test(legacyText)?'documents':/محافظ/.test(legacyText)?'wallets':''));
 if(!section)return;
 if(notification.id)await markNotificationRead(notification.id);
 NotificationsOpen(false);
 const targetId=notification.target_id||null;
 SetModuleTargetRecordId(['violations','problems','wallets'].includes(section)||(section==='warehouse'&&notification.target_table==='stock_requests')?targetId:null);SetOperationsTargetRecordId(['delivery','nutrition'].includes(section)||(section==='warehouse'&&['stock_daily_statements','stock_daily_receipts'].includes(notification.target_table))?targetId:null);SetDocumentsTargetRecordId(section==='documents'?targetId:null);
 if(section==='delivery'||section==='nutrition'){openOperationsView('home',section);A(section);T('operations');return;}
 if(section==='warehouse'&&(notification.target_table==='stock_daily_statements'||notification.target_table==='stock_daily_receipts')){openOperationsView(notification.target_table==='stock_daily_receipts'?'received':'requested','warehouse');A('warehouse');T('operations');return;}
 if(section==='documents'){openDocumentsView(notification.target_table==='invoices'?'purchases':'vouchers');T(notification.target_table==='invoices'?'purchases':'documents');return;}
 if(section==='team_messages'){TeamTarget(notification.target_table==='team_calls'?null:targetId);A('team_messages');T('team_messages');return;}
 if(section==='wallets'){A('wallets');T('wallets');return;}
 if(section){await load(section);}
}
notificationActionRef.current=openNotification;
useEffect(()=>{
 let localHandle=null,pushHandle=null;
 const receiveAction=action=>{const id=action?.notification?.extra?.notification_id||action?.notification?.data?.notification_id||action?.notification?.data?.id;if(!id)return;localStorage.setItem('romansiah_pending_notification_id',String(id));notificationActionRef.current?.({notification_id:String(id)});};
 LocalNotifications.addListener('localNotificationActionPerformed',receiveAction).then(handle=>{localHandle=handle}).catch(error=>console.warn('Local notification action listener:',error));
 PushNotifications.addListener('pushNotificationActionPerformed',receiveAction).then(handle=>{pushHandle=handle}).catch(error=>console.warn('Push notification action listener:',error));
 return()=>{localHandle?.remove();pushHandle?.remove()};
},[]);
useEffect(()=>{if(!profile?.id)return;const pending=localStorage.getItem('romansiah_pending_notification_id');if(!pending)return;localStorage.removeItem('romansiah_pending_notification_id');openNotification({notification_id:pending});},[profile?.id]);
useEffect(()=>{
 if(!profile?.id||!session?.user?.id)return;
 let active=true,channel=null,pollTimer=null,initialized=false,pushRegistrationListener=null,pushErrorListener=null;
 const seenIds=new Set();
 const deliverNotification=async n=>{
  if(shouldMuteTeamNotification(n,profile.id))return;
  // Sound is reserved strictly for newly created records; edits and deletions stay silent.
  const team=n.section_key==='team_messages'||n.target_table==='team_messages';const playSound=String(n.operation_type).toUpperCase()==='INSERT'&&n.sound_enabled===true;if(team&&playSound&&!window.Capacitor?.isNativePlatform?.()){new Audio('./romansiah_team_notification.mp3').play().catch(()=>{});}
  n={...n,sound_enabled:playSound};
  Notifications(old=>[n,...old.filter(x=>x.id!==n.id)].slice(0,30));
  Z((n.title||'إشعار جديد')+' · '+(n.body||''));
  setTimeout(()=>Z(''),4500);
  try{
   if(window.Capacitor?.isNativePlatform?.()){
    const permission=await LocalNotifications.checkPermissions();
    if(permission.display==='granted'&&!shouldMuteTeamNotification(n,profile.id)){
     await LocalNotifications.schedule({notifications:[{
      id:Math.floor(Date.now()%2147483000),
      title:n.title||'الرومانسية',
      body:n.body||'لديك إشعار جديد',
      channelId:playSound?(team?'romansiah_team_chat_v1':'romansiah_operations_add_v5'):'romansiah_operations_silent_v5',
      ...(playSound?{sound:team?'romansiah_team_notification':'romansiah_notification'}:{}),
      smallIcon:'ic_launcher',
      extra:{notification_id:n.id},
      schedule:{at:new Date(Date.now()+500)}
     }]});
    }
   }
  }catch(e){console.warn('Local notification delivery:',e)}
 };
 const syncNotifications=async()=>{
  const {data,error}=await supabase.from('user_notifications')
   .select('id,title,body,created_at,read_at,sound_enabled,operation_type,target_table,target_id,section_key,conversation_key')
   .eq('recipient_id',profile.id)
   .order('created_at',{ascending:false}).limit(30);
  if(!active)return;
  if(error){console.warn('Notification sync failed:',error.message);return}
  const rows=data||[];
  if(initialized){
   const fresh=rows.filter(n=>!seenIds.has(n.id)).reverse();
   fresh.forEach(n=>deliverNotification(n));
  }else{initialized=true}
  seenIds.clear();
  rows.forEach(n=>seenIds.add(n.id));
  Notifications(rows);
 };
 const startNotifications=async()=>{
  try{
   if(window.Capacitor?.isNativePlatform?.()){
    const pushPermission=await PushNotifications.checkPermissions();
    const granted=pushPermission.receive==='granted'?pushPermission:await PushNotifications.requestPermissions();
    if(granted.receive==='granted'){
     pushRegistrationListener=await PushNotifications.addListener('registration',async tokenEvent=>{
      const token=tokenEvent?.value;
      if(!token||!active)return;
      localStorage.setItem('romansiah_push_token',token);
      const {error}=await supabase.from('user_push_tokens').upsert({
       user_id:profile.id,token,platform:'android',updated_at:new Date().toISOString()
      },{onConflict:'token'});
      if(error)console.warn('FCM token save failed:',error.message);
      else console.info('FCM push token registered for user:',profile.id);
     });
     pushErrorListener=await PushNotifications.addListener('registrationError',error=>console.warn('FCM registration error:',error));
     await PushNotifications.register();
    }else{
     console.warn('Push notification permission was not granted');
    }
   }
   if(CapacitorApp&&window.Capacitor?.isNativePlatform?.()){
    let permission=await LocalNotifications.checkPermissions();
    if(permission.display!=='granted')permission=await LocalNotifications.requestPermissions();
    if(permission.display==='granted'){
     await LocalNotifications.createChannel({id:'romansiah_team_chat_v1',name:'رسائل تواصل الفريق',importance:5,visibility:1,sound:'romansiah_team_notification',vibration:true});
     await LocalNotifications.createChannel({
      id:'romansiah_operations_add_v5',
      name:'إشعارات الإضافات في الرومانسية',
      description:'صوت مميز عند إضافة عملية جديدة فقط',
      importance:5,visibility:1,sound:'romansiah_notification',vibration:true
     });
     await LocalNotifications.createChannel({
      id:'romansiah_operations_silent_v5',
      name:'تحديثات العمليات في الرومانسية',
      description:'إشعارات التعديل والحذف بدون صوت',
      importance:4,visibility:1,vibration:false
     });
    }
   }
  }catch(e){console.warn('Notification permission/channel:',e)}
  if(!active)return;
  await syncNotifications();
  channel=supabase.channel('user-notifications-'+profile.id)
   .on('postgres_changes',{
    event:'INSERT',schema:'public',table:'user_notifications',
    filter:'recipient_id=eq.'+profile.id
   },payload=>{
    const n=payload.new;
    if(!n?.id||seenIds.has(n.id))return;
    seenIds.add(n.id);
    deliverNotification(n);
   })
   .subscribe((status,error)=>{
    if(status!=='SUBSCRIBED')console.warn('Notifications Realtime status:',status,error||'');
    else console.info('Notifications Realtime connected for user:',profile.id);
   });
  // Polling fallback: catches notifications if Realtime disconnects or misses an event.
  pollTimer=setInterval(syncNotifications,12000);
 };
 const onFocus=()=>{if(document.visibilityState==='visible')syncNotifications()};
 window.addEventListener('focus',onFocus);
 document.addEventListener('visibilitychange',onFocus);
 startNotifications();
 return()=>{
  active=false;
  if(pollTimer)clearInterval(pollTimer);
  window.removeEventListener('focus',onFocus);
  document.removeEventListener('visibilitychange',onFocus);
  if(channel)supabase.removeChannel(channel);
  pushRegistrationListener?.remove();pushErrorListener?.remove();
 };
},[profile?.id,session?.user?.id]);
useEffect(()=>{if(page!=='module'||!moduleTargetRecordId)return;const timer=setTimeout(()=>document.querySelector('[data-operation-id="'+moduleTargetRecordId+'"]')?.scrollIntoView({behavior:'smooth',block:'center'}),350);return()=>clearTimeout(timer)},[page,active,rows,moduleTargetRecordId]);
useEffect(()=>{if(!profile?.branch_id||!session?.user?.id)return;let active=true;const refresh=()=>{if(active)loadDashboardStats()};refresh();const channel=supabase.channel('dashboard-live-'+profile.branch_id).on('postgres_changes',{event:'*',schema:'public',table:'invoices',filter:'branch_id=eq.'+profile.branch_id},refresh).on('postgres_changes',{event:'*',schema:'public',table:'financial_vouchers',filter:'branch_id=eq.'+profile.branch_id},refresh).on('postgres_changes',{event:'*',schema:'public',table:'cash_boxes',filter:'branch_id=eq.'+profile.branch_id},refresh).on('postgres_changes',{event:'*',schema:'public',table:'stock_daily_statements',filter:'branch_id=eq.'+profile.branch_id},refresh).on('postgres_changes',{event:'*',schema:'public',table:'stock_daily_statement_items'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'stock_daily_receipts',filter:'branch_id=eq.'+profile.branch_id},refresh).on('postgres_changes',{event:'*',schema:'public',table:'stock_daily_receipt_items'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'problem_solution_notes',filter:'branch_id=eq.'+profile.branch_id},refresh).subscribe();const timer=setInterval(refresh,12000);return()=>{active=false;clearInterval(timer);supabase.removeChannel(channel)}},[profile?.branch_id,session?.user?.id]);
async function load(id){if(!isManagerRole(profile.role)&&sectionPermissions.find(x=>x.section_key===id)?.can_access===false){X('ليس لديك صلاحية لاستخدام هذا القسم');return}if(id==='problems'){T('home');A(null);return}A(id);T('module');Q('');let table=id==='warehouse'?'stock_requests':id==='violations'?'violations':'invoices';let q=supabase.from(table).select('*').eq('branch_id',profile.branch_id).order('created_at',{ascending:false}).limit(100);if(id==='delivery'||id==='nutrition')q=q.eq('invoice_type',id);const{data,error}=await q;R(data||[]);if(error)X('تعذر تحميل السجلات: '+error.message)}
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
   payload={...common,reported_by:editingViolation?.reported_by||profile.id,subject:form.subject,violator_name:form.subject,description:form.description,fine_amount:Number(form.fine_amount||0),violation_type:form.violation_type,severity:form.severity,location:form.location||null,attachment_path:uploadedPath||editingViolation?.attachment_path||null};
  }else if(active==='warehouse'){
   table='stock_requests';payload={...common,requested_by:profile.id,notes:form.notes};
  }else{
   table='invoices';payload={...common,created_by:profile.id,invoice_type:active,status:'pending',department_id:profile.department_id,cash_box_id:profile.cash_box_id,customer_name:form.customer||null,total:Number(form.total||0),notes:form.notes||null};
  }
  const {error}=active==='violations'&&editingViolation?await supabase.from('violations').update(payload).eq('id',editingViolation.id).eq('branch_id',profile.branch_id):await supabase.from(table).insert(payload);
  if(error){if(uploadedPath)await supabase.storage.from('violation-evidence').remove([uploadedPath]);throw error}
  M(false);EditingViolation(null);Z(active==='violations'&&editingViolation?'تم تعديل المخالفة بنجاح':'تم حفظ العملية');setTimeout(()=>Z(''),2500);
  F({subject:'',description:'',customer:'',total:'',fine_amount:'0',notes:'',violation_type:'سلوكية',severity:'متوسطة',location:''});ViolationFile(null);load(active);
 }catch(e){X('تعذر الحفظ: '+(e.message||'حدث خطأ'))}
 finally{B(false)}
}
async function updateViolationStatus(row,status){const {error}=await supabase.from('violations').update({status}).eq('id',row.id).eq('branch_id',profile.branch_id);if(error)X('تعذر تحديث حالة المخالفة: '+error.message);else{Z('تم تحديث حالة المخالفة');load('violations')}}
async function beginEditViolation(row){const {data:allowed,error}=await supabase.rpc('has_item_permission',{p_section_key:'violations',p_item_key:'records',p_action_key:'edit',p_owner_user_id:row.reported_by});if(error||(!isManagerRole(profile.role)&&allowed!==true)){X('ليس لديك صلاحية تعديل هذه المخالفة');return}EditingViolation(row);F({subject:row.violator_name||row.subject||'',description:row.description||'',fine_amount:String(row.fine_amount||0),violation_type:row.violation_type||'سلوكية',severity:row.severity||'متوسطة',location:row.location||'',customer:'',total:'',notes:''});ViolationFile(null);M(true)}
async function deleteViolation(row){const {data:allowed,error:permissionError}=await supabase.rpc('has_item_permission',{p_section_key:'violations',p_item_key:'records',p_action_key:'delete',p_owner_user_id:row.reported_by});if(permissionError||(!isManagerRole(profile.role)&&allowed!==true)){X('ليس لديك صلاحية حذف هذه المخالفة');return}if(!window.confirm('هل تريد حذف هذه المخالفة نهائياً؟'))return;B(true);try{const {error}=await supabase.from('violations').delete().eq('id',row.id).eq('branch_id',profile.branch_id);if(error)throw error;if(row.attachment_path)await supabase.storage.from('violation-evidence').remove([row.attachment_path]);Z('تم حذف المخالفة');await load('violations')}catch(e){X('تعذر حذف المخالفة: '+e.message)}finally{B(false)}}
const filtered=useMemo(()=>rows.filter(r=>{if(!JSON.stringify(r).toLowerCase().includes(query.toLowerCase()))return false;if(active!=='violations')return true;const today=localDate();let fromDate=null,toDate=today;if(recordPeriodMode==='day'){fromDate=recordPeriodFrom;toDate=recordPeriodFrom}else if(recordPeriodMode==='month'){const y=Number(recordPeriodMonth.slice(0,4)),m=Number(recordPeriodMonth.slice(5,7));fromDate=recordPeriodMonth+'-01';toDate=recordPeriodMonth+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0')}else if(recordPeriodMode==='range'){fromDate=recordPeriodFrom;toDate=recordPeriodTo}const day=String(r.created_at||'').slice(0,10);return (!fromDate||day>=fromDate)&&day<=toDate}),[rows,query,active,recordPeriodMode,recordPeriodFrom,recordPeriodTo,recordPeriodMonth]);
if(loading)return <div className="splash"><div className="mark"><img src="./official-logo.png" alt="شعار الرومانسية"/></div><p>{loadingMessage}</p></div>;
if(!configured)return <div className="splash"><div className="mark"><img src="./official-logo.png" alt="شعار الرومانسية"/></div><h2>الرومانسية</h2><p>يلزم إعداد اتصال قاعدة البيانات.</p></div>;
if(!session)return <div className="login-premium"><div className="login-visual"><div className="login-brand"><div className="login-emblem"><img src="./official-logo.png" alt="الرومانسية"/></div><span>الرومانسية</span></div><div className="login-visual-copy"><small>نظام الإدارة والتشغيل</small><h1>إدارة أذكى،<br/>وتجربة أرقى.</h1><p>منصة موحدة لتنظيم عمليات المطعم ومتابعة تفاصيل العمل اليومية بكل وضوح.</p><div className="login-visual-line"><span></span><span></span><span></span></div></div><div className="login-visual-footer">إدارة • تشغيل • متابعة</div></div><div className="login-panel"><form className="login-form-premium" onSubmit={auth}><div className="login-mobile-brand"><div className="login-emblem"><img src="./official-logo.png" alt="الرومانسية"/></div><span>الرومانسية</span></div><div className="login-kicker">مرحباً بعودتك</div><h2>تسجيل الدخول</h2><p className="login-subtitle">أدخل بيانات حسابك للوصول إلى لوحة الإدارة.</p><label>رقم الهاتف / اسم المستخدم<div className="login-input"><UserRound/><input type="tel" inputMode="tel" value={username} onChange={e=>E(e.target.value)} required autoComplete="username" placeholder="أدخل رقم الهاتف"/></div></label><label>كلمة المرور<div className="login-input"><LockKeyhole/><input type={showPassword?"text":"password"} value={password} onChange={e=>W(e.target.value)} required autoComplete="current-password" placeholder="أدخل كلمة المرور"/><button type="button" className="password-toggle" aria-label={showPassword?"إخفاء كلمة المرور":"إظهار كلمة المرور"} onClick={()=>ShowPassword(x=>!x)}>{showPassword?<EyeOff/>:<Eye/>}</button></div></label>{error&&<div className="alert">{error}</div>}<button className="login-submit" disabled={busy}>{busy?'يرجى الانتظار…':'دخول إلى النظام'}<ArrowUpLeft/></button><small className="login-secure">دخول آمن ومخصص لموظفي الرومانسية</small></form><div className="login-copyright">© الرومانسية — نظام الإدارة والتشغيل</div></div></div>
if(!profile)return <div className="splash"><div className="mark"><img src="./official-logo.png" alt="شعار الرومانسية"/></div><h2>الحساب بانتظار اعتماد المدير</h2><p>تم تسجيل الدخول، لكن ملف الموظف غير مرتبط بحسابك. اطلب من المدير إضافة ملفك وتحديد الفرع والقسم والصندوق.</p><button className="primary" onClick={logout}>تسجيل الخروج</button></div>;
if(!profile.is_active)return <div className="splash"><h2>الحساب غير مفعّل</h2><button className="primary" onClick={logout}>تسجيل الخروج</button></div>;
const first=(profile.full_name||'المستخدم').split(' ')[0],current=modules.find(x=>x.id===active),canAccess=id=>isManagerRole(profile.role)||(sectionPermissions.find(x=>x.section_key===id)?.can_access??({purchases:sectionPermissions.find(x=>x.section_key==='documents')?.can_access!==false,sales:sectionPermissions.find(x=>x.section_key==='reports')?.can_access!==false,warehouse_management:sectionPermissions.find(x=>x.section_key==='stocktake_reports')?.can_access!==false}[id]??!['team_messages','cashier_reconciliation','department_invoice_matches','wallets','catalog'].includes(id))),availableModules=modules.filter(m=>m.id!=='team_messages'&&((m.id==='catalog'||m.id==='wallets')?isManagerRole(profile.role):['purchases','sales','warehouse_management'].includes(m.id)?(sectionPermissions.find(x=>x.section_key===m.id)?.can_access??canAccess({purchases:'documents',sales:'reports',warehouse_management:'stocktake_reports'}[m.id])):canAccess(m.id))),inspirationQuotes=['النجاح يبدأ بخطوة صغيرة تتكرر كل يوم.','الإتقان في التفاصيل هو سرّ التميز.','الفريق المتعاون يصنع إنجازاً أكبر.','اجعل الجودة عادة، والاحترام أسلوباً.','كل مشكلة فرصة لنتعلم ونصبح أفضل.','العمل بإخلاص يترك أثراً جميلاً.'],hour=new Date().getHours(),welcome=hour>=5&&hour<12?'صباح الخير يارومانسي':hour>=12&&hour<18?'أهلاً يارومانسي':'مساء الخير يارومانسي';
return <div className="app"><aside className="sidebar"><div className="sidebrand"><div className="mark mini"><img src="./official-logo.png" alt="شعار الرومانسية"/></div><div><b>الرومانسية</b><small>نظام الإدارة والتشغيل</small></div></div><small className="nav-caption">القائمة الرئيسية</small><button className={page==='home'?'navitem chosen':'navitem'} onClick={()=>{T('home');A(null)}}><Home/>الرئيسية</button>{availableModules.map(m=><button key={m.id} className={active===m.id?'navitem chosen':'navitem'} onClick={()=>['team_messages','cashier_reconciliation','department_invoice_matches'].includes(m.id)?(A(m.id),T(m.id)):m.id==='warehouse_management'?(A('warehouse_management'),T('warehouse_management')):m.id==='sales'?(A('sales'),T('sales')):m.id==='purchases'?(A('purchases'),T('purchases')):m.id==='documents'?(A('documents'),T('documents')):m.id==='stocktake_reports'?(A('stocktake_reports'),T('stocktake_reports')):m.id==='wallets'?(A('wallets'),T('wallets')):['delivery','nutrition','warehouse'].includes(m.id)?(A(m.id),T('operations')):m.id==='catalog'?(A('catalog'),T('catalog')):load(m.id)}><m.icon/>{m.title}<ChevronLeft className="arr"/></button>)}<small className="nav-caption gap-top">الحساب</small><button className={page==='reports'?'navitem chosen':'navitem'} onClick={()=>openReport('all')}><ChartNoAxesCombined/>التقارير</button><button className={page==='profile'?'navitem chosen':'navitem'} onClick={()=>T('profile')}><UserRound/>حسابي</button>{isManagerRole(profile.role)&&<button className={page==='file'?'navitem chosen':'navitem'} onClick={()=>T('file')}><FileText/>الملف</button>}<div className="notification-wrap sidebar-notification"><button className="navitem notification-side-trigger" aria-label="الإشعارات" onClick={()=>{NotificationsOpen(x=>!x);if(!notifications.length)loadNotifications()}}><Bell/>الإشعارات{notifications.some(n=>!n.read_at)&&<b className="notification-count">{notifications.filter(n=>!n.read_at).length}</b>}</button>{notificationsOpen&&<div className="notification-panel"><div className="notification-panel-head"><b>الإشعارات</b><button onClick={markAllNotificationsRead}>تحديد الكل كمقروء</button></div>{notifications.length?notifications.map(n=><button key={n.id} className={'notification-item '+(!n.read_at?'unread':'')} onClick={()=>openNotification(n)}><b>{n.title}</b><span>{n.body}</span><small>{new Date(n.created_at).toLocaleString('ar-YE')}</small></button>):<p className="notification-empty">لا توجد إشعارات حتى الآن.</p>}</div>}</div><div className="side-user"><span>{first[0]}</span><div><b>{profile.full_name}</b><small>{profile.role}</small></div><button onClick={logout}><LogOut/></button></div></aside>
<div className="main"><header><div><small>الرئيسية</small>{current&&<><ChevronLeft/><b>{current.title}</b></>}</div><div className="head-actions"><span>● الفرع الحالي</span><i>{first[0]}</i></div></header><main className="content">
{canAccess('reports')&&(page==='operations'||page==='documents'||page==='purchases'||(page==='module'&&active==='violations')||page==='cashboxes')&&<div className="section-report-link"><button type="button" className="soft section-report-button" onClick={()=>openReport(page==='operations'?active:page==='documents'?'finance':page==='purchases'?'purchases':page==='cashboxes'?'cashboxes':'violations',true)}><ChartNoAxesCombined/> التقارير — {page==='cashboxes'?'الصناديق':current?.title||'القسم'}</button></div>}
{page==='home'&&<div className="dashboard-premium">
 <section className="dashboard-welcome" aria-label="ترحيب">
  {canAccess('team_messages')&&<button type="button" className="welcome-team" onClick={()=>{TeamTarget(null);A('team_messages');T('team_messages')}}><MessageCircle size={20}/><span>تواصل الفريق</span><b aria-label={dashboardStats.unreadMessages+' رسائل غير مقروءة'}>{dashboardStats.unreadMessages}</b></button>}
  <div className="dashboard-welcome-copy"><small>نظام الإدارة والتشغيل</small><h1>أهلاً وسهلاً بك</h1><p>في نظام الرومانسية للمطاعم والوجبات السريعة</p><span><i/> إدارة أسهل · متابعة أسرع · تحكم أوضح</span></div>
  <div className="dashboard-welcome-art dashboard-food-carousel" aria-label="صور متنوعة من أكلات المطعم">
  <img className="food-slide food-slide-one" src="https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=700&q=85" alt="دجاج بروست مقرمش"/>
  <img className="food-slide food-slide-two" src="https://images.unsplash.com/photo-1598103442097-8b74394b95c6?auto=format&fit=crop&w=700&q=85" alt="دجاج مشوي"/>
  <img className="food-slide food-slide-three" src="https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=700&q=85" alt="وجبة طعام"/>
  <img className="food-slide food-slide-four" src="https://images.unsplash.com/photo-1546173159-315724a31696?auto=format&fit=crop&w=700&q=85" alt="عصائر طازجة"/>
  <span className="food-carousel-label">أطيب المذاقات</span>
 </div>
 </section>
 <section className="dashboard-kpis" aria-label="ملخص مؤشرات العمل">
  {(isManagerRole(profile.role)||profile.cash_box_id)&&<button type="button" className="dashboard-kpi cash cashbox-kpi-button" onClick={()=>T('cashboxes')} disabled={!isManagerRole(profile.role)&&!profile.cash_box_id}><span className="dashboard-kpi-icon"><Wallet/></span><div><small>أرصدة الصناديق</small><b>{dashboardStats.loading?'…':dashboardStats.error?'—':dashboardStats.cashBalance.toLocaleString('en-US')}</b><em>{isManagerRole(profile.role)?dashboardStats.cashboxCount+' صناديق':'صندوقك'} · اضغط لعرض التفاصيل</em></div></button>}
  {canAccess('delivery')&&<div className="dashboard-kpi-stack"><button type="button" className="dashboard-kpi dashboard-kpi-action delivery" onClick={()=>{openOperationsView('home','delivery');A('delivery');T('operations')}}><span className="dashboard-kpi-icon"><Bike/></span><div><small>التوصيل</small><b>{dashboardStats.deliveryCount.toLocaleString('en-US')}</b><em>طلبات اليوم</em></div></button>{isManagerRole(profile.role)&&<button className="pending-counter" onClick={()=>openPending('delivery')}>غير مدخلة: {dashboardStats.pending.deliveryPending??'—'}</button>}</div>}
  {canAccess('documents')&&<div className="dashboard-kpi-stack"><button className="dashboard-kpi dashboard-kpi-action purchase" onClick={()=>{openDocumentsView('purchases');T('purchases');A('purchases')}}><span className="dashboard-kpi-icon"><ReceiptText/></span><div><small>المشتريات</small><b>{dashboardStats.purchaseCount.toLocaleString('en-US')}</b><em>أصناف شراء اليوم</em></div></button>{isManagerRole(profile.role)&&<button className="pending-counter" onClick={()=>openPending('purchase')}>أصناف غير مدخلة: {dashboardStats.pending.purchasePending??'—'}</button>}</div>}
  {canAccess('warehouse')&&<div className="dashboard-kpi-stack"><button className="dashboard-kpi dashboard-kpi-action received" onClick={()=>{openOperationsView('home','warehouse');A('warehouse');T('operations')}}><span className="dashboard-kpi-icon"><PackageCheck/></span><div><small>البضاعة</small><b>{dashboardStats.receivedCount.toLocaleString('en-US')}</b><em>أصناف واصلة اليوم · المطلوبة اليوم {dashboardStats.requestedCount}</em></div></button>{isManagerRole(profile.role)&&<><button className="pending-counter" onClick={()=>openPending('requested')}>مطلوبة لم تصل: {dashboardStats.pending.requestedPending??'—'}</button><button className="pending-counter" onClick={()=>openPending('goods')}>واصلة غير مدخلة: {dashboardStats.pending.goodsPending??'—'}</button></>}</div>}
  {canAccess('nutrition')&&<div className="dashboard-kpi-stack"><button className="dashboard-kpi dashboard-kpi-action purchase" onClick={()=>{openOperationsView('home','nutrition');A('nutrition');T('operations')}}><span className="dashboard-kpi-icon"><UtensilsCrossed/></span><div><small>التغذية</small><b>{dashboardStats.nutritionTotal.toLocaleString('en-US')}</b><em>مبلغ التغذية اليوم</em></div></button>{isManagerRole(profile.role)&&<button className="pending-counter" onClick={()=>openPending('nutrition')}>فواتير غير مدخلة: {dashboardStats.pending.nutritionPending??'—'}</button>}</div>}
  {canAccess('documents')&&<div className="dashboard-kpi-stack"><button className="dashboard-kpi" onClick={()=>{openDocumentsView('home');A('documents');T('documents')}}><span className="dashboard-kpi-icon"><LedgerMark/></span><div><small>الأستاذ العام</small><b>السندات</b><em>عرض القيود المالية</em></div></button>{isManagerRole(profile.role)&&<><button className="pending-counter" onClick={()=>openPending('receipt')}>قبض غير مدخل: {dashboardStats.pending.receiptPending??'—'}</button><button className="pending-counter" onClick={()=>openPending('payment')}>صرف غير مدخل: {dashboardStats.pending.paymentPending??'—'}</button></>}</div>}
  
 </section>
 {dashboardStats.error&&<div className="dashboard-stats-error">تعذر تحديث بعض المؤشرات: {dashboardStats.error} <button type="button" onClick={loadDashboardStats}>إعادة المحاولة</button></div>}
 <div className="dashboard-section-head"><div><small>مساحة العمل</small><h2>أقسام النظام</h2><p>اختر القسم للبدء ومتابعة التفاصيل.</p></div><span>{availableModules.length.toString().padStart(2,'0')} أقسام متاحة</span></div><div className="dashboard-grid">{availableModules.map((m,i)=><button className="dashboard-tile" key={m.id} onClick={()=>['team_messages','cashier_reconciliation','department_invoice_matches'].includes(m.id)?(A(m.id),T(m.id)):m.id==='warehouse_management'?(A('warehouse_management'),T('warehouse_management')):m.id==='sales'?(A('sales'),T('sales')):m.id==='purchases'?(A('purchases'),T('purchases')):m.id==='documents'?(A('documents'),T('documents')):m.id==='stocktake_reports'?(A('stocktake_reports'),T('stocktake_reports')):m.id==='wallets'?(A('wallets'),T('wallets')):['delivery','nutrition','warehouse'].includes(m.id)?(A(m.id),T('operations')):m.id==='catalog'?(A('catalog'),T('catalog')):load(m.id)}><span className={'dashboard-tile-icon '+m.color}><m.icon/></span><span className="dashboard-tile-copy"><small>القسم 0{i+1}</small><b>{m.title}</b><em>{m.desc}</em></span><span className="dashboard-tile-arrow"><ArrowUpLeft/></span></button>)}</div>
 {availableModules.length<=1&&<section className="dashboard-inspiration" aria-live="polite"><span className="dashboard-inspiration-mark">✦</span><small>من روح الرومانسية</small><h2>{inspirationQuotes[inspirationIndex]}</h2><div className="dashboard-inspiration-dots">{inspirationQuotes.map((quote,index)=><i key={index} className={index===inspirationIndex?'active':''}/>)}</div></section>}
</div>}
{['stocktake_reports','warehouse_management','consumption','sales'].includes(page)&&(!manufacturingReviewSync.ready||manufacturingReviewSync.error)&&<section className="stocktake-list"><p className={manufacturingReviewSync.error?'alert':''}>{manufacturingReviewSync.error?'تعذر تحديث نماذج التصنيع: '+manufacturingReviewSync.error+(manufacturingReviewSync.ready?' — تعرض آخر نسخة تم تحميلها.':''):'جارٍ تحميل النماذج المعتمدة للفرع…'}</p>{manufacturingReviewSync.error&&<button className="soft" onClick={manufacturingReviewSync.retry}>إعادة المحاولة</button>}</section>}
{canAccess('warehouse_management')&&manufacturingReviewSync.ready&&<RetainedPage key={'warehouse-management-'+profile.id+'-'+profile.branch_id} shown={page==='warehouse_management'}><WarehouseManagement profile={profile} isVisible={page==='warehouse_management'}/></RetainedPage>}
{canAccess('sales')&&manufacturingReviewSync.ready&&<RetainedPage key={'sales-'+profile.id+'-'+profile.branch_id} shown={page==='sales'}><PosSalesReports profile={profile} isVisible={page==='sales'}/></RetainedPage>}

{canAccess('stocktake_reports')&&manufacturingReviewSync.ready&&<RetainedPage key={'stocktake-'+profile.id+'-'+profile.branch_id} shown={page==='stocktake_reports'}><StocktakeReports profile={profile} isVisible={page==='stocktake_reports'}/></RetainedPage>}
{page==='module'&&current&&active!=='problems'&&active!=='team_messages'&&active!=='cashier_reconciliation'&&active!=='department_invoice_matches'&&<><div className="page-title"><div><small>إدارة العمليات</small><h1>{current.title}</h1><p>{current.desc}</p></div><button className="primary add" onClick={()=>{EditingViolation(null);F({subject:'',description:'',customer:'',total:'',fine_amount:'0',notes:'',violation_type:'سلوكية',severity:'متوسطة',location:''});ViolationFile(null);M(true)}}><Plus/> {active==='violations'?'إنشاء مخالفة جديدة':active==='warehouse'?'طلب بضاعة':'إنشاء عملية'}</button></div><div className="toolbar"><div className="search"><Search/><input value={query} onChange={e=>Q(e.target.value)} placeholder="ابحث في السجلات…"/></div><button className="soft" onClick={()=>load(active)}><RefreshCw/> تحديث</button></div>{active==='violations'&&<section className="records report-filters"><label>عرض المخالفات<select value={recordPeriodMode} onChange={e=>RecordPeriodMode(e.target.value)}><option value="day">خلال يوم</option><option value="month">خلال شهر</option><option value="range">خلال الفترة من–إلى</option><option value="until">حتى اليوم</option></select></label>{recordPeriodMode==='day'&&<label>التاريخ<input type="date" value={recordPeriodFrom} onChange={e=>RecordPeriodFrom(e.target.value)}/></label>}{recordPeriodMode==='month'&&<label>الشهر<input type="month" value={recordPeriodMonth} onChange={e=>RecordPeriodMonth(e.target.value)}/></label>}{recordPeriodMode==='range'&&<><label>من تاريخ<input type="date" value={recordPeriodFrom} onChange={e=>RecordPeriodFrom(e.target.value)}/></label><label>إلى تاريخ<input type="date" value={recordPeriodTo} onChange={e=>RecordPeriodTo(e.target.value)}/></label></>}</section>}<section className="records"><div className="records-head"><b>آخر العمليات</b><small>{filtered.length} سجل</small></div>{filtered.length===0?<div className="empty"><ClipboardList/><b>لا توجد سجلات بعد</b><small>{active==='violations'?'سجّل أول مخالفة لتبدأ المتابعة والمعالجة.':'ابدأ بإضافة أول عملية في هذا القسم.'}</small><button className="soft" onClick={()=>M(true)}><Plus/> {active==='violations'?'تسجيل مخالفة':'إضافة عملية'}</button></div>:active==='violations'?<div className="violations-list">{filtered.map(r=><article data-operation-id={r.id} className={'violation-card '+(moduleTargetRecordId===r.id?'notification-target':'')} key={r.id}><div className="violation-card-top"><span className="violation-mark"><ShieldCheck/></span><div className="violation-main"><b>{r.violator_name||r.subject}</b><small>{r.violation_type||'مخالفة'} · {r.location||'القسم غير محدد'} · {new Date(r.created_at).toLocaleString('ar-YE')}</small></div><span className={'severity-pill severity-'+(r.severity||'متوسطة')}>{r.severity||'متوسطة'}</span></div><p>{r.description}</p><div className="violation-card-amount">مبلغ المخالفة: <b>{Number(r.fine_amount||0).toLocaleString('en-US')}</b></div><div className="violation-card-foot"><span className="status">{labels[r.status]||'مفتوحة'}</span><button type="button" className="soft" onClick={()=>beginEditViolation(r)}><Pencil/> تعديل</button><button type="button" className="soft" disabled={busy} onClick={()=>deleteViolation(r)}><Trash2/> حذف</button><label>تحديث الحالة<select value={r.status||'open'} onChange={e=>updateViolationStatus(r,e.target.value)}><option value="open">مفتوحة</option><option value="reviewing">قيد المراجعة</option><option value="resolved">تمت المعالجة</option><option value="dismissed">مغلقة</option></select></label>{r.attachment_path&&<button className="soft" onClick={async()=>{const {data,error}=await supabase.storage.from('violation-evidence').createSignedUrl(r.attachment_path,300);if(error)X('تعذر فتح الدليل: '+error.message);else window.open(data.signedUrl,'_blank','noopener,noreferrer')}}><FileText/> عرض الدليل</button>}</div></article>)}</div>:filtered.map(r=><div data-operation-id={r.id} className={'record '+(moduleTargetRecordId===r.id?'notification-target':'')} key={r.id}><FileText/><div><b>{r.subject||r.customer_name||(active==='warehouse'?'طلب مخزون':'عملية '+r.id.slice(0,7))}</b><small>{new Date(r.created_at).toLocaleDateString('ar-YE')} · {r.notes||r.description||'بدون ملاحظات'}</small></div><span className="status">{labels[r.status]||r.status||'جديد'}</span>{r.total>0&&<b>{Number(r.total).toLocaleString('en-US')}</b>}</div>)}</section></>}
{canAccess('documents')&&<RetainedPage key={'documents-'+profile.id+'-'+profile.branch_id} shown={page==='documents'}><Documents profile={profile} initialView={documentsInitialView==='purchases'?'home':documentsInitialView} targetRecordId={documentsInitialView==='purchases'?null:documentsTargetRecordId} isVisible={page==='documents'} navigationRequest={documentsNavigation}/></RetainedPage>}
{canAccess('purchases')&&<RetainedPage key={'purchases-'+profile.id+'-'+profile.branch_id} shown={page==='purchases'}><Documents purchaseSection profile={profile} initialView={documentsInitialView==='purchases'?'purchases':'home'} targetRecordId={documentsInitialView==='purchases'?documentsTargetRecordId:null} isVisible={page==='purchases'} navigationRequest={documentsNavigation}/></RetainedPage>}
{(isManagerRole(profile.role)||profile.cash_box_id)&&<RetainedPage key={'cashboxes-'+profile.id+'-'+profile.branch_id} shown={page==='cashboxes'}><CashboxBalances profile={profile} isVisible={page==='cashboxes'}/></RetainedPage>}
{isManagerRole(profile.role)&&<RetainedPage key={'wallets-'+profile.id+'-'+profile.branch_id} shown={page==='wallets'}><WalletHub profile={profile} targetRecordId={page==='wallets'?moduleTargetRecordId:null}/></RetainedPage>}
{false&&<RetainedPage key={'problems-'+profile.id+'-'+profile.branch_id} shown={page==='module'&&active==='problems'}><ProblemSolutions profile={profile} targetRecordId={page==='module'&&active==='problems'?moduleTargetRecordId:null}/></RetainedPage>}
{isManagerRole(profile.role)&&<RetainedPage key={'file-'+profile.id+'-'+profile.branch_id} shown={page==='file'}><FileCenter profile={profile} logout={logout} isVisible={page==='file'}/></RetainedPage>}
{isManagerRole(profile.role)&&<RetainedPage key={'catalog-'+profile.id+'-'+profile.branch_id} shown={page==='catalog'}><ItemCatalog profile={profile}/></RetainedPage>}
{['delivery','nutrition','warehouse'].filter(canAccess).map(type=>{const shown=page==='operations'&&active===type;return <RetainedPage key={type+'-'+profile.id+'-'+profile.branch_id} shown={shown} screen={type}><Operations type={type} profile={profile} initialView={operationsNavigation.type===type?operationsInitialView:'home'} targetRecordId={operationsNavigation.type===type?operationsTargetRecordId:null} isVisible={shown} navigationRequest={operationsNavigation.type===type?operationsNavigation.id:0}/></RetainedPage>})}
 {page==='profile'&&<><div className="page-title"><div><small>الحساب</small><h1>الملف الشخصي</h1><p>بيانات حسابك وارتباطك التشغيلي.</p></div></div><section className="profile"><div className="profile-avatar">{first[0]}</div><h2>{profile.full_name}</h2><span>{profile.role}</span><hr/><p>اسم المستخدم: {session.user.email?.split("@")[0]}</p><p>حالة الحساب: نشط</p><button className="soft" onClick={logout}><LogOut/> تسجيل الخروج</button></section></>}
{canAccess('department_invoice_matches')&&page==='department_invoice_matches'&&<DepartmentInvoiceMatches profile={profile}/>}
{canAccess('cashier_reconciliation')&&page==='cashier_reconciliation'&&<CashierReconciliation profile={profile} onChanged={loadDashboardStats}/>}
{canAccess('team_messages')&&page==='team_messages'&&<TeamMessages profile={profile} targetId={teamTarget} onChanged={loadDashboardStats} onCall={teamCall.start} callActive={!!teamCall.view}/>}
{isManagerRole(profile.role)&&page==='pending'&&<PendingEntries profile={profile} type={pendingType} onChanged={loadDashboardStats}/>}

{canAccess('reports')&&<RetainedPage key={'reports-'+profile.id+'-'+profile.branch_id} shown={page==='reports'}><ReportCenter key={reportSection+'-'+reportLocked} profile={profile} initialSection={reportSection} locked={reportLocked} onBack={returnFromReport} canAccess={id=>id==='cashboxes'?isManagerRole(profile.role)||!!profile.cash_box_id:['wallets','catalog'].includes(id)?isManagerRole(profile.role):canAccess(id)} isVisible={page==='reports'} manufacturingReady={manufacturingReviewSync.ready}/></RetainedPage>}
</main></div><nav className="mobile-nav"><div className="notification-wrap mobile-notification"><button className={notificationsOpen?'on':''} aria-label="الإشعارات" onClick={()=>{NotificationsOpen(x=>!x);if(!notifications.length)loadNotifications()}}><Bell/>الإشعارات{notifications.some(n=>!n.read_at)&&<b className="notification-count">{notifications.filter(n=>!n.read_at).length}</b>}</button>{notificationsOpen&&<div className="notification-panel"><div className="notification-panel-head"><b>الإشعارات</b><button onClick={markAllNotificationsRead}>تحديد الكل كمقروء</button></div>{notifications.length?notifications.map(n=><button key={n.id} className={'notification-item '+(!n.read_at?'unread':'')} onClick={()=>openNotification(n)}><b>{n.title}</b><span>{n.body}</span><small>{new Date(n.created_at).toLocaleString('ar-YE')}</small></button>):<p className="notification-empty">لا توجد إشعارات حتى الآن.</p>}</div>}</div><button onClick={()=>{T('home');A(null)}} className={page==='home'?'on':''}><Home/>الرئيسية</button>{isManagerRole(profile.role)?<button onClick={()=>T('file')} className={page==='file'?'on':''}><FileText/>الملف</button>:<button onClick={()=>T('profile')} className={page==='profile'?'on':''}><UserRound/>حسابي</button>}{canAccess('reports')&&<button onClick={()=>openReport('all')} className={page==='reports'?'on':''}><ChartNoAxesCombined/>التقارير</button>}</nav>
{modal&&<div className="overlay violation-create-overlay" onClick={()=>M(false)}><section className="modal operation-form violation-create-panel" onClick={e=>e.stopPropagation()}><form onSubmit={save}><div className="modal-head"><div><small>{editingViolation?'تعديل سجل':'إضافة سجل جديد'}</small><h2>{active==='violations'?'بيان المخالفة':active==='warehouse'?'طلب بضاعة':'إنشاء '+current.title}</h2></div><button type="button" onClick={()=>{M(false);EditingViolation(null)}}><CloseIcon/></button></div>{active==='violations'?<><label>اسم المخالف<input required value={form.subject} onChange={e=>F({...form,subject:e.target.value})} placeholder="اكتب اسم المخالف"/></label><label>تفاصيل المخالفة<textarea required rows="4" value={form.description} onChange={e=>F({...form,description:e.target.value})} placeholder="اكتب تفاصيل المخالفة بوضوح…"/></label><label>مبلغ المخالفة<MoneyInput required type="number" min="0" step="0.01" inputMode="decimal" value={form.fine_amount} onChange={e=>F({...form,fine_amount:e.target.value})} placeholder="أدخل مبلغ المخالفة"/></label><label>رفع صورة أو فيديو<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" onChange={e=>{const file=e.target.files?.[0]||null;if(file&&file.size>50*1024*1024){X('حجم الملف يجب ألا يتجاوز 50 ميجابايت');e.target.value='';ViolationFile(null);return}X('');ViolationFile(file)}}/>{violationFile&&<small className="violation-file-name">{violationFile.name} · {(violationFile.size/1024/1024).toFixed(1)} MB</small>}<small className="hint">الحد الأقصى لحجم الملف 50 ميجابايت.</small></label><div className="auto-note">سيتم تسجيل الفرع ووقت المخالفة واسم المستخدم الذي سجّلها تلقائياً.</div></>:active==='warehouse'?<label>الأصناف والكميات المطلوبة<textarea rows="4" value={form.notes} onChange={e=>F({...form,notes:e.target.value})} placeholder="اكتب الأصناف والكميات المطلوبة…"/></label>:<><label>اسم المستلم / الجهة<input value={form.customer} onChange={e=>F({...form,customer:e.target.value})}/></label><label>الإجمالي<MoneyInput type="number" min="0" step=".01" value={form.total} onChange={e=>F({...form,total:e.target.value})}/></label><label>ملاحظات<textarea rows="3" value={form.notes} onChange={e=>F({...form,notes:e.target.value})}/></label><div className="auto-note"><CheckCircle2/> الفرع والقسم والصندوق تؤخذ تلقائياً من ملفك الوظيفي.</div></>}{error&&<div className="alert">{error}</div>}<div className="modal-actions"><button type="button" className="soft" onClick={()=>M(false)}>إلغاء</button><button className="primary" disabled={busy}>{busy?'جارٍ الحفظ…':active==='violations'?(editingViolation?'حفظ تعديل المخالفة':'حفظ المخالفة'):'حفظ العملية'}</button></div></form></section></div>}{toast&&<div className="toast">{toast}</div>}{greeting&&createPortal(<div className="romansiah-greeting-top" role="status">{greeting}</div>,document.body)}<TeamCallOverlay call={teamCall}/></div>
}
createRoot(document.getElementById('root')).render(<App/>);
