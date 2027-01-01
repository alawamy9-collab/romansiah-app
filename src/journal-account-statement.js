export async function fetchJournalAccountMovements(client,account,end){
 const rows=[];for(let offset=0;;offset+=500){const {data,error}=await client.rpc('journal_account_movements',{p_account_id:account,p_end:end}).order('entry_date').order('created_at').order('line_id').range(offset,offset+499);if(error)throw error;rows.push(...(data||[]));if(!data||data.length<500)return rows;}
}
export function journalAccountStatement(rows,from,to){
 const valid=rows.filter(r=>r.entry_date<=to).sort((a,b)=>String(a.entry_date).localeCompare(String(b.entry_date))||String(a.created_at).localeCompare(String(b.created_at))||String(a.line_id).localeCompare(String(b.line_id)));
 const cents=r=>Math.round(Number(r.amount||0)*100)*(r.entry_side==='debit'?1:-1);
 let balance=valid.filter(r=>from&&r.entry_date<from).reduce((n,r)=>n+cents(r),0),opening=balance,debit=0,credit=0;
 const items=valid.filter(r=>!from||r.entry_date>=from).map(r=>{const d=cents(r);balance+=d;if(d>0)debit+=d;else credit-=d;return {...r,balance:balance/100}});
 return {items,opening:opening/100,debit:debit/100,credit:credit/100,closing:balance/100};
}
