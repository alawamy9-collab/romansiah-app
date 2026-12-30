import React,{useState} from 'react';
import {Trash2} from 'lucide-react';
import {supabase} from './supabase';
export default function PosSalesDayDelete({date,rows,disabled=false,onChanged}){
 const [busy,Busy]=useState(false),[message,Message]=useState(''),[error,ErrorText]=useState('');
 const valid=!!date&&!!rows.length&&rows.every(r=>r.sale_date===date);
 async function clear(){
  if(!valid||disabled||busy)return;
  if(!window.confirm('حذف جميع المبيعات المنسوخة ('+rows.length+' سجل) ليوم '+date+' من جميع الأقسام في فرعك؟ سيُزال استهلاكها المرتبط فقط، ولن تُحذف مبيعات يوم آخر أو المبيعات اليدوية المستقلة.'))return;
  Busy(true);Message('');ErrorText('');
  try{
   const {data,error}=await supabase.rpc('delete_pos_sales_day',{p_date:date,p_expected_rows:rows.map(r=>({id:r.id,updated_at:r.updated_at}))});
   if(error)throw error;if(!data?.success)throw Error('لم يتم تأكيد الحذف');
   Message('تم حذف '+data.count+' سجل من مبيعات اليوم المنسوخة.');
   window.dispatchEvent(new Event('romansiah:pos-sales-changed'));await onChanged?.();
  }catch(e){ErrorText(e.message||'تعذر حذف اليوم');}finally{Busy(false);}
 }
 return <div><button type="button" className="soft" style={{color:'#a52b2b'}} disabled={!valid||disabled||busy} onClick={clear}><Trash2 size={18}/> {busy?'جارٍ الحذف…':'حذف مبيعات اليوم المنسوخة بالكامل'}</button>{error&&<p className="alert" role="alert">{error}</p>}{message&&<p className="auto-note" role="status">{message}</p>}</div>;
}
