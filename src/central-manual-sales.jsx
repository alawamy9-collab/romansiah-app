import {useManufacturingReviewRevision} from './manufacturing-review-sync.js';
import React,{useEffect,useMemo,useState} from 'react';
import {Plus,Pencil,Trash2,Check,X} from 'lucide-react';
import {supabase} from './supabase';
import {fetchManufacturingPeriodRows} from './manufacturing-period';
import {departmentSalesCatalog,salesPasteKey} from './sales-paste';
import {departmentReportName,departmentProductName,departmentStorageName} from './manufacturing-departments';
import {SALE_DEPARTMENTS} from './pos-sales';
const key=(d,n)=>departmentReportName(d)+'¦'+salesPasteKey(departmentProductName(d,n));
async function fetchRecipes(branch){
 const data=[];for(let offset=0;;offset+=500){
  const r=await supabase.from('manufacturing_recipes').select('id,department,product_name,output_quantity,output_unit,is_active,manufacturing_recipe_materials(material_name,standard_quantity,standard_unit)').eq('branch_id',branch).eq('is_active',true).order('id').range(offset,offset+499);
  if(r.error)return r;data.push(...(r.data||[]));if((r.data||[]).length<500)return {data,error:null};
 }
}
export default function CentralManualSales({profile,date,disabled,onChanged}){
 const formRevision=useManufacturingReviewRevision();
 const [department,Department]=useState(SALE_DEPARTMENTS[0]),[recipes,Recipes]=useState([]),[rows,Rows]=useState([]),[mapped,Mapped]=useState([]),[selected,Selected]=useState(''),[quantity,Quantity]=useState(''),[editing,Editing]=useState(null),[revision,Revision]=useState(0),[busy,Busy]=useState(false),[message,Message]=useState(''),[error,ErrorText]=useState('');
 useEffect(()=>{let active=true;async function load(){
  Busy(true);ErrorText('');
  try{
   const [r,s,m]=await Promise.all([
    fetchRecipes(profile.branch_id),
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_daily_sales').select('id,department,product_name,unit,quantity,sale_date,source_kind').eq('branch_id',profile.branch_id).eq('source_kind','manual'),'sale_date',date),
    fetchManufacturingPeriodRows(()=>supabase.from('pos_sales_daily').select('id,mapped_department,mapped_product').eq('branch_id',profile.branch_id).not('mapped_department','is',null),'sale_date',date)
   ]);
   if(r.error||s.error||m.error)throw r.error||s.error||m.error;
   if(active){Recipes(r.data||[]);Rows(s.data||[]);Mapped(m.data||[]);}
  }catch(e){if(active){ErrorText(e.message||'تعذر تحميل المبيعات');Rows([]);Mapped([]);Recipes([])}}finally{if(active)Busy(false);}
 }if(date)load();return()=>{active=false}},[profile.branch_id,date,revision]);
 const catalog=useMemo(()=>departmentSalesCatalog(department,recipes,true),[department,recipes,formRevision]);
 const posKeys=new Set(mapped.map(r=>key(r.mapped_department,r.mapped_product)));
 const visible=rows.filter(r=>departmentReportName(r.department)===department&&!posKeys.has(key(r.department,r.product_name)));
 const item=catalog.find(r=>r.product_name===selected);
 function reset(){Editing(null);Selected('');Quantity('');}
 async function save(remove=false,row=editing){
  if(disabled||busy||!date)return;
  if(remove&&!window.confirm('حذف سجل المبيعات اليدوي لهذا الصنف بتاريخ '+date+'؟'))return;
  if(!remove&&(!Number.isFinite(Number(quantity))||Number(quantity)<=0||(!row&&!item))){ErrorText('اختر الصنف وأدخل كمية صحيحة.');return;}
  const chosen=row||{department:departmentStorageName(department),product_name:item.product_name,unit:item.output_unit};
  const k=key(chosen.department,chosen.product_name);
  if(posKeys.has(k)){ErrorText('الصنف مرتبط بالمبيعات المنسوخة لهذا اليوم؛ عدّله في البيان التفصيلي.');return;}
  const existing=row||rows.find(r=>key(r.department,r.product_name)===k);
  if(!remove&&!row&&existing){ErrorText('الصنف مسجل سابقاً لهذا اليوم؛ استخدم زر التعديل بجانبه.');return;}
  Busy(true);ErrorText('');Message('');
  try{
   const {data,error}=await supabase.rpc('save_central_manual_sale',{p_date:date,p_department:chosen.department,p_product:chosen.product_name,p_unit:chosen.unit,p_quantity:remove?null:Number(quantity),p_existing_id:row?.id||null,p_expected_quantity:row?Number(row.quantity):null});
   if(error)throw error;if(!data?.success)throw Error('لم يتم تأكيد الحفظ');
   reset();Message(remove?'تم حذف سجل المبيعات اليدوي.':'تم حفظ المبيعات اليدوية.');
   Revision(x=>x+1);window.dispatchEvent(new Event('romansiah:pos-sales-changed'));await onChanged?.();
  }catch(e){ErrorText(e.message||'تعذر حفظ المبيعات');}finally{Busy(false);}
 }
 return <section className="stocktake-form">
  <h3>إنشاء كمية جديدة بالإدخال</h3>
  <div className="stocktake-filters"><label>القسم<select value={department} disabled={busy||disabled} onChange={e=>{Department(e.target.value);reset();ErrorText('')}}>{SALE_DEPARTMENTS.map(d=><option key={d}>{d}</option>)}</select></label>
  <label>الصنف<select value={selected} disabled={busy||disabled||!!editing} onChange={e=>Selected(e.target.value)}><option value="">اختر الصنف</option>{catalog.map(r=><option key={r.product_name} value={r.product_name}>{r.product_name} — {r.output_unit}</option>)}</select></label>
  <label>الكمية المباعة<input type="number" min="0.001" step="any" value={quantity} disabled={busy||disabled} onChange={e=>Quantity(e.target.value)}/></label></div>
  <div className="stocktake-actions"><button type="button" className="primary" disabled={busy||disabled||!date||(!editing&&!item)} onClick={()=>save()}>{editing?<Check/>:<Plus/>}{editing?'حفظ التعديل':'حفظ الكمية'}</button>{editing&&<button type="button" className="soft" disabled={busy} onClick={reset}><X/> إلغاء</button>}</div>
  {message&&<p className="auto-note" role="status">{message}</p>}{error&&<p className="alert">{error}</p>}
  <h3>المبيعات اليدوية المحفوظة</h3>
  <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>الصنف</th><th>الكمية</th><th>الوحدة</th><th>الإجراءات</th></tr></thead><tbody>{visible.map(r=><tr key={r.id}><td>{r.product_name}</td><td>{r.quantity}</td><td>{r.unit}</td><td><div className="stocktake-row-actions"><button type="button" className="soft" disabled={busy||disabled} onClick={()=>{Editing(r);Selected(departmentProductName(r.department,r.product_name));Quantity(String(r.quantity));ErrorText('')}}><Pencil size={16}/> تعديل</button><button type="button" className="soft" style={{color:'#a52b2b'}} disabled={busy||disabled} onClick={()=>save(true,r)}><Trash2 size={16}/> حذف</button></div></td></tr>)}</tbody></table>{!visible.length&&<p className="auto-note">لا توجد مبيعات يدوية مستقلة لهذا اليوم والقسم.</p>}</div>
 </section>;
}
