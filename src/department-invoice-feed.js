// Fetch only the invoice number and section, never customer or financial data.
export async function fetchDepartmentInvoiceFeed(client,date){
 const rows=[];
 for(let offset=0;;offset+=1000){
  const {data,error}=await client.rpc('department_system_invoice_numbers',{p_date:date}).order('department').order('number').range(offset,offset+999);
  if(error)throw error;
  rows.push(...(data||[]));if(!data||data.length<1000)return rows;
 }
}

export async function fetchDepartmentInvoicePeriodFeed(client,bounds){
 const rows=[];
 for(let offset=0;;offset+=500){
  const {data,error}=await client.rpc('department_system_invoice_period',{p_from:bounds.from,p_to:bounds.to})
    .order('match_date',{ascending:false}).order('department').range(offset,offset+499);
  if(error)throw error;
  rows.push(...(data||[]));if(!data||data.length<500)return rows;
 }
}
export async function fetchDepartmentInvoicePeriodMatches(client,branchId,bounds){
 const rows=[];
 for(let offset=0;;offset+=500){
  let q=client.from('department_invoice_matches').select('*').eq('branch_id',branchId).lte('match_date',bounds.to);
  if(bounds.from)q=q.gte('match_date',bounds.from);
  const {data,error}=await q.order('match_date',{ascending:false}).order('id').range(offset,offset+499);
  if(error)throw error;
  rows.push(...(data||[]));if(!data||data.length<500)return rows;
 }
}
