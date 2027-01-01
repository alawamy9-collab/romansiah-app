import {countInvoiceResult,compareInvoices,normalizeInvoiceNumber} from './department-invoice-core.js';
export function departmentMatchReportRow(record){
 const legacy=!record.verification_mode||record.verification_mode==='legacy';
 const expected=record.expected||[],actual=record.actual||[];
 const countOnly=record.verification_mode==='count';
 if(legacy){
  const r=compareInvoices(expected,actual);
  const missing=r.rows.filter(x=>x.status==='ناقصة').map(x=>x.number);
  const extra=r.rows.filter(x=>x.status==='زيادة').map(x=>x.number);
  return {...record,systemCount:r.expected,physicalCount:r.actual,checked:r.actual,missing,extra,pending:[],method:'الطريقة السابقة',net:r.actual-r.expected,result:record.status==='cancelled'?'ملغاة':record.status==='draft'?'مسودة':r.rows.some(x=>x.status!=='مطابقة')?'معتمدة بفروقات':'مطابقة'};
 }
 const result=countInvoiceResult(expected,actual,record.physical_count);
 const complete=!countOnly&&result.complete;
 return {...record,systemCount:result.expected,physicalCount:result.physicalCount,checked:countOnly?null:result.checkedCount,
  missing:complete?result.missing:[],extra:countOnly?[]:result.extra,pending:!countOnly&&!complete?result.missing:[],
  method:countOnly?'بالعدد فقط':'فحص الأرقام',net:result.difference,
  result:record.status==='cancelled'?'ملغاة':record.status==='draft'?'مسودة':countOnly?'مطابقة بالعدد':result.missing.length||result.extra.length?'معتمدة بفروقات':'مطابقة بالأرقام'};
}
export const departmentReportTotals=rows=>{
 const approved=rows.filter(r=>r.status==='approved');
 return {records:rows.length,approved:approved.length,matched:approved.filter(r=>!r.missing.length&&!r.extra.length&&r.result!=='معتمدة بفروقات').length,
 differences:approved.filter(r=>r.result==='معتمدة بفروقات').length,drafts:rows.filter(r=>r.status==='draft').length,cancelled:rows.filter(r=>r.status==='cancelled').length,
 system:approved.reduce((n,r)=>n+r.systemCount,0),physical:approved.reduce((n,r)=>n+(r.physicalCount??0),0),
 missing:approved.reduce((n,r)=>n+r.missing.length,0),extra:approved.reduce((n,r)=>n+r.extra.length,0)};
};
