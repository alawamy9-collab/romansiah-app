export function parseInvoiceLines(text){
 return String(text||'').split(/\r?\n/).filter(x=>x.trim()).map((line,i)=>{
  const [number,item='',quantity='']=line.trim().split(/\t|\|/).map(s=>s.trim());
  const q=quantity===''?null:Number(quantity.replace(/[,٬]/g,''));
  if(!number||number.length>100||q!==null&&(!Number.isFinite(q)||q<0))throw Error('بيانات غير صحيحة في الصف '+(i+1));
  return {number,item,quantity:q};
 });
}
export const invoiceText=rows=>(rows||[]).map(r=>[r.number,r.item,r.quantity??''].join('\t')).join('\n');
export function compareInvoices(expected,actual){
 const group=rows=>{const map=new Map();for(const r of rows){const k=String(r.number).trim();if(!map.has(k))map.set(k,[]);map.get(k).push(r)}return map};
 const a=group(expected),b=group(actual),keys=[...new Set([...a.keys(),...b.keys()])];
 const fingerprint=rows=>rows.map(r=>JSON.stringify([String(r.item||'').trim(),r.quantity??null])).sort().join('|');
 return {expected:a.size,actual:b.size,rows:keys.map(number=>{const x=a.get(number)||[],y=b.get(number)||[];const dup=rows=>new Set(rows.map(r=>JSON.stringify([r.item,r.quantity]))).size!==rows.length;
 return {number,status:!x.length?'زيادة':!y.length?'ناقصة':dup(x)||dup(y)?'مكررة':fingerprint(x)!==fingerprint(y)?'اختلاف الأصناف أو الكميات':'مطابقة',expected:x,actual:y}})};
}

// The counting workflow intentionally compares invoice IDs, not product quantities.
export const normalizeInvoiceNumber=value=>String(value??'').trim().replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));
export const validInvoiceNumber=value=>/^[\p{L}0-9][\p{L}0-9._/-]{0,99}$/u.test(value)&&/[0-9]/.test(value);
export function parseSystemInvoiceNumbers(text){
 const numbers=new Set();
 for(const [i,line] of String(text||'').split(/\r?\n/).entries()){
  const first=line.trim().split(/\t|\|/)[0].trim();
  if(!first||/^(?:رقم\s*(?:الفاتورة|الفاتوره|الفواتير)|الفاتورة|الفاتوره|invoice(?:\s*(?:no\.?|number|#))?|bill\s*(?:no\.?|number)|#)$/i.test(first))continue;
  const number=normalizeInvoiceNumber(first.replace(/^"|"$/g,''));
  if(!validInvoiceNumber(number))throw Error('رقم فاتورة غير صالح في الصف '+(i+1));
  numbers.add(number);
 }
 return [...numbers].map(number=>({number,item:'',quantity:null}));
}
export function countInvoiceResult(expected,checked,physicalCount){
 const system=new Set(expected.map(r=>normalizeInvoiceNumber(r.number)));
 const actual=new Set(checked.map(r=>normalizeInvoiceNumber(r.number)));
 const hasCount=Number.isSafeInteger(physicalCount)&&physicalCount>=0;
 const difference=hasCount?physicalCount-system.size:null;
 const mode=hasCount&&difference===0?'count':'numbers';
 const checkedCount=actual.size;
 const complete=hasCount&&(mode==='count'||checkedCount===physicalCount);
 return {expected:system.size,physicalCount:hasCount?physicalCount:null,difference,mode,checkedCount,complete,
  matched:[...system].filter(n=>actual.has(n)).length,
  missing:[...system].filter(n=>!actual.has(n)),
  extra:[...actual].filter(n=>!system.has(n))};
}

// Keep source identity in the saved snapshot so refreshed app invoice numbers
// can be replaced independently without erasing the numbers pasted by staff.
export function canonicalTicketDepartment(value){
 const d=String(value||'').trim();
 if(['المشويات','الشوايه','الشواية'].includes(d))return 'الشوايه';
 if(['البورست','البروست'].includes(d))return 'البروست';
 if(['الشوارما','الشاورما'].includes(d))return 'الشاورما';
 if(['المشكلات','الملوخيه','الملوخية','الملوخيه/المشكلات','الملوخية/المشكلات'].includes(d))return 'الملوخيه/المشكلات';
 if(['النكهات والإضافات','النكهات والاضافات','الإضافات والنكهات','الاضافات والنكهات'].includes(d))return 'الإضافات والنكهات';
 if(['المشروبات الباردة','المشروبات البارده','المشروبات البراده','المشروبات البرادة'].includes(d)||d.startsWith('العصائر'))return 'المشروبات البارده';
 if(['المشروبات الساخنه','المشروبات الساخنة'].includes(d))return 'المشروبات الساخنة';
 if(['الطعميه','الطعمية','إنتاج الطعمية'].includes(d))return 'الطعمية';
 if(['الأرز','الرز','الأرز الأبيض','الرز الأبيض'].includes(d))return 'الأرز';
 return d||'قسم غير محدد';
}
export const manualSystemRows=rows=>(rows||[]).filter(r=>r.source!=='app');
export const appSystemRows=(rows,department)=>(rows||[]).filter(r=>canonicalTicketDepartment(r.department)===canonicalTicketDepartment(department));
export function mergeSystemInvoiceSources(manual,automatic){
 const rows=new Map();
 for(const r of manual||[]){const number=normalizeInvoiceNumber(r.number);if(!validInvoiceNumber(number))throw Error('رقم فاتورة غير صالح: '+number);rows.set(number,{number,item:'',quantity:null,source:'manual'})}
 for(const r of automatic||[]){const number=normalizeInvoiceNumber(r.number);if(!validInvoiceNumber(number))throw Error('رقم فاتورة التطبيق غير صالح: '+number);rows.set(number,{number,item:'',quantity:null,source:rows.has(number)&&rows.get(number).source!=='app'?'both':'app'})}
 return [...rows.values()];
}
export const systemSourceKey=rows=>[...new Set((rows||[]).map(r=>normalizeInvoiceNumber(r.number)))].sort().join('\n');
