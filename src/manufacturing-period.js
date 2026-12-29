// Shared period handling for manufacturing screens. ISO dates avoid timezone shifts.
export const manufacturingToday=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
export const makeManufacturingPeriod=(day=manufacturingToday())=>({mode:'day',day,month:day.slice(0,7),from:day.slice(0,7)+'-01',to:day});
export const asManufacturingPeriod=value=>typeof value==='string'?makeManufacturingPeriod(value):value||makeManufacturingPeriod();
export function manufacturingPeriodBounds(value,today=manufacturingToday()){
 const p=asManufacturingPeriod(value);
 if(p.mode==='all')return {from:null,to:today,valid:true};
 if(p.mode==='month'){
  if(!/^\d{4}-\d{2}$/.test(p.month||''))return {valid:false};
  const [year,month]=p.month.split('-').map(Number);
  if(month<1||month>12)return {valid:false};
  const end=new Date(Date.UTC(year,month,0)).getUTCDate();
  return {from:p.month+'-01',to:p.month+'-'+String(end).padStart(2,'0'),valid:true};
 }
 if(p.mode==='range')return {from:p.from,to:p.to,valid:!!p.from&&!!p.to&&p.from<=p.to};
 return {from:p.day,to:p.day,valid:!!p.day};
}
// A date chosen for new entries must lie inside the active viewing period.
// Use today when possible, otherwise the nearest date within that period.
export function manufacturingEntryDate(value,today=manufacturingToday()){
 const b=manufacturingPeriodBounds(value,today);
 if(!b.valid)return today;
 if(b.from&&today<b.from)return b.from;
 if(today>b.to)return b.to;
 return today;
}
export function periodDayCount(value,dates=[],today=manufacturingToday()){
 const b=manufacturingPeriodBounds(value,today);if(!b.valid)return 0;
 const from=b.from||dates.filter(Boolean).sort()[0];
 if(!from)return 0;
 const end=b.to>today?today:b.to;
 return Math.max(0,Math.floor((Date.parse(end+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000)+1);
}
export function periodLabel(value){
 const b=manufacturingPeriodBounds(value);if(!b.valid)return 'فترة غير صالحة';
 return b.from===b.to?b.to:b.from?b.from+' — '+b.to:'حتى '+b.to;
}
export async function fetchManufacturingPeriodRows(factory,column,value,tieBreaker='id'){
 const b=manufacturingPeriodBounds(value);if(!b.valid)return {data:[],error:new Error('حدد فترة تاريخ صحيحة')};
 const pageSize=500,rows=[];
 for(let offset=0;;offset+=pageSize){
  let q=factory().lte(column,b.to);if(b.from)q=q.gte(column,b.from);
  q=q.order(column,{ascending:false});if(tieBreaker)q=q.order(tieBreaker,{ascending:false});
  const result=await q.range(offset,offset+pageSize-1);
  if(result.error)return {data:[],error:result.error};
  const batch=result.data||[];rows.push(...batch);
  if(batch.length<pageSize)return {data:rows,error:null};
 }
}
