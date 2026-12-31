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
