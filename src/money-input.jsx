import React,{useRef,useLayoutEffect} from 'react';
export function rawMoneyInput(v){return String(v??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[,٬]/g,'').replace(/٫/g,'.')}
export function formatMoneyInput(v){const s=rawMoneyInput(v);if(!/^-?\d*(\.\d*)?$/.test(s))return s;const [whole,frac]=s.split('.');return whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(frac===undefined?'':'.'+frac)}
export default function MoneyInput({value,onChange,min,max,step,type,inputMode,...props}){
 const ref=useRef(null),caret=useRef(null);
 useLayoutEffect(()=>{if(ref.current&&caret.current!==null){let seen=0,i=0;for(;i<ref.current.value.length&&seen<caret.current;i++)if(ref.current.value[i]!==',')seen++;ref.current.setSelectionRange(i,i);caret.current=null}},[value]);
 function change(e){const raw=rawMoneyInput(e.target.value);if(!/^-?\d*(\.\d{0,2})?$/.test(raw))return;caret.current=rawMoneyInput(e.target.value.slice(0,e.target.selectionStart)).length;const n=Number(raw);e.target.setCustomValidity(raw!==''&&(!Number.isFinite(n)||(min!==undefined&&n<Number(min))||(max!==undefined&&n>Number(max)))?'أدخل مبلغاً ضمن النطاق المسموح':'');onChange?.({target:{value:raw},currentTarget:{value:raw}})}
 return <input {...props} ref={ref} type="text" inputMode="decimal" dir="ltr" value={formatMoneyInput(value)} onChange={change}/>;
}
