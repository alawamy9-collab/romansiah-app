// A positive difference means standard consumption exceeds issued quantity (زيادة).
// A negative difference means more was issued than the standard (عجز).
const THRESHOLD=0.0005;
export function manufacturingVariance(expected,issued){
 const n=Number(expected||0)-Number(issued||0);
 return Number.isFinite(n)&&Math.abs(n)>=THRESHOLD?n:0;
}
export function varianceStatus(value){
 return Math.abs(value)<THRESHOLD?'متطابق':value<0?'عجز (المصروف أكثر من المعيار)':'زيادة (المصروف أقل من المعيار)';
}
export function formatManufacturingVariance(value){
 const n=Number(value)||0;
 const abs=Math.round(Math.abs(n)*1000)/1000;
 return abs?(n<0?'−':'+')+abs.toLocaleString('en-US',{maximumFractionDigits:3}):'0';
}
export function summarizeManufacturingVariance(rows){
 const makeGroup=()=>({count:0,quantities:new Map(),items:[]});
 const deficit=makeGroup(),surplus=makeGroup(),matched=makeGroup();
 for(const row of rows||[]){
  if(row.review)continue;
  const n=Number(row.difference);
  if(!Number.isFinite(n))continue;
  const group=Math.abs(n)<THRESHOLD?matched:n<0?deficit:surplus;
  const unit=String(row.unit||'').trim()||'وحدة غير محددة';
  // Never combine raw quantities with different units.
  group.count++;
  const quantity=group===matched?Number(row.expected??row.received??row.issued??0):n;
  group.items.push({name:String(row.name||row.material_name||'—'),department:String(row.department||''),unit,quantity});
  group.quantities.set(unit,(group.quantities.get(unit)||0)+quantity);
 }
 const finish=group=>({count:group.count,items:group.items,quantities:[...group.quantities].map(([unit,quantity])=>({unit,quantity})).sort((a,b)=>a.unit.localeCompare(b.unit,'ar'))});
 return {deficit:finish(deficit),surplus:finish(surplus),matched:finish(matched)};
}

export function manufacturingVarianceRowClass(value){
 return 'manufacturing-variance-row '+(Math.abs(Number(value)||0)<THRESHOLD?'variance-matched':value<0?'variance-deficit':'variance-surplus');
}
