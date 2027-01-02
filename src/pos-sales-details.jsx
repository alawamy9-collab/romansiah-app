import MoneyInput from "./money-input.jsx";
import React,{useState} from 'react';
import {Pencil,Trash2,Check,X} from 'lucide-react';
import {supabase} from './supabase';
import {isServiceSale,posSalesStatus} from './pos-sales';
const fmt=v=>v==null?'—':Number(v).toLocaleString('en-US',{maximumFractionDigits:6});
const fields=[['gross_quantity','كمية البيع'],['returned_quantity','المردود'],['actual_quantity','الكمية الفعلية'],['unit_price','سعر البيع'],['line_total','الإجمالي']];
const begin=d=>Object.fromEntries(fields.map(([k])=>[k,d[k]==null?'':String(d[k])]));
const known=x=>x!==''&&Number.isFinite(Number(x))&&Number(x)>=0;
export default function PosSalesDetails({rows=[],canEdit=false,disabled=false,onChanged}){
 const [editing,Editing]=useState(null),[draft,Draft]=useState({}),[busy,Busy]=useState(false),[message,Message]=useState(''),[error,ErrorText]=useState('');
 function change(key,value){
  Draft(old=>{
   const next={...old,[key]:value};
   if(['gross_quantity','returned_quantity'].includes(key)&&known(next.gross_quantity)&&known(next.returned_quantity))next.actual_quantity=String(Number((Number(next.gross_quantity)-Number(next.returned_quantity)).toFixed(6)));
   if(key==='actual_quantity'&&known(value)&&known(next.returned_quantity)&&known(next.gross_quantity))next.gross_quantity=String(Number((Number(value)+Number(next.returned_quantity)).toFixed(6)));
   if(key!=='line_total'&&['gross_quantity','returned_quantity','actual_quantity','unit_price'].includes(key)&&known(next.actual_quantity)&&known(next.unit_price))next.line_total=String(Number((Number(next.actual_quantity)*Number(next.unit_price)).toFixed(4)));
   return next;
  });
 }
 async function persist(row,i,remove){
  if(busy||disabled||!canEdit)return;
  let detail=null;
  if(remove){
   if(!window.confirm('حذف هذا السطر من المبيعات المنسوخة بتاريخ '+row.sale_date+'؟ سيتم تحديث الاستهلاك المرتبط به فقط.'))return;
  }else{
   if(!known(draft.actual_quantity)||fields.some(([k])=>draft[k]!==''&&!known(draft[k]))){ErrorText('أدخل كمية فعلية وقيمًا صحيحة غير سالبة.');return;}
   detail=Object.fromEntries(fields.map(([k])=>[k,draft[k]===''?null:Number(draft[k])]));
   if(detail.gross_quantity!==null&&detail.returned_quantity!==null&&Math.abs(detail.gross_quantity-detail.returned_quantity-detail.actual_quantity)>0.000001){ErrorText('الكمية الفعلية يجب أن تساوي كمية البيع ناقص المردود.');return;}
  }
  Busy(true);ErrorText('');Message('');
  try{
   const {data,error}=await supabase.rpc('edit_pos_sales_detail',{p_id:row.id,p_expected_updated_at:row.updated_at,p_detail_index:i,p_detail:detail});
   if(error)throw error;if(!data?.success)throw Error('لم يتم تأكيد العملية');
   Editing(null);Message(remove?'تم حذف السطر وتحديث بيان الاستهلاك.':'تم حفظ التعديل وتحديث بيان الاستهلاك.');
   window.dispatchEvent(new Event('romansiah:pos-sales-changed'));
   await onChanged?.();
  }catch(e){ErrorText(e.message||'تعذر حفظ العملية');}finally{Busy(false);}
 }
 return <>
  {error&&<p className="alert" role="alert">{error}</p>}
  {message&&<p className="auto-note" role="status">{message}</p>}
  <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>التاريخ</th><th>المجموعة</th><th>الصنف</th><th>الوحدة</th>{fields.map(([k,label])=><th key={k}>{label}</th>)}<th>حالة المعيار عند الاستيراد</th>{canEdit&&<th>الإجراءات</th>}</tr></thead>
   <tbody>{rows.flatMap(row=>(row.details?.length?row.details:[row]).map((d,i)=>{
    const id=row.id+'-'+i,active=editing===id;
    return <tr key={id}><td>{row.sale_date}</td><td>{row.group_name}</td><td>{d.product_name||row.product_name}</td><td>{d.unit||row.unit}</td>
     {fields.map(([k,label])=>{const Field=['unit_price','line_total'].includes(k)?MoneyInput:'input';return <td key={k}>{active?<Field type="number" aria-label={label} min="0" step="any" style={{minWidth:90,maxWidth:130}} value={draft[k]??''} disabled={busy||disabled} onChange={e=>change(k,e.target.value)}/>:fmt(d[k])}</td>})}
     <td style={{color:row.has_standard||isServiceSale(row)?'#16633c':'#96610a'}}>{posSalesStatus(row)}</td>
     {canEdit&&<td><div className="stocktake-row-actions">{active?<><button type="button" className="soft" disabled={busy||disabled} onClick={()=>persist(row,i,false)}><Check size={16}/> حفظ</button><button type="button" className="soft" disabled={busy} onClick={()=>{Editing(null);ErrorText('')}}><X size={16}/> إلغاء</button></>:<><button type="button" className="soft" disabled={busy||disabled||!!editing} onClick={()=>{Editing(id);Draft(begin(d));ErrorText('');Message('')}}><Pencil size={16}/> تعديل</button><button type="button" className="soft" style={{color:'#a52b2b'}} disabled={busy||disabled||!!editing} onClick={()=>persist(row,i,true)}><Trash2 size={16}/> حذف</button></>}</div></td>}
    </tr>;
   }))}</tbody></table>{!rows.length&&<p className="auto-note">لا توجد مبيعات مستوردة للفترة المحددة.</p>}</div>
 </>;
}
