import {ticketName} from './operational-print-once.js';
export const isManagerDraftPrintable=(profile,row)=>String(profile?.role||'').trim().toLowerCase()==='owner'&&profile?.is_active!==false&&row?.status==='draft'&&['delivery','nutrition'].includes(row?.invoice_type);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:3});
const meal=value=>({breakfast:'فطور',lunch:'غداء',dinner:'عشاء'})[value]||value||'—';
export function managerDraftPrintDocument(batch){
 const v=batch.invoice,settings=batch.settings||{},title=v.type==='delivery'?'فاتورة التوصيل':'فاتورة التغذية';
 if(!batch.tickets?.length||!batch.items?.length)throw Error('لا توجد فواتير قابلة للطباعة');
 const sections=batch.tickets.map(key=>{
  const main=key==='main',dept=ticketName(key),lines=main?batch.items:batch.items.filter(r=>r.department===dept);
  if(!lines.length)throw Error('تذاكر الأقسام غير متوافقة');
  const rows=lines.map(r=>`<tr><td>${esc(r.item_name)}</td><td>${esc(r.quantity)}</td><td>${esc(r.unit)}</td>${main?`<td>${money(r.unit_price)}</td><td>${money(Number(r.quantity)*Number(r.unit_price))}</td>`:''}</tr>`).join('');
  return `<section class="receipt"><header><h2>${esc(settings.restaurant_name||'مطاعم الرومانسية')}</h2>${main&&settings.restaurant_phone?`<p>${esc(settings.restaurant_phone)}</p>`:''}<h3>${esc(title)}${main?'':' — '+esc(dept)}</h3></header><p><b>رقم الفاتورة:</b> ${esc(v.number)} &nbsp; <b>التاريخ:</b> ${esc(v.date)}</p>${main?(v.type==='delivery'?`<p>العميل: ${esc(v.customer||'—')} · الهاتف: ${esc(v.phone||'—')}</p><p>العنوان: ${esc(v.address||'—')}</p>`:`<p>العامل: ${esc(v.employee||v.customer||'—')} · الوجبة: ${esc(meal(v.meal))}</p>`):''}<table><thead><tr><th>الصنف</th><th>الكمية</th><th>الوحدة</th>${main?'<th>السعر</th><th>الإجمالي</th>':''}</tr></thead><tbody>${rows}</tbody></table>${main?`<p><b>الإجمالي: ${money(v.total)}</b></p>${v.notes?`<p>ملاحظات: ${esc(v.notes)}</p>`:''}`:''}<footer>المستخدم: ${esc(v.creator||'—')}<br>طباعة بواسطة المدير: ${esc(batch.manager||'—')}</footer></section>`;
 }).join('');
 const width=settings.paper_width==='58mm'?'48mm':'70mm';
 return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>فاتورة ${esc(v.number)}</title><style>@page{margin:4mm}*{box-sizing:border-box}body{font:12px Tahoma,Arial,sans-serif;color:#000;margin:0}.receipt{width:${width};max-width:100%;margin:0 auto;break-after:page;page-break-after:always;padding:2mm 0}.receipt:last-child{break-after:auto;page-break-after:auto}header{text-align:center;border-bottom:1px solid #000}h2,h3,p{margin:5px 0;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;font-size:11px}th,td{padding:4px 2px;border:1px solid #000;text-align:center;overflow-wrap:anywhere}td:first-child{text-align:right}footer{margin-top:8px;padding-top:6px;border-top:1px dashed #000;font-size:10px}</style></head><body>${sections}</body></html>`;
}
export async function openManagerDraftBrowserPrint(batch){
 const html=managerDraftPrintDocument(batch);
 const iframe=document.createElement('iframe');iframe.setAttribute('aria-hidden','true');iframe.style.cssText='position:fixed;left:-10000px;top:0;width:800px;height:1000px;border:0;pointer-events:none';
 try{
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('تعذر تجهيز نافذة الطباعة')),10000);iframe.onload=()=>{clearTimeout(timer);resolve()};iframe.srcdoc=html;document.body.appendChild(iframe)});
  const target=iframe.contentWindow;if(!target||typeof target.print!=='function')throw Error('المتصفح لا يدعم الطباعة');
  // Never launch a second print dialog for the same claim. An afterprint event does not prove paper output.
  target.addEventListener('afterprint',()=>iframe.remove(),{once:true});target.focus();target.print();
  setTimeout(()=>iframe.remove(),60000);
 }catch(e){iframe.remove();throw e}
}
