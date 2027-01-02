import {useManufacturingReviewRevision} from './manufacturing-review-sync.js';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ClipboardPaste,Check} from 'lucide-react';
import {supabase} from './supabase';
import {fetchManufacturingPeriodRows} from './manufacturing-period';
import {buildPasteCatalog,parseSalesPaste,matchSalesPaste} from './sales-paste';
import {buildPosImport} from './pos-sales';
import PosSalesDetails from './pos-sales-details';
import PosSalesDayDelete from './pos-sales-day-delete';

export default function SalesPasteEntry({profile,department,departments,date,busy,setBusy,onSaved}){
 const formRevision=useManufacturingReviewRevision();
 const [scope,Scope]=useState(department),[paste,Paste]=useState(''),[choices,Choices]=useState({}),[catalog,Catalog]=useState([]),[loading,Loading]=useState(true),[error,ErrorText]=useState(''),[notice,Notice]=useState('');
 const saving=useRef(false);
 const [savedOpen,SavedOpen]=useState(false),[savedRows,SavedRows]=useState([]),[savedLoading,SavedLoading]=useState(false),[savedError,SavedError]=useState(''),[savedRevision,SavedRevision]=useState(0);
 useEffect(()=>{if(!savedOpen||!date)return;let live=true;SavedLoading(true);SavedError('');
  fetchManufacturingPeriodRows(()=>supabase.from('pos_sales_daily').select('*').eq('branch_id',profile.branch_id),'sale_date',date).then(r=>{if(!live)return;if(r.error){SavedError(r.error.message);SavedRows([])}else SavedRows(r.data||[])}).catch(e=>{if(live){SavedError(e.message);SavedRows([])}}).finally(()=>{if(live)SavedLoading(false)});return()=>{live=false};
 },[savedOpen,date,profile.branch_id,savedRevision]);
 useEffect(()=>{
  let active=true;
  async function load(){
   Loading(true);ErrorText('');
   try{
    const rows=[];
    for(let offset=0;;offset+=500){
     const {data,error}=await supabase.from('manufacturing_recipes').select('id,department,product_name,output_quantity,output_unit,is_active,manufacturing_recipe_materials(material_name,standard_quantity,standard_unit)').eq('branch_id',profile.branch_id).eq('is_active',true).order('id').range(offset,offset+499);
     if(error)throw error;rows.push(...(data||[]));if((data||[]).length<500)break;
    }
    if(active)Catalog(buildPasteCatalog(departments,rows));
   }catch(e){if(active)ErrorText(e.message||'تعذر تحميل أصناف المبيعات');}
   finally{if(active)Loading(false);}
  }
  load();return()=>{active=false};
 },[profile.branch_id,formRevision]);
 const matched=useMemo(()=>matchSalesPaste(parseSalesPaste(paste),catalog,scope,choices,{allowNew:true}),[paste,catalog,scope,choices]);
 const invalid=matched.filter(r=>r.error).length;
 const approximate=matched.filter(r=>!r.error&&['format','approximate'].includes(r.matchType)).length;
 const missing=matched.filter(r=>!r.error&&!r.isService&&(r.newItem||!r.selected?.has_standard)).length;
 const converted=matched.filter(r=>!r.error&&r.portionFactor!==1).length;
 async function save(){
  if(saving.current||busy||loading||error||!date||!matched.length||invalid)return;
  saving.current=true;setBusy(true);Notice('');
  try{
   const {data,error}=await fetchManufacturingPeriodRows(()=>supabase.from('consumption_daily_sales').select('id,department,product_name,sale_date,source_kind,quantity,unit').eq('branch_id',profile.branch_id).eq('source_kind','manual'),'sale_date',date);
   if(error)throw error;
   const payload=buildPosImport(matched,data||[],scope,date);
   if(!payload.length){Notice('لا توجد مبيعات للحفظ.');return;}
   if(!window.confirm('حفظ '+payload.length+' صنف بتاريخ '+date+'؟ سيتم اعتماد المبيعات والأسعار والإجماليات، وتحديث السجلات السابقة لنفس الاسم والوحدة والتاريخ، والكميات المرتبطة بمعايير الاستهلاك. الأصناف بلا معيار تبقى في المبيعات دون اختراع معيار.'))return;
   const result=await supabase.rpc('import_pos_sales',{p_date:date,p_rows:payload});
   if(result.error)throw result.error;if(result.data?.success!==true)throw Error('لم يتم تأكيد حفظ المبيعات');
   Paste('');Choices({});SavedOpen(true);SavedRevision(x=>x+1);window.dispatchEvent(new Event('romansiah:pos-sales-changed'));Notice('تم حفظ '+payload.length+' صنف بنجاح في '+new Set(payload.map(p=>p.group_key)).size+' مجموعة.');
   await onSaved();
  }catch(e){Notice(e.message||'تعذر حفظ المبيعات');}
  finally{saving.current=false;setBusy(false);}
 }
 return <div className="stocktake-form" dir="rtl">
  <h3><ClipboardPaste size={20}/> إنشاء كمية جديدة بالنسخ واللصق</h3>
  <div className="stocktake-filters"><label>فلتر القسم<select aria-label="فلتر القسم" value={scope} disabled={busy} onChange={e=>{Scope(e.target.value);Choices({});Notice('')}}><option value="">كل الأقسام — توزيع تلقائي</option>{departments.map(d=><option key={d} value={d}>{d}</option>)}</select></label></div>
  <label style={{display:'grid',gap:8}}>الصق أصناف المبيعات وكميات البيع
   <textarea aria-label="أصناف المبيعات وكميات البيع" rows={7} value={paste} disabled={busy||loading||!!error} onChange={e=>{Paste(e.target.value);Choices({});Notice('')}} placeholder={'الصق تقرير المبيعات كاملاً، حتى لو بدأ بالإجمالي وانتهى بمجموعة الصنف.\nمثال (الجدول المعكوس):\n9500\t500\t19\t0\t19\tسندوتش\tشاورما عربي أبو 500\tالشاورما'} style={{width:'100%',resize:'vertical',padding:12,border:'1px solid #d8ded9',borderRadius:12,font:'inherit'}}/>
  </label>
  <p className="auto-note">يدعم التقرير الكامل بالترتيبين: المجموعة أولاً أو الإجمالي أولاً، ويحفظ الكمية الفعلية وسعر البيع والإجمالي، ويتجاهل سطر الإجمالي العام. تُجمّع الأسطر المكررة، وتُستبدل الكمية اليومية السابقة بعد التأكيد. تُقبل الأخطاء الإملائية البسيطة. تُحفظ الأصناف والمجموعات الجديدة في سجل المبيعات، ويظهر تنبيه عند غياب معيار الاستهلاك.</p>
  {approximate>0&&<p className="auto-note" role="status">{approximate} صنف مطابق تقريبياً — راجع الأسماء المقابلة قبل الحفظ.</p>}
  {missing>0&&<p className="auto-note" role="status">{missing} صنف ليس له معايير استهلاك؛ يمكن اعتماد مبيعاته دون احتساب معيار غير موجود.</p>}
  {converted>0&&<p className="auto-note" role="status">{converted} صنف تم تحويل كميته إلى وحدة معيار الاستهلاك.</p>}
  {loading&&<p role="status">جارٍ تحميل أصناف المبيعات...</p>}{error&&<p className="alert" role="alert">{error}</p>}
  {matched.length>0&&<><h3>معاينة قبل الحفظ — {matched.length-invalid} مطابق / {invalid} يحتاج مراجعة</h3>
   <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>السطر</th><th>الصنف المنسوخ</th><th>القسم والصنف المطابق</th><th>الكمية الفعلية المنسوخة</th><th>وحدة البيع</th><th>الكمية المحتسبة للمعيار</th><th>وحدة المعيار</th><th>سعر البيع</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>
    {matched.map(r=><tr key={r.id}><td>{r.id}</td><td>{r.name}</td><td>{r.candidates.length>1?<select aria-label={'مطابقة السطر '+r.id} disabled={busy} value={r.newItem?'__new__':r.selected?r.selected.department+'\0'+r.selected.product_name:''} onChange={e=>Choices(old=>({...old,[r.id]:e.target.value}))}><option value="">اختر المطابقة</option><option value="__new__">اعتماد كصنف جديد</option>{r.candidates.map(c=><option key={c.department+'\0'+c.product_name} value={c.department+'\0'+c.product_name}>{c.department} — {c.product_name}</option>)}</select>:r.selected?r.selected.department+' — '+r.selected.product_name:r.newItem?(r.department||scope)+' — '+r.name:'—'}</td><td>{r.quantity??'—'}</td><td>{r.sourceUnit||'—'}</td><td>{r.standardQuantity!=null?Number(r.standardQuantity.toFixed(6)):'—'}{r.portionFactor!==1&&<small style={{display:'block'}}>× {r.portionFactor}</small>}</td><td>{r.selected?.unit||'—'}</td><td>{r.unitPrice??'—'}</td><td>{r.lineTotal??'—'}</td><td style={{color:r.error?'#a52b2b':r.isService?'#16633c':r.newItem||!r.selected?.has_standard?'#96610a':['format','approximate'].includes(r.matchType)?'#96610a':'#16633c'}}>{r.error||(r.isService?'سلعة خدمية — لا تتطلب معياراً':r.newItem||!r.selected?.has_standard?'مطابق — ليس له معايير استهلاك':r.quantity===0?'صفر — لا تسجل مبيعات جديدة':r.portionFactor!==1?'محول إلى وحدة المعيار':r.matchType==='exact'||r.matchType==='portion'?'مطابق':'مطابق تقريبياً')}</td></tr>)}
   </tbody></table></div></>}
  <div className="stocktake-actions"><button type="button" className="primary" disabled={busy||loading||!!error||!date||!matched.length||!!invalid} onClick={save}><Check/> {busy?'جارٍ الحفظ…':'حفظ المبيعات'}</button></div>
  {notice&&<p className="auto-note" role="status">{notice}</p>}
  <div className="stocktake-actions"><button type="button" className="soft" disabled={busy||!date} onClick={()=>SavedOpen(x=>!x)}>{savedOpen?'إخفاء المبيعات المحفوظة':'عرض المبيعات المنسوخة المحفوظة لهذا اليوم'}</button></div>
  {savedOpen&&<><h3>المبيعات المنسوخة المحفوظة — {date} (كل الأقسام)</h3>{savedError&&<p className="alert">{savedError}</p>}{savedLoading?<p>جارٍ التحميل...</p>:<><PosSalesDayDelete date={date} rows={savedRows} disabled={busy} onChanged={async()=>{SavedRevision(x=>x+1);await onSaved?.()}}/><PosSalesDetails rows={savedRows} canEdit={true} disabled={busy} onChanged={async()=>{SavedRevision(x=>x+1);await onSaved?.()}}/></>}</>}

 </div>;
}
