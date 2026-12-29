import React from 'react';
import {formatSalesEquivalent} from './sales-equivalents';
export default function SalesEquivalentCell({row}){
 const items=row?.equivalents||[];
 if(!items.length)return <span title="لا يوجد معيار إنتاج مرتبط بهذه المادة">—</span>;
 const itemLine=(x,i)=><div key={x.department+'¦'+x.product+'¦'+x.unit+'¦'+i} style={{display:'flex',gap:6,alignItems:'baseline',flexWrap:'wrap',margin:'3px 0'}}><strong style={{whiteSpace:'nowrap',color:x.quantity<0?'#b42318':x.quantity>0?'#167349':undefined}}>{formatSalesEquivalent(x.quantity)} {x.unit}</strong><span>{x.product}{x.department!==row.department?' ('+x.department+')':''}</span></div>;
 return <div style={{minWidth:170,lineHeight:1.5}}>{items.slice(0,2).map(itemLine)}{items.length>2&&<details><summary style={{cursor:'pointer',fontWeight:600}}>عرض {items.length-2} أصناف أخرى</summary>{items.slice(2).map(itemLine)}</details>}</div>;
}
