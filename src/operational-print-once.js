export const ticketName=key=>key==='main'?'الفاتورة الرئيسية':String(key||'').replace(/^department:/,'');
export const ticketStateLabel=state=>({pending:'بانتظار الطباعة',sending:'الإرسال غير مؤكد – لا تكرر الطباعة',printed:'تم الإرسال – مقفلة',uncertain:'الإرسال غير مؤكد – راجع الورق'}[state]||state);
export function printableTickets(tickets=[]){
 const main=tickets.find(t=>t.key==='main');
 if(!main)return [];
 if(main.state==='pending')return [main,...tickets.filter(t=>t.key!=='main'&&t.state==='pending')];
 if(main.state!=='printed')return [];
 return tickets.filter(t=>t.key!=='main'&&t.state==='pending');
}
export const allTicketsPrinted=tickets=>tickets.length>0&&tickets.every(t=>t.state==='printed');
export const failedPrintOutcome=error=>error?.code==='NOT_SENT'?'not_sent':'uncertain';
export async function getOperationalPrintState(client,id,prepare=false){
 const {data,error}=await client.rpc('operational_print_state',{p_invoice_id:id,p_prepare:prepare});if(error)throw error;return {...data,invoiceId:id,tickets:data?.tickets||[]};
}
export async function claimPrintTicket(client,id,key,token){
 const {error}=await client.rpc('claim_operational_print_ticket',{p_invoice_id:id,p_ticket_key:key,p_token:token});if(error)throw error;
}
export async function finishPrintTicket(client,id,key,token,outcome){
 const {data,error}=await client.rpc('finish_operational_print_ticket',{p_invoice_id:id,p_ticket_key:key,p_token:token,p_outcome:outcome});if(error)throw error;return data;
}
