import React,{useEffect,useState} from 'react';
import {supabase} from './supabase';
import ManufacturingPeriodFilter from './manufacturing-period-filter.jsx';
import {makeManufacturingPeriod} from './manufacturing-period.js';
import {cashierPeriodBounds} from './cashier-period.js';
import {fetchJournalAccountMovements,journalAccountStatement} from './journal-account-statement.js';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Aden',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const money=n=>Math.abs(n).toLocaleString('en-US',{maximumFractionDigits:2});
const balance=n=>money(n)+(n>0?' مدين':n<0?' دائن':'');
export default function JournalAccountStatement({accounts,revision=0}){
 const [account,Account]=useState(''),[period,Period]=useState(()=>({...makeManufacturingPeriod(today()),mode:'all'})),[rows,Rows]=useState([]),[busy,Busy]=useState(false),[error,ErrorMsg]=useState('');
 const bounds=cashierPeriodBounds(period,today());
 useEffect(()=>{let live=true;Rows([]);ErrorMsg('');Busy(false);if(!account||!bounds.valid)return;Busy(true);fetchJournalAccountMovements(supabase,account,bounds.to).then(r=>{if(live)Rows(r)}).catch(e=>{if(live)ErrorMsg(e.message)}).finally(()=>{if(live)Busy(false)});return()=>{live=false}},[account,bounds.valid,bounds.to,revision]);
 const result=journalAccountStatement(rows,bounds.from,bounds.to);const chosen=accounts.find(a=>a.id===account);
 return <section className="records operation-form"><h2>كشف حساب القيود</h2><p>رصيد الحساب من القيود اليدوية والآلية المسجلة في الأستاذ العام. أرصدة الصناديق الكاملة موجودة في قسم الصناديق.</p><label>الحساب<select value={account} onChange={e=>Account(e.target.value)}><option value="">اختر الحساب</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.account_name}</option>)}</select></label><ManufacturingPeriodFilter period={period} onChange={Period}/>{error&&<div className="alert">{error}</div>}{account&&bounds.valid&&!error&&<>{busy?<p>جارٍ تحميل كشف الحساب…</p>:<><h3>{chosen?.account_name}</h3><div className="cashier-summary"><div>الرصيد السابق<b>{balance(result.opening)}</b></div><div>إجمالي المدين<b>{money(result.debit)}</b></div><div>إجمالي الدائن<b>{money(result.credit)}</b></div><div>الرصيد الختامي<b>{balance(result.closing)}</b></div></div><div className="dim-table"><table><thead><tr><th>التاريخ</th><th>رقم القيد</th><th>الحساب المقابل / البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>{result.items.map(r=><tr key={r.line_id}><td>{r.entry_date}</td><td>{r.entry_number}</td><td>{r.counterparty}<small className="dim-source-count">{r.description}</small></td><td>{r.entry_side==='debit'?money(Number(r.amount)):'—'}</td><td>{r.entry_side==='credit'?money(Number(r.amount)):'—'}</td><td>{balance(r.balance)}</td></tr>)}</tbody></table>{!result.items.length&&<p className="report-empty">لا توجد قيود في هذه الفترة.</p>}</div></>}</>}</section>;
}
