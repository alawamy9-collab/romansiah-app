import React from 'react';
import {manufacturingPeriodBounds} from './manufacturing-period';
export default function ManufacturingPeriodFilter({period,onChange,children,disabled=false}){
 const change=(key,value)=>onChange({...period,[key]:value});
 const fieldStyle={flex:'1 1 135px',maxWidth:240,minWidth:0};
 const controlStyle={width:'100%',minHeight:44,border:'1px solid var(--line,#ddd)',borderRadius:9,padding:9,background:'var(--surface,#fff)',color:'var(--text,#222)',font:'inherit'};
 return <div>
  <div className="stocktake-filters" style={{display:'flex',alignItems:'flex-end',flexWrap:'wrap',gap:12}}>
   <label style={fieldStyle}>فترة العرض<select style={controlStyle} value={period.mode} disabled={disabled} onChange={e=>change('mode',e.target.value)}><option value="day">خلال اليوم</option><option value="all">حتى اليوم</option><option value="month">خلال شهر</option><option value="range">خلال الفترة (من - إلى)</option></select></label>
   {period.mode==='day'&&<label style={fieldStyle}>التاريخ<input type="date" style={controlStyle} value={period.day} disabled={disabled} onChange={e=>change('day',e.target.value)}/></label>}
   {period.mode==='month'&&<label style={fieldStyle}>الشهر<input type="month" style={controlStyle} value={period.month} disabled={disabled} onChange={e=>change('month',e.target.value)}/></label>}
   {period.mode==='range'&&<><label style={fieldStyle}>من تاريخ<input type="date" style={controlStyle} value={period.from} disabled={disabled} onChange={e=>change('from',e.target.value)}/></label><label style={fieldStyle}>إلى تاريخ<input type="date" style={controlStyle} value={period.to} disabled={disabled} onChange={e=>change('to',e.target.value)}/></label></>}
   {children}
  </div>
  {!manufacturingPeriodBounds(period).valid&&<p className="alert">اختر تاريخ بداية ونهاية صحيحين.</p>}
 </div>;
}
