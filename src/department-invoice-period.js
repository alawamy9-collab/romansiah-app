import {manufacturingPeriodBounds} from './manufacturing-period.js';
import {canonicalTicketDepartment,manualSystemRows,normalizeInvoiceNumber} from './department-invoice-core.js';

export function departmentPeriodBounds(period,today){
 const b=manufacturingPeriodBounds(period,today);
 if(!b.valid||b.from&&b.from>today)return {valid:false};
 const to=b.to>today?today:b.to;
 return {valid:!b.from||b.from<=to,from:b.from,to};
}
export function departmentPeriodEntryDay(period,selected,today){
 const b=departmentPeriodBounds(period,today);
 if(!b.valid)return '';
 if(selected&&(!b.from||selected>=b.from)&&selected<=b.to)return selected;
 return b.to;
}
export function departmentPeriodRows(matches=[],feed=[]){
 const key=(day,dept)=>day+'|'+canonicalTicketDepartment(dept);
 const map=new Map();
 for(const raw of feed){
  const k=key(raw.match_date,raw.department),old=map.get(k);
  map.set(k,{match_date:raw.match_date,department:canonicalTicketDepartment(raw.department),appNumbers:[...new Set([...(old?.appNumbers||[]),...(raw.numbers||[]).map(normalizeInvoiceNumber)])],records:old?.records||[]});
 }
 for(const r of matches){
  const k=key(r.match_date,r.department),old=map.get(k)||{match_date:r.match_date,department:canonicalTicketDepartment(r.department),appNumbers:[],records:[]};
  old.records.push(r);map.set(k,old);
 }
 // Preserve separate historical records if two old aliases happen to have
 // been saved on the same date; never merge or hide an existing match.
 return [...map.values()].flatMap(group=>(group.records.length?group.records:[null]).map(record=>{
  const final=record&&['approved','cancelled'].includes(record.status);
  const expected=final?(record.expected||[]):[...manualSystemRows(record?.expected),...group.appNumbers.map(number=>({number}))];
  return {key:record?.id||key(group.match_date,group.department),match_date:group.match_date,department:record?.department||group.department,record,
   systemCount:new Set(expected.map(r=>normalizeInvoiceNumber(r.number))).size,appCount:final?new Set((record.expected||[]).filter(r=>r.source==='app'||r.source==='both').map(r=>normalizeInvoiceNumber(r.number))).size:group.appNumbers.length,
   physicalCount:record?.physical_count??null,status:record?.status||'pending'};
 })).sort((a,b)=>b.match_date.localeCompare(a.match_date)||a.department.localeCompare(b.department,'ar'));
}
