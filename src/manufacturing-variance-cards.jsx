import React from 'react';
import './manufacturing-variance.css';
import {TrendingDown,TrendingUp,CheckCircle2} from 'lucide-react';
import {summarizeManufacturingVariance,formatManufacturingVariance} from './manufacturing-variance';

export function VarianceQuantity({value,unit}){
 const color=value<0?'#b42318':value>0?'#167349':undefined;
 return <strong style={{color,whiteSpace:'nowrap'}}><bdi dir="ltr">{formatManufacturingVariance(value)}</bdi> {unit}</strong>;
}
export default function ManufacturingVarianceCards({rows,variant='stocktake'}){
 const {deficit,surplus,matched}=summarizeManufacturingVariance(rows);
 const showDepartment=new Set((rows||[]).map(x=>x.department)).size>1;
 const groups=[{label:'الأصناف المطابقة',data:matched,color:'#374151',Icon:CheckCircle2,isMatched:true},{label:'أصناف العجز',data:deficit,color:'#b42318',Icon:TrendingDown},{label:'أصناف الزيادة',data:surplus,color:'#167349',Icon:TrendingUp}];
 return <>{groups.map(({label,data,color,Icon,isMatched})=><article key={label} className={(variant==='stocktake'?'stocktake-report-card ':'')+'variance-summary-card'} style={{'--variance-color':color}}>
  <small className="variance-summary-heading"><Icon size={18}/>{label}</small>
  {variant==='stocktake'?<h3 className="variance-summary-count">{data.count} صنف</h3>:<b className="variance-summary-count">{data.count} صنف</b>}
  {data.items.length?<ul className="variance-summary-list" aria-label={label}>{data.items.map((x,i)=><li key={x.department+'¦'+x.name+'¦'+x.unit+'¦'+i}><div className="variance-item-name"><span>{x.name}</span>{showDepartment&&x.department&&<small>{x.department}</small>}</div><span className="variance-item-amount"><bdi dir="ltr">{isMatched?Number(x.quantity||0).toLocaleString('en-US',{maximumFractionDigits:3}):formatManufacturingVariance(x.quantity)}</bdi> {x.unit}</span></li>)}</ul>:<small>لا توجد أصناف</small>}
 </article>)}</>;
}