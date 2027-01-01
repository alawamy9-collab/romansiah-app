import React,{useEffect,useMemo,useRef,useState} from 'react';
import {FileText,RefreshCw,Download,ArrowRight,Pencil,Trash2} from 'lucide-react';
import {supabase} from './supabase';
import ManufacturingPeriodFilter from './manufacturing-period-filter';
import {makeManufacturingPeriod,manufacturingPeriodBounds,fetchManufacturingPeriodRows} from './manufacturing-period';
import {departmentMatchReportRow,departmentReportTotals} from './department-invoice-report.js';
import {shareElementAsPdf} from './pdf';
import './department-invoice-matches.css';
import {useDepartmentMatchAccess,deleteDepartmentMatch} from './department-match-access.jsx';
import {isProtectedMatch} from './department-match-access.js';
const fmt=n=>n==null?'—':Number(n).toLocaleString('en-US');
const escape=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
const datePeriod=day=>day?{...makeManufacturingPeriod(),mode:'day',day}:makeManufacturingPeriod();
export default function DepartmentInvoiceReport({profile,initialDay,initialPeriod,onBack,onOpen,onEdit}){
 const {canEdit,canDelete}=useDepartmentMatchAccess(profile);
 const [period,Period]=useState(()=>initialPeriod||datePeriod(initialDay)),[rows,Rows]=useState([]),[busy,Busy]=useState(false),[error,ErrorMsg]=useState(''),[department,Department]=useState(''),[status,Status]=useState('all'),[selected,Selected]=useState(null),[revision,Revision]=useState(0);
 const reportRef=useRef(null);
 useEffect(()=>{let live=true;Rows([]);Selected(null);ErrorMsg('');if(!manufacturingPeriodBounds(period).valid){Busy(false);return}Busy(true);
  fetchManufacturingPeriodRows(()=>supabase.from('department_invoice_matches').select('*').eq('branch_id',profile.branch_id),'match_date',period).then(r=>{if(!live)return;if(r.error)ErrorMsg(r.error.message);else Rows((r.data||[]).map(departmentMatchReportRow).sort((a,b)=>b.match_date.localeCompare(a.match_date)||a.department.localeCompare(b.department,'ar')))}).catch(e=>{if(live)ErrorMsg(e.message)}).finally(()=>{if(live)Busy(false)});return()=>{live=false};
 },[profile.branch_id,profile.id,period,revision]);
 const departments=[...new Set(rows.map(r=>r.department))].sort((a,b)=>a.localeCompare(b,'ar'));
 const visible=useMemo(()=>rows.filter(r=>(!department||r.department===department)&&(status==='all'||status==='differences'&&r.result==='معتمدة بفروقات'||status==='matched'&&r.status==='approved'&&r.result!=='معتمدة بفروقات'||r.status===status)),[rows,department,status]);
 const totals=departmentReportTotals(visible),detail=visible.find(r=>r.id===selected);
 async function remove(r){if(busy||!canDelete(r)||!confirm('حذف مطابقة '+r.department+' بتاريخ '+r.match_date+' نهائياً؟'))return;Busy(true);ErrorMsg('');try{await deleteDepartmentMatch(r);Rows(old=>old.filter(x=>x.id!==r.id));Selected(null);Revision(n=>n+1)}catch(e){ErrorMsg(e.message)}finally{Busy(false)}}
 function edit(r){if(!canEdit(r)||!onEdit)return;if(isProtectedMatch(r)&&!confirm('تعديل مطابقة '+r.department+' المعتمدة أو الملغاة؟ ستُراجع النتيجة وتحفظ من جديد.'))return;onEdit(r)}
 const cards=[['السجلات',totals.records],['معتمدة',totals.approved],['مطابقة',totals.matched],['معتمدة بفروقات',totals.differences],['مسودات',totals.drafts],['ملغاة',totals.cancelled],['فواتير النظام (المعتمدة)',totals.system],['العدد الفعلي (المعتمدة)',totals.physical],['المفقودة المحددة',totals.missing],['الزائدة المحددة',totals.extra]];
 const exportCsv=()=>{
  const data=[['التاريخ','القسم','مسؤول القسم','النظام','الفعلي','الفرق','طريقة المطابقة','الحالة','المفقودة','الزائدة','غير المفحوصة','الملاحظات'],...visible.map(r=>[r.match_date,r.department,r.manager_name,r.systemCount,r.physicalCount,r.net,r.method,r.result,r.missing.join('، '),r.extra.join('، '),r.pending.join('، '),r.notes])].map(r=>r.map(escape).join(',')).join('\n');
  const url=URL.createObjectURL(new Blob(['\ufeff'+data],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='تقارير-مطابقة-فواتير-الأقسام.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return <div className="team-cashier dim-page" dir="rtl"><div className="page-title"><div><h2>تقارير مطابقة فواتير الأقسام</h2><p>ملخص المطابقات، الفواتير المفقودة والزائدة، وحالة كل قسم خلال الفترة.</p></div>{onBack&&<button className="soft" onClick={onBack}><ArrowRight size={18}/> العودة للمطابقة</button>}</div>
 <section className="records operation-form"><ManufacturingPeriodFilter period={period} onChange={Period} disabled={busy}><button className="soft" onClick={()=>Revision(n=>n+1)} disabled={busy}><RefreshCw size={16}/> تحديث</button></ManufacturingPeriodFilter><div className="cashier-field-grid"><label>القسم<select value={department} onChange={e=>{Department(e.target.value);Selected(null)}}><option value="">جميع الأقسام</option>{departments.map(d=><option key={d}>{d}</option>)}</select></label><label>الحالة<select value={status} onChange={e=>{Status(e.target.value);Selected(null)}}><option value="all">الكل</option><option value="approved">معتمدة</option><option value="matched">مطابقة دون فروقات</option><option value="differences">معتمدة بفروقات</option><option value="draft">مسودة</option><option value="cancelled">ملغاة</option></select></label></div><div className="team-actions"><button className="soft" disabled={busy} onClick={exportCsv}><Download size={16}/> تصدير Excel / CSV</button><button className="soft" disabled={busy} onClick={()=>shareElementAsPdf(reportRef.current,{filename:'تقارير-مطابقة-فواتير-الأقسام',title:'تقارير مطابقة فواتير الأقسام'}).catch(e=>ErrorMsg(e.message))}><FileText size={16}/> حفظ / مشاركة PDF</button></div></section>
 {error&&<p role="alert" className="alert">{error}</p>}
 <div ref={reportRef}><div className="report-grid">{cards.map(([label,n])=><div className="report-card" key={label}><small>{label}</small><b>{fmt(n)}</b></div>)}</div>
 <section className="records report-section"><h3>بيان المطابقات</h3><small>فواتير النظام والعدد الفعلي في الإجماليات تخص المطابقات المعتمدة فقط.</small>
 <div className="report-table-wrap"><table className="report-table"><thead><tr><th>التاريخ</th><th>القسم</th><th>مسؤول القسم</th><th>النظام</th><th>الفعلي</th><th>الفرق</th><th>طريقة المطابقة</th><th>الحالة</th><th>التفاصيل</th></tr></thead><tbody>{visible.map(r=><tr key={r.id}><td>{r.match_date}</td><td>{r.department}</td><td>{r.manager_name||'—'}</td><td>{fmt(r.systemCount)}</td><td>{fmt(r.physicalCount)}</td><td className={r.net===0?'balanced':r.net!=null?'deficit':''}>{r.net==null?'—':r.net>0?'+'+fmt(r.net):fmt(r.net)}</td><td>{r.method}</td><td className={r.result==='معتمدة بفروقات'?'deficit':r.status==='approved'?'balanced':''}>{r.result}</td><td><button className="soft" onClick={()=>Selected(selected===r.id?null:r.id)}>عرض</button>{onOpen&&<button className="soft" onClick={()=>onOpen(r)}>فتح المطابقة</button>}{onEdit&&canEdit(r)&&<button className="soft" disabled={busy} onClick={()=>edit(r)}><Pencil size={14}/> تعديل</button>}{canDelete(r)&&<button className="soft danger-soft" disabled={busy} onClick={()=>remove(r)}><Trash2 size={14}/> حذف</button>}</td></tr>)}</tbody></table></div>{!visible.length&&<p className="report-empty">{busy?'جارٍ تحميل المطابقات…':'لا توجد مطابقات محفوظة للفترة المحددة.'}</p>}
 {detail&&<section className="records"><h4>{detail.department} — {detail.match_date}</h4><p>{detail.method} · {detail.result}</p>{detail.method==='بالعدد فقط'?<p>تمت مطابقة العدد دون فحص أرقام الفواتير فرديًا.</p>:<><p>الفواتير المفحوصة: {fmt(detail.checked)}</p><p>الفواتير المفقودة: {detail.missing.join('، ')||'لا توجد فواتير مفقودة محددة'}</p><p>الفواتير الزائدة: {detail.extra.join('، ')||'لا توجد'}</p>{detail.pending.length>0&&<p>غير مفحوصة بعد: {detail.pending.join('، ')}</p>}</>}<p>الملاحظات: {detail.notes||'—'}</p></section>}
 </section></div></div>;
}
