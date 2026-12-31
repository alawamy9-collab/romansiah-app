import {useManufacturingReviewRevision} from './manufacturing-review-sync.js';
import React,{useEffect,useMemo,useState} from 'react';
import {supabase} from './supabase';
import ManufacturingPeriodFilter from './manufacturing-period-filter';
import {makeManufacturingPeriod,manufacturingPeriodBounds,fetchManufacturingPeriodRows} from './manufacturing-period';
import {departmentNames,departmentReportName,correctedDepartmentRecipes,correctedIncomingMaterials,coldDrinksSales,isColdDrinksDepartment} from './manufacturing-departments';
import {Plus,Trash2,RefreshCw} from 'lucide-react';
export const movementLabel={damage:'أصناف تالفة',unbilled:'أصناف صرفت من القسم بدون فواتير',transfer:'تحويل مخزني'};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:6});
export function MovementStatement({rows,title='بيان حركة الأصناف',onDelete,busy=false}){
 return <article className="stocktake-report-card"><div className="stocktake-report-card-head"><h3>{title}</h3><span>{rows.length} حركة</span></div><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>نوع الحركة</th><th>من قسم</th><th>إلى قسم</th><th>نوع الصنف</th><th>الصنف</th><th>الكمية</th><th>الوحدة</th><th>البيان</th>{onDelete&&<th>إجراء</th>}</tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.movement_date}</td><td>{movementLabel[r.kind]}</td><td>{r.source_department}</td><td>{r.target_department||'—'}</td><td>{r.item_kind==='raw'?'مادة أولية':'صنف منتج'}</td><td>{r.item_name}</td><td>{fmt(r.quantity)}</td><td>{r.unit}</td><td>{r.notes||'—'}</td>{onDelete&&<td><button type="button" className="soft danger-soft" disabled={busy} onClick={()=>onDelete(r)}><Trash2/> حذف</button></td>}</tr>)}{!rows.length&&<tr><td colSpan={onDelete?10:9}>لا توجد حركات في الفترة المحددة.</td></tr>}</tbody></table></div></article>
}
export default function DepartmentMovements({profile,kind,department='',departments,rawItems=[],finishedItems=[],initialPeriod,canCreate,canDelete}){
 const formRevision=useManufacturingReviewRevision();
 const transfer=kind==='transfer';
 const [period,Period]=useState(initialPeriod||makeManufacturingPeriod()),[date,DateValue]=useState(initialPeriod?.mode==='day'?initialPeriod.day:today()),[source,Source]=useState(department),[target,Target]=useState(''),[itemKind,ItemKind]=useState('raw'),[name,Name]=useState(''),[unit,Unit]=useState(''),[qty,Qty]=useState(''),[notes,Notes]=useState(''),[rows,Rows]=useState([]),[catalog,Catalog]=useState([]),[recipes,Recipes]=useState([]),[busy,Busy]=useState(false),[error,ErrorText]=useState(''),[success,Success]=useState('');
 async function load(){
  if(!manufacturingPeriodBounds(period).valid){Rows([]);return}
  const r=await fetchManufacturingPeriodRows(()=>{let q=supabase.from('manufacturing_movements').select('*').eq('branch_id',profile.branch_id).eq('kind',kind);if(!transfer)q=q.in('source_department',departmentNames(department));return q},'movement_date',period,'id');
  if(r.error)ErrorText(r.error.message);else Rows((r.data||[]).sort((a,b)=>b.movement_date.localeCompare(a.movement_date)||b.created_at.localeCompare(a.created_at)));
 }
 useEffect(()=>{let live=true;supabase.from('inventory_items').select('name,unit,small_unit').eq('branch_id',profile.branch_id).eq('is_active',true).order('name').limit(1000).then(({data,error})=>{if(live){if(error)ErrorText(error.message);else Catalog(data||[])}});return()=>{live=false}},[profile.branch_id]);
 useEffect(()=>{let live=true;Recipes([]);if(!transfer||!source)return;supabase.from('manufacturing_recipes').select('id,department,product_name,output_quantity,output_unit,manufacturing_recipe_materials(material_name,standard_unit,standard_quantity)').eq('branch_id',profile.branch_id).in('department',departmentNames(source)).eq('is_active',true).then(({data,error})=>{if(live){if(error)ErrorText(error.message);else Recipes(correctedDepartmentRecipes(isColdDrinksDepartment(source)?[...(data||[]),...coldDrinksSales]:data||[],source))}});return()=>{live=false}},[source,transfer,profile.branch_id,formRevision]);
 useEffect(()=>{load()},[kind,department,period,profile.branch_id]);
 const choices=useMemo(()=>{
  let result=itemKind==='raw'?[...(!transfer?rawItems.map(x=>({name:x.item_name,unit:x.unit})):correctedIncomingMaterials(source,recipes.flatMap(r=>(r.manufacturing_recipe_materials||[]).map(m=>({item_name:m.material_name,unit:m.standard_unit})))).map(x=>({name:x.item_name,unit:x.unit}))),...catalog.map(x=>({name:x.name,unit:x.small_unit||x.unit}))]:(!transfer?finishedItems:recipes).map(x=>({name:x.product_name,unit:x.output_unit}));
  return [...new Map(result.filter(x=>x.name&&x.unit).map(x=>[x.name+'¦'+x.unit,x])).values()].sort((a,b)=>a.name.localeCompare(b.name,'ar'));
 },[itemKind,rawItems,finishedItems,transfer,source,recipes,catalog]);
 const changeItem=v=>{const x=choices.find(i=>i.name===v);Name(v);Unit(x?.unit||'')};
 async function save(e){e.preventDefault();if(!canCreate)return;ErrorText('');Success('');if(!date||!source||!name.trim()||!unit.trim()||!Number.isFinite(Number(qty))||Number(qty)<=0||transfer&&(!target||target===source))return ErrorText('حدد التاريخ والقسم والصنف والوحدة والكمية، وقسماً مختلفاً للاستلام عند التحويل.');
 Busy(true);try{const {error}=await supabase.from('manufacturing_movements').insert({branch_id:profile.branch_id,movement_date:date,kind,source_department:departmentReportName(source),target_department:transfer?departmentReportName(target):null,item_kind:itemKind,item_name:name.trim(),unit:unit.trim(),quantity:Number(qty),notes:notes.trim()||null,created_by:profile.id});if(error)throw error;Qty('');Notes('');Success(transfer?'تم حفظ التحويل المخزني بين القسمين':'تم تسجيل الحركة');if(period.mode==='day'&&period.day!==date)Period({...period,day:date});else await load();}catch(e){ErrorText(e.message||'تعذر الحفظ')}finally{Busy(false)}}
 async function remove(row){if(!canDelete||!window.confirm('هل تريد حذف هذه الحركة من البيان؟'))return;Busy(true);const {data,error}=await supabase.from('manufacturing_movements').delete().eq('id',row.id).eq('branch_id',profile.branch_id).select('id');if(error||!data?.length)ErrorText(error?.message||'ليس لديك صلاحية حذف هذه الحركة');else{Success('تم حذف الحركة');await load()}Busy(false)}
 return <section className="stocktake-list"><div className="stocktake-form-head"><div><small>{transfer?'إدارة التصنيع':department}</small><h2>{transfer?'إنشاء تحويل مخزني':movementLabel[kind]+' في القسم'}</h2></div></div>
 {canCreate&&<form className="records operation-form" onSubmit={save}><div className="operation-fields">
 <label>تاريخ الحركة<input type="date" required value={date} onChange={e=>DateValue(e.target.value)}/></label>
 {transfer&&<><label>من قسم<select aria-label="من قسم" required value={source} onChange={e=>{Source(e.target.value);Name('');Unit('');if(target===e.target.value)Target('')}}><option value="">اختر القسم المصدر</option>{departments.map(d=><option key={d}>{d}</option>)}</select></label><label>إلى قسم<select aria-label="إلى قسم" required value={target} onChange={e=>Target(e.target.value)}><option value="">اختر القسم المستلم</option>{departments.filter(d=>d!==source).map(d=><option key={d}>{d}</option>)}</select></label></>}
 <label>نوع الصنف<select aria-label="نوع الصنف" value={itemKind} onChange={e=>{ItemKind(e.target.value);Name('');Unit('')}}><option value="raw">مواد أولية</option><option value="finished">أصناف منتجة</option></select></label>
 <label>الصنف<input aria-label="الصنف" list="department-movement-items" required value={name} onChange={e=>changeItem(e.target.value)} placeholder="اختر أو اكتب اسم الصنف"/><datalist id="department-movement-items">{choices.map(x=><option key={x.name+'¦'+x.unit} value={x.name}>{x.unit}</option>)}</datalist></label>
 <label>الكمية<input type="number" min="0.000001" step="any" required value={qty} onChange={e=>Qty(e.target.value)}/></label><label>الوحدة<input required value={unit} onChange={e=>Unit(e.target.value)} placeholder="الوحدة الفعلية"/></label>
 <label>البيان / السبب<input value={notes} onChange={e=>Notes(e.target.value)} placeholder="سبب التلف أو الصرف أو التحويل"/></label></div><button type="submit" className="primary" disabled={busy}><Plus/> {transfer?'حفظ التحويل المخزني':'حفظ الحركة'}</button></form>}
 {error&&<div className="alert">{error}</div>}{success&&<div className="auto-note">{success}</div>}
 <ManufacturingPeriodFilter period={period} onChange={Period}><button type="button" className="soft" onClick={load}><RefreshCw/> تحديث البيان</button></ManufacturingPeriodFilter>
 <MovementStatement rows={rows} title={transfer?'بيان التحويل بين الأقسام':'بيان '+movementLabel[kind]} onDelete={canDelete?remove:null} busy={busy}/>
 </section>
}
