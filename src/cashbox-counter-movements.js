// Financial counterpart movements are read-only projections of original lines.
// The RPC enforces branch and cashbox scope; no source voucher total is exposed.
export async function fetchCashboxCounterMovements(client,end,boxId=null){
 const rows=await Promise.all([fetchSource(client,end,boxId,'cashbox_counter_movements'),fetchSource(client,end,boxId,'cashbox_journal_movements')]);
 return rows.flat();
}
async function fetchSource(client,end,boxId,rpc){
 const rows=[];
 for(let offset=0;;offset+=1000){
  const {data,error}=await client.rpc(rpc,{p_end:end,p_cash_box_id:boxId})
   .order('voucher_date',{ascending:true}).order('created_at',{ascending:true}).order('line_id',{ascending:true}).range(offset,offset+999);
  if(error)throw error;
  rows.push(...(data||[]));
  if(!data||data.length<1000)return rows;
 }
}
export function cashboxCounterNet(rows,boxId,start=null,end=null){
 return rows.filter(r=>(!boxId||r.cash_box_id===boxId)&&(!start||r.voucher_date>=start)&&(!end||r.voucher_date<=end))
  .reduce((n,r)=>n+(r.voucher_type==='receipt'?1:-1)*Number(r.amount||0),0);
}
export function cashboxCounterEntry(row){
 const credit=row.voucher_type==='receipt'?Number(row.amount||0):0;
 const debit=row.voucher_type==='payment'?Number(row.amount||0):0;
 return {id:'counter-'+row.line_id,date:row.voucher_date,created:row.created_at,createdAt:row.created_at,
  label:row.payment_method==='journal'?'سند قيد':credit?'قبض من صندوق آخر':'صرف إلى صندوق آخر',type:row.payment_method==='journal'?'سند قيد':credit?'قبض من صندوق آخر':'صرف إلى صندوق آخر',
  details:[row.source_cash_box_name,row.description].filter(Boolean).join(' — '),party:row.source_cash_box_name,
  description:row.description,number:row.voucher_number,credit,debit,user:row.created_by};
}
