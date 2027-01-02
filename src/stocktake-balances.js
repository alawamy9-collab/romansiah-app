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
 {key:'cheese',name:'الجبن المالح',unit:'جرام',opening:'cheese_opening',purchases:'cheese_purchases_today'},
 {key:'bread',name:'الخبز العيش',unit:'كيس',automaticPurchases:true}
];
export function warehouseMaterial(name,unit,quantity,code){
 const n=clean(name),u=clean(unit).toLowerCase(),q=Number(quantity)||0;
 if(['كيس','اكياس','أكياس'].includes(u)&&(String(code||'')==='1604095'||['الخبز العيش','خبز عيش','خبز العيش','الخبز عيش'].includes(n)))return {key:'bread',quantity:q};
 const isPiece=['حبه','حبات','عدد','قطعه'].includes(u);
 const kilos=['كيلو','كيلوجرام','كجم','كغ','kg'].includes(u),grams=['جرام','غرام','جم','غ','g'].includes(u);
 if(['دجاج','الدجاج','حبه دجاج','دجاج حبه','دجاج حجم 1100 جرام'].includes(n)&&isPiece)return {key:'chicken',quantity:q};
 if(!kilos&&!grams)return null;
 const factor=kilos?1000:1;
 if(['صدور دجاج','صدور الدجاج','صدر دجاج','صدر الدجاج'].includes(n))return {key:'breasts',quantity:q*factor};
 if(['جبن مالح','الجبن المالح','جبنه مالحه','الجبنه المالحه','جبنه مالح'].includes(n))return {key:'cheese',quantity:q*factor};
 return null;
}
export function warehouseHistory(saved,issues,openingBalances,from,to,breadPurchases=[]){
 // Recompute inherited opening balances from the nearest preceding checkpoint,
 // including movements on intervening days; manual saved balances override only
 // their own item and date. An opening inventory is an end-of-day checkpoint.
 const dates=new Set([to]);if(from)dates.add(from);
 const savedMap=new Map(saved.map(r=>[r.report_date,r]));
 const issueMap=new Map(),seedMap=new Map(),breadByDate=new Map();
 for(const row of breadPurchases){const date=row.purchase_date;if(!date||date>to)continue;const quantity=Number(row.quantity);if(!Number.isFinite(quantity)||quantity<0)continue;dates.add(date);breadByDate.set(date,(breadByDate.get(date)||0)+quantity);}
 for(const row of saved){if(row.report_date<=to)dates.add(row.report_date)}
 for(const row of issues){
  if(row.department==='المخزون'||row.opening_balance)continue;
  const m=warehouseMaterial(row.material_name,row.unit,grossQuantity(row),row.inventory_item_code);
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
 const current=Object.fromEntries(warehouseItems.map(item=>[item.key,null]));
 const result=[];
 for(const date of [...dates].filter(Boolean).sort()){
  const record=savedMap.get(date);
  const items=warehouseItems.map(item=>{
   const prior=current[item.key];
   const raw=item.automaticPurchases?null:record?.[item.opening];
   const manual=raw!=null&&(item.key!=='chicken'||record.chicken_opening_manual!==false);
   const opening=manual?Number(raw):prior;
   const purchases=item.automaticPurchases?(breadByDate.get(date)||0):Number(record?.[item.purchases]||0);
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
 const returned=latestIssueCounts(issues).filter(x=>Number(x.remaining_quantity)>0).map(x=>({department:x.department,material_name:x.material_name,quantity:Number(x.remaining_quantity),unit:x.unit,balance_date:x.issue_date,available_date:dayShift(x.issue_date,1),kind:'return'}));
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

// A closing balance is a snapshot, never another warehouse movement.
const countOrder=r=>[r.recorded_at||r.created_at||'',String(r.source_ordinal||0).padStart(8,'0'),r.id||''].join('|');
export function latestIssueCounts(issues){
 const latest=new Map();
 for(const r of issues){
  if(r.remaining_quantity===null||r.remaining_quantity===undefined)continue;
  const k=[r.issue_date,r.department==='الشواية'?'الشوايه':r.department,clean(r.material_name),clean(r.unit)].join('¦');
  const old=latest.get(k);if(!old||countOrder(r)>=countOrder(old))latest.set(k,r);
 }
 return [...latest.values()];
}
export function dailyOrderIssueTotals(issues){
 const totals=new Map(),counts=new Map();
 for(const r of issues){
  const k=[r.issue_date,r.department==='الشواية'?'الشوايه':r.department,clean(r.material_name),clean(r.unit)].join('¦');
  const t=totals.get(k)||{issue_date:r.issue_date,department:r.department,material_name:r.material_name,unit:r.unit,gross:0,remaining:null,orders:new Set()};
  t.gross+=grossQuantity(r);if(r.source_order_id)t.orders.add(r.source_order_id);totals.set(k,t);
  if(r.remaining_quantity!=null&&(!counts.has(k)||countOrder(r)>=countOrder(counts.get(k))))counts.set(k,r);
 }
 return [...totals.entries()].filter(([,v])=>v.orders.size).map(([k,v])=>({...v,remaining:counts.has(k)?Number(counts.get(k).remaining_quantity):null}));
}
// Reconcile department stock, not warehouse issues. Opening quantities are
// carried forward until the next recorded closing; never count the same stock
// twice when a period contains several days. Dates without an actual count
// cannot establish consumption.
export function departmentActualUsage(issues,seeds,from,to,normalize,movements=[]){
 const byMaterial=new Map(), result=[];
 function event(department,name,unit,date,code){
  const item=normalize(department,name,0,unit,code);
  if(!byMaterial.has(item.key))byMaterial.set(item.key,{item,days:new Map()});
  const group=byMaterial.get(item.key);
  if(!group.days.has(date))group.days.set(date,{gross:0,transfer:0,remaining:0,seed:null,counted:false});
  return group.days.get(date);
 }
 for(const seed of seeds){
  if(seed.department==='المخزون'||!seed.balance_date||seed.balance_date>=to)continue;
  const d=dayShift(seed.balance_date,1),n=normalize(seed.department,seed.material_name,seed.quantity,seed.unit);
  const e=event(seed.department,seed.material_name,seed.unit,d);e.seed=(e.seed??0)+n.amount;
 }
 for(const row of issues){
  if(!row.issue_date||row.issue_date>to||row.department==='المخزون')continue;
  const e=event(row.department,row.material_name,row.unit,row.issue_date,row.inventory_item_code);
  e.gross+=normalize(row.department,row.material_name,grossQuantity(row),row.unit,row.inventory_item_code).amount;
  if(row.remaining_quantity!==null&&row.remaining_quantity!==undefined&&(!e.lastCount||countOrder(row)>=e.lastCount)){
   e.remaining=normalize(row.department,row.material_name,Number(row.remaining_quantity),row.unit,row.inventory_item_code).amount;e.counted=true;e.lastCount=countOrder(row);
  }
 }
 for(const m of movements){
  if(m.kind!=='transfer'||m.item_kind!=='raw'||!m.movement_date||m.movement_date>to)continue;
  for(const [department,sign] of [[m.source_department,-1],[m.target_department,1]]){
   if(!department)continue;
   const e=event(department,m.item_name,m.unit,m.movement_date);
   e.transfer+=sign*normalize(department,m.item_name,m.quantity,m.unit).amount;
  }
 }
 for(const {item,days} of byMaterial.values()){
  let carried=0;
  const timeline=[...days].sort(([a],[b])=>a.localeCompare(b));
  for(const [index,[date,e]] of timeline.entries()){
   if(e.seed!==null)carried=e.seed;
   const opening=carried, available=opening+e.gross+e.transfer;
   const discrepancy=e.counted?Math.max(0,e.remaining-available):Math.max(0,-available);
   const used=e.counted?Math.max(0,available-e.remaining):0;
   // A later count in the same reporting period reconciles the seed, so the
   // month total is not marked unclosed solely because of an empty first day.
   const futureCount= !e.counted&&timeline.slice(index+1).find(([,next])=>next.counted||next.seed!==null)?.[1]?.counted;
   if(!futureCount&&(!from||date>=from)&&date<=to)result.push({department:item.department,material_name:item.name,unit:item.unit,issue_date:date,issued_quantity:used,opening_quantity:opening,new_quantity:e.gross,remaining_quantity:e.counted?e.remaining:null,unexplained_quantity:discrepancy,unclosed:!e.counted});
   if(e.counted)carried=e.remaining;else carried=available;
  }
 }
 return result;
}
