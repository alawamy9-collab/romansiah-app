import {zipSync,strToU8} from 'fflate';
export const WAREHOUSE_DEPARTMENTS=['المضغوط','الرز الأبيض','المشكلات والملوخية','الطعميه','الفلافل','المطبق','الشوايه','الشاورما','المشروبات الساخنه','الكاونتر','المقبلات','العصائر','المشروبات البارده','البروست','المحروقات','الإضافات والنكهات','الخبز','كاونتر المحاسب','النظافة'];
export const numberText=s=>String(s??'').replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/٫/g,'.').replace(/٬/g,'').trim();
export function warehouseNumber(value){
 let s=numberText(value);
 if(!s)return null;
 s=s.replace(/(\d)½/g,'$1 1/2').replace(/(\d)¼/g,'$1 1/4').replace(/(\d)¾/g,'$1 3/4').replace(/½/g,'1/2').replace(/¼/g,'1/4').replace(/¾/g,'3/4').replace(/⁄/g,'/');
 const fraction=s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
 if(fraction&&Number(fraction[3])>0)return Number(fraction[1]||0)+Number(fraction[2])/Number(fraction[3]);
 if(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s))s=s.replace(/,/g,'');
 if(/^\d+,\d{1,2}$/.test(s))s=s.replace(',','.');
 return /^\d+(?:\.\d+)?$/.test(s)&&Number(s)<=1e9?Number(s):null;
}
export const warehouseKey=s=>numberText(s).normalize('NFKC').replace(/[\u0640\u064b-\u065f\u0670\u200e\u200f]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();
export function unitKey(u){const k=warehouseKey(u);return ({'كيلو':'kg','كيلوجرام':'kg','كجم':'kg','كغ':'kg','جرام':'g','غرام':'g','جم':'g','لتر':'l','لترات':'l','مل':'ml','مليلتر':'ml','حبه':'pc','حبات':'pc','قطعه':'pc','عدد':'pc','رغيف':'pc','علبه':'box','علب':'box','اكياس':'كيس'})[k]||k}
export const issueUnit=item=>item?.warehouse_issue_unit||item?.unit||'';
export function convertUnit(from,to,item={}){
 const a=unitKey(from),b=unitKey(to);if(!a||!b)return null;if(a===b)return 1;
 const units={kg:['weight',1000],g:['weight',1],l:['volume',1000],ml:['volume',1]};
 if(units[a]&&units[b]&&units[a][0]===units[b][0])return units[a][1]/units[b][1];
 const f=Number(item.conversion_factor);if(f>0&&a===unitKey(item.large_unit)&&b===unitKey(item.small_unit))return f;
 if(f>0&&a===unitKey(item.small_unit)&&b===unitKey(item.large_unit))return 1/f;
 return null;
}
const tokens=s=>warehouseKey(s).split(' ').filter(Boolean).map(w=>w.startsWith('ال')&&w.length>4?w.slice(2):w);
const lev=(a,b)=>{let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=0;i<a.length;i++){const n=[i+1];for(let j=0;j<b.length;j++)n.push(Math.min(n[j]+1,p[j+1]+1,p[j]+(a[i]===b[j]?0:1)));p=n;}return p[b.length]};
function similarity(a,b){if(!a||!b)return 0;if(warehouseKey(a)===warehouseKey(b))return 1;
 const x=tokens(a),y=tokens(b),xs=[...x].sort().join(' '),ys=[...y].sort().join(' ');
 if(xs===ys)return .98;
 const close=1-lev(xs,ys)/Math.max(xs.length,ys.length,1);
 const matched=x.filter(w=>y.some(v=>w===v||w.length>=4&&v.length>=4&&lev(w,v)<=1)).length;
 const subset=matched===x.length&&x.length>0?.72+.18*x.length/Math.max(y.length,x.length):0;
 const reverse=y.every(w=>x.includes(w))?.72+.18*y.length/Math.max(y.length,x.length):0;
 return Math.max(close,subset,reverse);
}
export function matchesFor(read,items,department,unit,learned=[]){
 if(!warehouseKey(read))return [];
 const k=warehouseKey(read);
 return items.filter(i=>i.is_active!==false).map(item=>{
  const linked=(item.warehouse_links||[]).some(l=>l.department===department);
  const aliases=[item.name,item.item_code,item.barcode,...(item.warehouse_aliases||[]),...learned.filter(a=>a.item_id===item.id&&a.department===department).map(a=>a.alias)].filter(Boolean);
  const nameScore=Math.max(0,...aliases.map(a=>similarity(read,a)));
  const exact=aliases.some(a=>warehouseKey(a)===k);
  const compatible=!unit||convertUnit(unit,issueUnit(item),item)!==null;
  return {item,score:Math.min(1,nameScore*(linked?1:.82)*(compatible?1:.84)),nameScore,exact,linked,compatible};
 }).filter(m=>m.nameScore>=.48).sort((a,b)=>b.score-a.score||Number(b.linked)-Number(a.linked)||a.item.name.localeCompare(b.item.name,'ar')).slice(0,6);
}
export function chooseWarehouseItem(line,item){
 const chosenUnit=line.unit||issueUnit(item),priceFactor=convertUnit(chosenUnit,issueUnit(item),item),catalogPrice=item.warehouse_price==null||priceFactor==null?'':Number(item.warehouse_price)*priceFactor;
 return {...line,item_id:item.id,catalog_name:item.name,item_code:item.item_code??'',barcode:item.barcode??'',brand:item.warehouse_brand??'',pack:item.warehouse_pack??'',unit:chosenUnit,unit_price:line.unit_price!==''&&line.unit_price!=null?line.unit_price:catalogPrice,confirmed:false};
}
export function checkIssueLine(line,items,department,approvedBefore=false){
 const errors=[];const item=items.find(i=>i.id===line.item_id);
 if(!item)errors.push('اختر الصنف');else if(item.is_active===false&&!approvedBefore)errors.push('الصنف موقوف');
 const links=item?.warehouse_links?.filter(l=>l.department===department)||[];
 const factor=approvedBefore&&line.consumption_factor?Number(line.consumption_factor):links.length===1?convertUnit(line.unit,issueUnit(item),item)*Number(links[0].factor):null;
 if(!factor||factor<=0)errors.push('اربط القسم والوحدة في الدليل');
 if(!line.confirmed)errors.push('أكد المطابقة');
 const q=warehouseNumber(line.quantity),r=warehouseNumber(line.remaining);
 if(q===null)errors.push('المصروف غير مؤكد');
 if(String(line.remaining??'').trim()&&r===null)errors.push('المتبقي غير صالح');
 const price=warehouseNumber(line.unit_price),discount=warehouseNumber(line.discount);
 if(String(line.unit_price??'').trim()&&price===null)errors.push('سعر غير صالح');
 if(String(line.discount??'').trim()&&(discount===null||price===null||q===null||discount>price*q))errors.push('خصم غير صالح');
 return {errors,factor,quantity:q,remaining:r,price,discount};
}
export const lineTotal=line=>{const q=warehouseNumber(line.quantity),p=warehouseNumber(line.unit_price),d=warehouseNumber(line.discount);return q===null||p===null?null:Math.max(0,Math.round((q*p-(d??0))*1e6)/1e6)};
export const exportHeaders=['الرقم التسلسلي','الباركود','رقم الصنف','اسم الصنف','الماركة','الكمية','الوحدة','العبوة','سعر الوحدة','الخصم','الإجمالي','تاريخ الانتهاء','ملاحظات','المستخدم','الفرع','وقت الإدخال'];
export function exportRows(order,lines,branchName,userName,selected=null){
 return lines.map((l,i)=>({l,i})).filter(({l})=>!selected||selected.has(l.id)).map(({l,i})=>[i+1,l.barcode??'',l.item_code??'',l.catalog_name||l.read_name||'',l.brand??'',warehouseNumber(l.quantity)??'',l.unit??'',l.pack??'',warehouseNumber(l.unit_price)??'',warehouseNumber(l.discount)??'',lineTotal(l)??'',l.expiry??'',l.notes??'',order.creator_name||userName||'',branchName||'',order.created_at?new Date(order.created_at).toLocaleTimeString('en-GB',{timeZone:'Asia/Aden'}):'']);
}
const escapeXml=s=>String(s??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const col=i=>String.fromCharCode(65+i);
export function warehouseExcel(rows,headers=true){
 const data=headers?[exportHeaders,...rows]:rows;
 const sheet='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><sheetData>'+data.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>typeof v==='number'?'<c r="'+col(j)+(i+1)+'"><v>'+v+'</v></c>':'<c r="'+col(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXml(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
 const files={'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>','_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>','xl/workbook.xml':'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="أمر الصرف" sheetId="1" r:id="rId1"/></sheets></workbook>','xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>','xl/worksheets/sheet1.xml':sheet};
 return zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)])));
}
export function warehouseTSV(rows,headers=true){return (headers?[exportHeaders,...rows]:rows).map(r=>r.map(v=>String(v??'').replace(/[\t\r\n]/g,' ')).join('\t')).join('\r\n')}
export async function warehouseCopy(rows,headers=true){
 const matrix=headers?[exportHeaders,...rows]:rows;
 const html='<table dir="rtl">'+matrix.map(r=>'<tr>'+r.map((v,j)=>'<td'+(j===1||j===2?' style="mso-number-format:\'\\@\'"':'')+'>'+escapeXml(v)+'</td>').join('')+'</tr>').join('')+'</table>';
 const text=warehouseTSV(rows,headers);
 if(navigator.clipboard?.write&&typeof ClipboardItem!=='undefined')try{await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([text],{type:'text/plain'}),'text/html':new Blob([html],{type:'text/html'})})]);return;}catch{}
 if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(text);
 const el=document.createElement('textarea');el.value=text;document.body.append(el);el.select();const ok=document.execCommand('copy');el.remove();if(!ok)throw Error('تعذر النسخ');
}
