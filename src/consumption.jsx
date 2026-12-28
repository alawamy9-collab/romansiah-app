import React,{useEffect,useMemo,useState} from 'react';
import {supabase} from './supabase';
import './consumption.css';
import {RefreshCw,Plus,ClipboardList,Boxes,Calculator,AlertTriangle,CheckCircle2,Trash2} from 'lucide-react';

const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:3});
const kgUnits=['كيلو','كجم','كغ','kg'];
const gUnits=['جرام','غرام','جم','g'];
const factor=u=>kgUnits.includes(String(u||'').toLowerCase())?1000:1;
const unitFamily=u=>kgUnits.includes(String(u||'').toLowerCase())||gUnits.includes(String(u||'').toLowerCase())?'weight':String(u||'').trim();

export default function Consumption({profile}){
 const [mode,Mode]=useState('day'),[date,DateValue]=useState(today()),[month,Month]=useState(today().slice(0,7));
 const [recipes,Recipes]=useState([]),[sales,Sales]=useState([]),[issues,Issues]=useState([]),[loading,Loading]=useState(false),[saving,Saving]=useState(false),[error,ErrorMsg]=useState(''),[success,Success]=useState('');
 const [saleForm,SaleForm]=useState({department:'',product_name:'',quantity:'',unit:'وحدة بيع'});
 const [issueForm,IssueForm]=useState({department:'',material_name:'',issued_quantity:'',unit:'',notes:''});
 const from=mode==='month'?month+'-01':date;
 const to=mode==='month'?month+'-'+String(new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()).padStart(2,'0'):date;
 const departments=useMemo(()=>[...new Set(recipes.map(r=>r.department))].sort((a,b)=>a.localeCompare(b,'ar')),[recipes]);
 const products=useMemo(()=>recipes.filter(r=>!saleForm.department||r.department===saleForm.department),[recipes,saleForm.department]);
 const materials=useMemo(()=>{const m=new Map();recipes.forEach(r=>(r.materials||[]).forEach(x=>{if(!m.has(x.material_name))m.set(x.material_name,x.standard_unit)}));return [...m.entries()].map(([name,unit])=>({name,unit})).sort((a,b)=>a.name.localeCompare(b.name,'ar'))},[recipes]);
 const report=useMemo(()=>{
  const recipeMap=new Map(recipes.map(r=>[r.product_name,r]));
  const totals=new Map();
  const add=(name,qty,unit,kind)=>{
   const key=name+'¦'+unitFamily(unit);
   const old=totals.get(key)||{name,unit,expected:0,issued:0,unitMismatch:false};
   if(kind==='expected')old.expected+=Number(qty||0)*factor(unit);
   else old.issued+=Number(qty||0)*factor(unit);
   totals.set(key,old);
  };
  sales.forEach(s=>{const r=recipeMap.get(s.product_name);if(!r)return;(r.materials||[]).forEach(m=>add(m.material_name,Number(s.quantity)*Number(m.standard_quantity)/Number(r.output_quantity||1),m.standard_unit,'expected'))});
  issues.forEach(i=>add(i.material_name,i.issued_quantity,i.unit,'issued'));
  const rows=[...totals.values()].map(x=>{const scale=unitFamily(x.unit)==='weight'?1:1;const unit=unitFamily(x.unit)==='weight'?'جرام':x.unit;const expected=x.expected/scale,issued=x.issued/scale;return {...x,unit,expected,issued,difference:issued-expected}});
  return rows.sort((a,b)=>a.name.localeCompare(b.name,'ar'));
 },[recipes,sales,issues]);
 const matchedSales=useMemo(()=>sales.filter(s=>recipes.some(r=>r.product_name===s.product_name)),[sales,recipes]);
 const unmatchedSales=useMemo(()=>sales.filter(s=>!recipes.some(r=>r.product_name===s.product_name)),[sales,recipes]);
 async function load(){
  Loading(true);ErrorMsg('');Success('');
  try{
   const [rr,ss,ii,inv]=await Promise.all([
    supabase.from('manufacturing_recipes').select('id,department,product_name,output_quantity,output_unit,manufacturing_recipe_materials(material_name,standard_quantity,standard_unit)').eq('branch_id',profile.branch_id).eq('is_active',true).order('department').order('product_name'),
    supabase.from('consumption_daily_sales').select('id,sale_date,department,product_name,quantity,unit,source_kind').eq('branch_id',profile.branch_id).gte('sale_date',from).lte('sale_date',to),
    supabase.from('consumption_material_issues').select('id,issue_date,department,material_name,issued_quantity,unit,notes').eq('branch_id',profile.branch_id).gte('issue_date',from).lte('issue_date',to),
    supabase.from('invoices').select('id,issue_date,invoice_type,status,invoice_items(item_name,quantity,unit)').eq('branch_id',profile.branch_id).gte('issue_date',from).lte('issue_date',to).in('invoice_type',['delivery','nutrition']).in('status',['printed','completed','delivered'])
   ]);
   const e=rr.error||ss.error||ii.error||inv.error;if(e)throw e;
   const mapped=(rr.data||[]).map(r=>({...r,materials:r.manufacturing_recipe_materials||[]}));
   Recipes(mapped);
   const manual=(ss.data||[]).map(x=>({...x,source_kind:'manual'}));
   const invoiceSales=[];
   (inv.data||[]).forEach(invoice=>(invoice.invoice_items||[]).forEach(item=>{
    const recipe=mapped.find(r=>r.product_name===item.item_name);
    if(recipe)invoiceSales.push({id:invoice.id+'-'+item.item_name,sale_date:invoice.issue_date,department:recipe.department,product_name:item.item_name,quantity:Number(item.quantity||0),unit:item.unit||recipe.output_unit,source_kind:'invoice'});
   })));
   const grouped=new Map();
   invoiceSales.forEach(x=>{const k=x.sale_date+'¦'+x.department+'¦'+x.product_name;const v=grouped.get(k)||{...x,quantity:0};v.quantity+=x.quantity;grouped.set(k,v)});
   Sales([...manual,...grouped.values()]);
   Issues(ii.data||[]);
   if(!mapped.length)ErrorMsg('لا توجد وصفات نشطة مسجلة حتى الآن.');
  }catch(e){ErrorMsg(e.message||'تعذر تحميل بيانات الاستهلاك')}
  finally{Loading(false)}
 }
 useEffect(()=>{load()},[profile.branch_id,from,to]);
 async function saveSale(e){
  e.preventDefault();if(!saleForm.product_name||Number(saleForm.quantity)<=0)return;
  Saving(true);ErrorMsg('');Success('');
  try{
   const recipe=recipes.find(r=>r.product_name===saleForm.product_name);
   const {error}=await supabase.from('consumption_daily_sales').upsert({branch_id:profile.branch_id,sale_date:date,department:recipe.department,product_name:recipe.product_name,quantity:Number(saleForm.quantity),unit:saleForm.unit||recipe.output_unit,source_kind:'manual',created_by:profile.id},{onConflict:'branch_id,sale_date,department,product_name,source_kind'});
   if(error)throw error;SaleForm({...saleForm,quantity:''});Success('تم حفظ كمية المبيعات');await load();
  }catch(e){ErrorMsg(e.message||'تعذر حفظ المبيعات')}finally{Saving(false)}
 }
 async function saveIssue(e){
  e.preventDefault();if(!issueForm.material_name||Number(issueForm.issued_quantity)<0||issueForm.issued_quantity==='')return;
  Saving(true);ErrorMsg('');Success('');
  try{
   const {error}=await supabase.from('consumption_material_issues').insert({branch_id:profile.branch_id,issue_date:date,department:issueForm.department||null,material_name:issueForm.material_name,issued_quantity:Number(issueForm.issued_quantity),unit:issueForm.unit,notes:issueForm.notes||null,created_by:profile.id});
   if(error)throw error;IssueForm({...issueForm,issued_quantity:'',notes:''});Success('تم تسجيل الكمية المنصرفة');await load();
  }catch(e){ErrorMsg(e.message||'تعذر تسجيل الصرف')}finally{Saving(false)}
 }
 async function removeSale(id){if(!window.confirm('حذف سجل المبيعات اليدوي؟'))return;const {error}=await supabase.from('consumption_daily_sales').delete().eq('id',id);if(error)ErrorMsg(error.message);else await load()}
 async function removeIssue(id){if(!window.confirm('حذف سجل الصرف؟'))return;const {error}=await supabase.from('consumption_material_issues').delete().eq('id',id);if(error)ErrorMsg(error.message);else await load()}
 const totalExpected=report.reduce((s,x)=>s+x.expected,0),totalIssued=report.reduce((s,x)=>s+x.issued,0);
 return <div className="consumption-page">
  <div className="consumption-head"><div><small>متابعة الاستهلاك الفعلي والنظري</small><h1>تقارير استهلاك المواد</h1><p>احتساب الاستهلاك من الوصفات ومقارنته بكميات الصرف المسجلة.</p></div><button className="soft" onClick={load} disabled={loading}><RefreshCw size={16}/> تحديث</button></div>
  <section className="consumption-filters"><label>نوع التقرير<select value={mode} onChange={e=>Mode(e.target.value)}><option value="day">يومي</option><option value="month">شهري</option></select></label>{mode==='day'?<label>التاريخ<input type="date" value={date} onChange={e=>DateValue(e.target.value)}/></label>:<label>الشهر<input type="month" value={month} onChange={e=>Month(e.target.value)}/></label>}<span>الفترة: {from} — {to}</span></section>
  <section className="consumption-stats"><article><small>الاستهلاك النظري</small><b>{fmt(totalExpected)}</b><em>مجموع كميات المواد المحسوبة</em></article><article><small>إجمالي المنصرف</small><b>{fmt(totalIssued)}</b><em>مجموع الكميات المدخلة</em></article><article><small>عدد المواد</small><b>{report.length}</b><em>مواد لها استهلاك أو صرف</em></article><article><small>مبيعات مطابقة للوصفات</small><b>{matchedSales.length}</b><em>من أصل {sales.length} سجل مبيعات</em></article></section>
  {error&&<div className="consumption-alert"><AlertTriangle size={16}/>{error}</div>}{success&&<div className="consumption-success"><CheckCircle2 size={16}/>{success}</div>}
  <div className="consumption-grid">
   <section className="consumption-panel"><h2><ClipboardList size={19}/> تسجيل المبيعات اليومية</h2><p>تُقرأ فواتير التوصيل والتغذية المطبوعة تلقائياً، وأدخل هنا مبيعات الأقسام التي لا تصدر فواتير من التطبيق.</p><form onSubmit={saveSale}><label>القسم<select value={saleForm.department} onChange={e=>SaleForm({...saleForm,department:e.target.value,product_name:''})}><option value="">اختر القسم</option>{departments.map(d=><option key={d}>{d}</option>)}</select></label><label>الصنف<select required value={saleForm.product_name} onChange={e=>{const r=recipes.find(x=>x.product_name===e.target.value);SaleForm({...saleForm,product_name:e.target.value,unit:r?.output_unit||'وحدة بيع'})}}><option value="">اختر الصنف</option>{products.map(r=><option key={r.id} value={r.product_name}>{r.product_name}</option>)}</select></label><label>الكمية المباعة<input required type="number" min="0.001" step="0.001" value={saleForm.quantity} onChange={e=>SaleForm({...saleForm,quantity:e.target.value})}/></label><button className="primary" disabled={saving||!saleForm.product_name}><Plus size={16}/> حفظ المبيعات</button></form>
    <div className="consumption-mini-list">{sales.map(s=><div key={s.id}><span>{s.product_name}<small>{s.department} · {s.sale_date} · {s.source_kind==='invoice'?'من فاتورة':'إدخال يدوي'}</small></span><b>{fmt(s.quantity)}</b>{s.source_kind==='manual'&&<button onClick={()=>removeSale(s.id)} aria-label="حذف"><Trash2 size={14}/></button>}</div>)}{!sales.length&&<p className="empty">لا توجد مبيعات في هذه الفترة.</p>}</div>
   </section>
   <section className="consumption-panel"><h2><Boxes size={19}/> تسجيل المواد المنصرفة</h2><p>سجّل كل مادة كما صُرفت من المخزن، مع الكمية والوحدة المستخدمة.</p><form onSubmit={saveIssue}><label>القسم<select value={issueForm.department} onChange={e=>IssueForm({...issueForm,department:e.target.value})}><option value="">صرف عام / غير محدد</option>{departments.map(d=><option key={d}>{d}</option>)}</select></label><label>المادة<select required value={issueForm.material_name} onChange={e=>{const m=materials.find(x=>x.name===e.target.value);IssueForm({...issueForm,material_name:e.target.value,unit:m?.unit||''})}}><option value="">اختر المادة</option>{materials.map(m=><option key={m.name} value={m.name}>{m.name} ({m.unit})</option>)}</select></label><label>الكمية المنصرفة<input required type="number" min="0" step="0.001" value={issueForm.issued_quantity} onChange={e=>IssueForm({...issueForm,issued_quantity:e.target.value})}/></label><label>الوحدة<input required value={issueForm.unit} onChange={e=>IssueForm({...issueForm,unit:e.target.value})}/></label><label>ملاحظات<input value={issueForm.notes} onChange={e=>IssueForm({...issueForm,notes:e.target.value})}/></label><button className="primary" disabled={saving||!issueForm.material_name}><Plus size={16}/> حفظ الصرف</button></form>
    <div className="consumption-mini-list">{issues.map(i=><div key={i.id}><span>{i.material_name}<small>{i.department||'صرف عام'} · {i.issue_date}</small></span><b>{fmt(i.issued_quantity)} {i.unit}</b><button onClick={()=>removeIssue(i.id)} aria-label="حذف"><Trash2 size={14}/></button></div>)}{!issues.length&&<p className="empty">لا توجد كميات صرف في هذه الفترة.</p>}</div>
   </section>
  </div>
  <section className="consumption-panel consumption-report"><h2><Calculator size={19}/> مقارنة الاستهلاك النظري بالمنصرف</h2><p>الفرق الموجب يعني صرفاً زائداً عن المعيار، والسالب يعني أن المنصرف أقل من الاستهلاك النظري.</p><div className="table-scroll"><table><thead><tr><th>المادة</th><th>الاستهلاك النظري</th><th>المنصرف</th><th>الفرق</th><th>الحالة</th></tr></thead><tbody>{report.map(x=><tr key={x.name+'-'+x.unit}><td>{x.name}</td><td>{fmt(x.expected)} {x.unit}</td><td>{fmt(x.issued)} {x.unit}</td><td className={x.difference>0?'variance-high':x.difference<0?'variance-low':''}>{fmt(x.difference)} {x.unit}</td><td>{Math.abs(x.difference)<0.0005?'متطابق':x.difference>0?'صرف زائد':'المنصرف أقل'}</td></tr>)}{!report.length&&<tr><td colSpan="5">أدخل المبيعات وكميات الصرف لعرض المقارنة.</td></tr>}</tbody></table></div>
   {unmatchedSales.length>0&&<div className="consumption-alert"><AlertTriangle size={16}/> توجد مبيعات لا تطابق أسماء الوصفات المسجلة: {unmatchedSales.map(x=>x.product_name).join('، ')}. لن تدخل في الاستهلاك النظري حتى تُضاف وصفتها أو يُصحح اسم الصنف.</div>}
  </section>
 </div>;
}
