// Fetch only the invoice number and section, never customer or financial data.
export async function fetchDepartmentInvoiceFeed(client,date){
 const rows=[];
 for(let offset=0;;offset+=1000){
  const {data,error}=await client.rpc('department_system_invoice_numbers',{p_date:date}).order('department').order('number').range(offset,offset+999);
  if(error)throw error;
  rows.push(...(data||[]));if(!data||data.length<1000)return rows;
 }
}
