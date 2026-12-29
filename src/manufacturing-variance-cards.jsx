import React from 'react';
import './manufacturing-variance.css';
import {TrendingDown,TrendingUp} from 'lucide-react';
import {summarizeManufacturingVariance,formatManufacturingVariance} from './manufacturing-variance';

export function VarianceQuantity({value,unit}){
 const color=value<0?'#b42318':value>0?'#167349':undefined;
 return <strong style={{color,whiteSpace:'nowrap'}}><bdi dir="ltr">{formatManufacturingVariance(value)}</bdi> {unit}</strong>;
}
export default function ManufacturingVarianceCards({rows,variant='stocktake'}){
 const {deficit,surplus}=summarizeManufacturingVariance(rows);
 const groups=[{label:'أصناف العجز',data:deficit,color:'#b42318',Icon:TrendingDown},{label:'أصناف الزيادة',data:surplus,color:'#167349',Icon:TrendingUp}];
 return <>{groups.map(({label,data,color,Icon})=><article key={label} className={variant==='stocktake'?'stocktake-report-card':undefined}>
  <small style={{display:'flex',alignItems:'center',gap:6,color}}><Icon size={18}/>{label}</small>
  {variant==='stocktake'?<h3 style={{color,margin:'8px 0'}}>{data.count} صنف</h3>:<b style={{color}}>{data.count} صنف</b>}
  {data.quantities.length?<div style={{display:'flex',flexWrap:'wrap',gap:8}}>{data.quantities.map(x=><span key={x.unit} style={{color,background:color+'12',padding:'5px 8px',borderRadius:6,fontSize:13,fontWeight:700,whiteSpace:'nowrap'}}><bdi dir="ltr">{formatManufacturingVariance(x.quantity)}</bdi> {x.unit}</span>)}</div>:<small>لا توجد كميات</small>}
 </article>)}</>;
}
