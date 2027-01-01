import {manufacturingPeriodBounds} from './manufacturing-period.js';
export function cashierPeriodBounds(period,today){
 const b=manufacturingPeriodBounds(period,today);
 if(!b.valid||b.from&&b.from>today)return {valid:false,from:null,to:null};
 return {valid:true,from:b.from,to:b.to>today?today:b.to};
}
export const cashierPeriodKey=b=>b.valid?`${b.from||''}|${b.to}`:'invalid';
export const cashierPeriodLabel=b=>!b.valid?'فترة غير صالحة':b.from===b.to?b.to:b.from?`${b.from} — ${b.to}`:`حتى ${b.to}`;
export function filterCashierRows(records,bounds,cashier='',user=''){
 if(!bounds.valid)return [];
 return records.filter(r=>(!cashier||r.cashier_key===cashier)&&(!user||r.created_by===user)&&(!bounds.from||r.reconciliation_date>=bounds.from)&&r.reconciliation_date<=bounds.to);
}
export async function fetchCashierPeriodRows(client,branch,bounds){
 if(!bounds.valid)return {data:[],error:null};
 const rows=[],pageSize=500;
 for(let offset=0;;offset+=pageSize){
  let query=client.from('cashier_reconciliations').select('*').eq('branch_id',branch).lte('reconciliation_date',bounds.to);
  if(bounds.from)query=query.gte('reconciliation_date',bounds.from);
  const result=await query.order('reconciliation_date',{ascending:false}).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+pageSize-1);
  if(result.error)return {data:[],error:result.error};
  const batch=result.data||[];rows.push(...batch);if(batch.length<pageSize)return {data:rows,error:null};
 }
}
export async function fetchCashierPeriodVouchers(client,branch,rows){
 const ids=[...new Set(rows.map(r=>r.id))],result=[];
 for(let offset=0;offset<ids.length;offset+=100){
  const {data,error}=await client.from('financial_vouchers').select('id,voucher_number,cash_box_id,amount,cashier_reconciliation_id,status').eq('branch_id',branch).in('cashier_reconciliation_id',ids.slice(offset,offset+100)).neq('status','cancelled');
  if(error)return {data:[],error};result.push(...(data||[]));
 }
 return {data:result,error:null};
}
