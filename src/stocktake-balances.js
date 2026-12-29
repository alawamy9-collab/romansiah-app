// Material movements: gross is entered, net is the amount actually issued.
// Returns are recorded on their original movement and shown the next day;
// no duplicate issue or receipt records are generated.
export const dayShift=(date,days)=>{
 const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)
};
export const grossQuantity=r=>Number(r.entered_gross_quantity??r.gross_issued_quantity??(Number(r.issued_quantity||0)+Number(r.remaining_quantity||0)));
export function issueQuantities(gross,remaining=''){
 const has=v=>v!=null&&String(v).trim()!=='';
 if(!has(gross)&&!has(remaining))return null;
 const g=has(gross)?Number(gross):0,r=has(remaining)?Number(remaining):0;
 if(!Number.isFinite(g)||!Number.isFinite(r)||g<0||r<0)return null;
 // Ending stock may contain yesterday's balance. Keep it independently of
 // new warehouse issues; never invent a new issue or store a negative one.
 return {entered_gross_quantity:g,issued_quantity:Math.round(Math.max(0,g-r)*1e6)/1e6,remaining_quantity:r};
}
const clean=v=>String(v||'').trim().replace(/[\u0640\u064B-\u065F]/g,'').replace(/ة/g,'ه').replace(/\s+/g,' ');
export const warehouseItems=[
 {key:'chicken',name:'الدجاج',unit:'حبة',opening:'remaining_from_yesterday',purchases:'purchases_today'},
 {key:'breasts',name:'صدور الدجاج',unit:'جرام',opening:'breasts_opening',purchases:'breasts_purchases_today'},
 {key:'cheese',name:'الجبن المالح',unit:'جرام',opening:'cheese_opening',purchases:'cheese_purchases_today'}
];
export function warehouseMaterial(name,unit,quantity){
 const n=clean(name),u=clean(unit).toLowerCase(),q=Number(quantity)||0;
 const isPiece=['حبه','حبات','عدد','قطعه'].includes(u);
 const kilos=['كيلو','كيلوجرام','كجم','كغ','kg'].includes(u),grams=['جرام','غرام','جم','غ','g'].includes(u);
 if(['دجاج','الدجاج','حبه دجاج','دجاج حبه'].includes(n)&&isPiece)return {key:'chicken',quantity:q};
 if(!kilos&&!grams)return null;
 const factor=kilos?1000:1;
 if(['صدور دجاج','صدور الدجاج','صدر دجاج','صدر الدجاج'].includes(n))return {key:'breasts',quantity:q*factor};
 if(['جبن مالح','الجبن المالح','جبنه مالحه','الجبنه المالحه','جبنه مالح'].includes(n))return {key:'cheese',quantity:q*factor};
 return null;
}
export function warehouseHistory(saved,issues,openingBalances,from,to){
 // Recompute inherited opening balances from the nearest preceding checkpoint,
 // including movements on intervening days; manual saved balances override only
 // their own item and date. An opening inventory is an end-of-day checkpoint.
 const dates=new Set([to]);if(from)dates.add(from);
 const savedMap=new Map(saved.map(r=>[r.report_date,r]));
 const issueMap=new Map(),seedMap=new Map();
 for(const row of saved){if(row.report_date<=to)dates.add(row.report_date)}
 for(const row of issues){
  const m=warehouseMaterial(row.material_name,row.unit,row.issued_quantity);
  if(!m||row.issue_date>to)continue;
  dates.add(row.issue_date);
  const key=row.issue_date+'|'+m.key;
  const totals=issueMap.get(key)||{};
  const dept=row.department==='الشواية'?'الشوايه':row.department;
  totals[dept]=(totals[dept]||0)+m.quantity;
  issueMap.set(key,totals);
 }
 for(const row of openingBalances){
  if(row.department!=='المخزون'||row.balance_date>to)continue;
  const m=warehouseMaterial(row.material_name,row.unit,row.quantity);
  if(!m)continue;
  dates.add(row.balance_date);seedMap.set(row.balance_date+'|'+m.key,m.quantity);
 }
 const current={chicken:null,breasts:null,cheese:null};
 const result=[];
 for(const date of [...dates].filter(Boolean).sort()){
  const record=savedMap.get(date);
  const items=warehouseItems.map(item=>{
   const prior=current[item.key];
   const raw=record?.[item.opening];
   const manual=raw!=null&&(item.key!=='chicken'||record.chicken_opening_manual!==false);
   const opening=manual?Number(raw):prior;
   const purchases=Number(record?.[item.purchases]||0);
   const outgoing=issueMap.get(date+'|'+item.key)||{};
   const issued=Object.values(outgoing).reduce((n,q)=>n+q,0);
   const seed=seedMap.get(date+'|'+item.key);
   const closing=seed!==undefined?seed:opening===null?null:Math.round((opening+purchases-issued)*1e6)/1e6;
   current[item.key]=closing;
   return {...item,opening,automaticOpening:prior,manual,purchases,outgoing,issued,closing,seed};
  });
  if((!from||date>=from)&&date<=to)result.push({date,items});
 }
 return result.reverse();
}
export function carriedMaterialRows(seeds,issues,from,to){
 const seedRows=seeds.map(x=>({...x,available_date:dayShift(x.balance_date,1),kind:'opening'}));
 const returned=issues.filter(x=>Number(x.remaining_quantity)>0).map(x=>({department:x.department,material_name:x.material_name,quantity:Number(x.remaining_quantity),unit:x.unit,balance_date:x.issue_date,available_date:dayShift(x.issue_date,1),kind:'return'}));
 return [...seedRows,...returned].filter(x=>(!from||x.available_date>=from||x.kind==='opening'&&x.balance_date>=from)&& (x.available_date<=to||x.kind==='opening'&&x.balance_date<=to)).sort((a,b)=>b.balance_date.localeCompare(a.balance_date)||a.department.localeCompare(b.department,'ar')||a.material_name.localeCompare(b.material_name,'ar'));
}

// Department opening balances are available on the day after the closing count.
// Project them as read-only receipt/issue rows, never as additional DB movements.
// Warehouse opening inventory remains stock, not an issue to a department.
export function departmentOpeningIssues(seeds,from,to){
 return seeds.filter(x=>x.department!=='المخزون'&&x.balance_date&&Number(x.quantity)>0)
  .map(x=>({department:x.department,material_name:x.material_name,unit:x.unit,
   issue_date:dayShift(x.balance_date,1),issued_quantity:Number(x.quantity),
   gross_issued_quantity:Number(x.quantity),remaining_quantity:0,opening_balance:true}))
  .filter(x=>(!from||x.issue_date>=from)&&x.issue_date<=to);
}
