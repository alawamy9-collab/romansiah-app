import React,{useEffect,useMemo,useState} from 'react';
import {BarChart3,ClipboardPaste,List,RefreshCw} from 'lucide-react';
import {supabase} from './supabase';
import ManufacturingPeriodFilter from './manufacturing-period-filter';
import {makeManufacturingPeriod,fetchManufacturingPeriodRows,manufacturingPeriodBounds,manufacturingToday} from './manufacturing-period';
import SalesPasteEntry from './sales-paste-entry';
import PosSalesDetails from './pos-sales-details';
import PosSalesDayDelete from './pos-sales-day-delete';
import CentralManualSales from './central-manual-sales';
import {SALE_DEPARTMENTS,summarizePos,isServiceSale,posSalesStatus} from './pos-sales';
import {departmentNames} from './manufacturing-departments';
import {salesPasteKey} from './sales-paste';
const fmt=value=>value===null||value===undefined?'—':Number(value).toLocaleString('en-US',{maximumFractionDigits:4});
const status=posSalesStatus;
export default function PosSalesReports({profile,isVisible,reportOnly=false}){
 const [tab,Tab]=useState('reports'),[period,Period]=useState(()=>makeManufacturingPeriod()),[date,DateValue]=useState(manufacturingToday),[group,Group]=useState(''),[search,Search]=useState(''),[standard,Standard]=useState('all'),[rows,Rows]=useState([]),[catalog,Catalog]=useState([]),[busy,Busy]=useState(false),[saving,Saving]=useState(false),[error,ErrorText]=useState(''),[canCreate,CanCreate]=useState(false),[refresh,Refresh]=useState(0);
 useEffect(()=>{if(!isVisible)return;let live=true;async function load(){
  Busy(true);ErrorText('');
  try{
   const result=await supabase.rpc('has_item_permission',{p_section_key:'stocktake_reports',p_item_key:'create_report',p_action_key:'create',p_owner_user_id:profile.id});
   if(live)CanCreate(!reportOnly&&result.data===true);
   const all=[];
   for(let offset=0;;offset+=500){
    const c=await supabase.from('pos_sales_catalog').select('id,group_name,product_name,unit,has_standard,is_service,last_seen').eq('branch_id',profile.branch_id).order('id').range(offset,offset+499);
    if(c.error)throw c.error;all.push(...(c.data||[]));if((c.data||[]).length<500)break;
   }
   if(live)Catalog(all);
   if(!manufacturingPeriodBounds(period).valid){if(live)Rows([]);return;}
   const r=await fetchManufacturingPeriodRows(()=>supabase.from('pos_sales_daily').select('*').eq('branch_id',profile.branch_id),'sale_date',period);
   if(r.error)throw r.error;if(live)Rows(r.data||[]);
  }catch(e){if(live){Rows([]);ErrorText(e.message||'تعذر تحميل تقارير المبيعات');}}
  finally{if(live)Busy(false);}
 }load();return()=>{live=false};},[isVisible,profile.branch_id,profile.id,period,refresh,reportOnly]);
 const groups=useMemo(()=>[...new Set([...catalog,...rows].map(r=>r.group_name))].sort((a,b)=>a.localeCompare(b,'ar')),[catalog,rows]);
 const knownGroupKeys=new Set(SALE_DEPARTMENTS.flatMap(departmentNames).map(salesPasteKey));
 const importGroups=[...SALE_DEPARTMENTS,...groups.filter(g=>!knownGroupKeys.has(salesPasteKey(g)))];
 const filter=r=>(!group||r.group_name===group)&&(!search||String(r.product_name).includes(search.trim()))&&(standard==='all'||(standard==='service'?isServiceSale(r):!isServiceSale(r)&&(standard==='yes')===!!r.has_standard));
 const filtered=rows.filter(filter),catalogFiltered=catalog.filter(filter),summary=summarizePos(filtered);
 return <section className="stocktake-list" dir="rtl">
  <div className="stocktake-form-head"><div><h2>المبيعات</h2></div><button type="button" className="soft" onClick={()=>Refresh(x=>x+1)} disabled={busy||saving}><RefreshCw size={18}/> تحديث</button></div>
  <div className="stocktake-actions" style={{justifyContent:'flex-start',flexWrap:'wrap'}}>
   <button type="button" className={tab==='reports'?'primary':'soft'} onClick={()=>Tab('reports')} disabled={saving}><BarChart3/> تقارير المبيعات</button>
   <button type="button" className={tab==='catalog'?'primary':'soft'} onClick={()=>Tab('catalog')} disabled={saving}><List/> الأصناف والمجموعات</button>
   {canCreate&&<button type="button" className={tab==='manual'?'primary':'soft'} disabled={saving} onClick={()=>Tab('manual')}><List/> إدخال كمية المبيعات</button>}
   {canCreate&&<button type="button" className={tab==='import'?'primary':'soft'} onClick={()=>Tab('import')} disabled={saving}><ClipboardPaste/> استيراد مبيعات</button>}
  </div>
  {error&&<p className="alert" role="alert">{error}</p>}
  {tab==='manual'&&canCreate?<><div className="stocktake-filters"><label>تاريخ الإدخال<input type="date" value={date} disabled={saving} onChange={e=>DateValue(e.target.value)}/></label></div><CentralManualSales key={date} profile={profile} date={date} disabled={saving} onChanged={()=>Refresh(x=>x+1)}/></>:tab==='import'&&canCreate?<><div className="stocktake-filters"><label>تاريخ الإدخال<input type="date" value={date} disabled={saving} onChange={e=>DateValue(e.target.value)}/></label></div><SalesPasteEntry profile={profile} department="" departments={importGroups} date={date} busy={saving} setBusy={Saving} onSaved={()=>Refresh(x=>x+1)}/></>:<>
   {tab==='reports'&&<ManufacturingPeriodFilter period={period} onChange={Period} disabled={busy||saving}>{canCreate&&period.mode==='day'&&<PosSalesDayDelete date={period.day} rows={rows} disabled={busy||saving} onChanged={()=>Refresh(x=>x+1)}/>}</ManufacturingPeriodFilter>}
   <div className="stocktake-filters">
    <label>المجموعة<select value={group} onChange={e=>Group(e.target.value)}><option value="">كل المجموعات</option>{groups.map(g=><option key={g}>{g}</option>)}</select></label>
    <label>الصنف<input value={search} onChange={e=>Search(e.target.value)} placeholder="ابحث باسم الصنف"/></label>
    <label>معايير الاستهلاك<select value={standard} onChange={e=>Standard(e.target.value)}><option value="all">الكل</option><option value="yes">له معيار</option><option value="no">يحتاج معياراً</option><option value="service">سلع خدمية</option></select></label>
   </div>
   {busy?<p role="status">جارٍ تحميل المبيعات...</p>:tab==='catalog'?<div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>المجموعة</th><th>الصنف</th><th>الوحدة</th><th>آخر تاريخ</th><th>معيار الاستهلاك</th></tr></thead><tbody>{catalogFiltered.map(r=><tr key={r.id}><td>{r.group_name}</td><td>{r.product_name}</td><td>{r.unit}</td><td>{r.last_seen}</td><td style={{color:r.has_standard||isServiceSale(r)?'#16633c':'#96610a'}}>{status(r)}</td></tr>)}</tbody></table>{!catalogFiltered.length&&<p className="auto-note">لا توجد أصناف محفوظة.</p>}</div>:<>
    <div className="stocktake-filters">
     <div className="stocktake-form"><small>إجمالي المبيعات المسعّرة</small><h2>{fmt(summary.revenue)}</h2></div>
     <div className="stocktake-form"><small>عدد سجلات المبيعات</small><h2>{filtered.length}</h2></div>
     <div className="stocktake-form"><small>سجلات تحتاج معيار استهلاك</small><h2>{summary.missingStandard}</h2></div><div className="stocktake-form"><small>سجلات سلع خدمية</small><h2>{summary.serviceCount}</h2></div>
    </div>
    {summary.unknownPrice>0&&<p className="auto-note">{summary.unknownPrice} سجل بلا إجمالي سعر؛ غير محتسب في الإجمالي النقدي أعلاه.</p>}
    <h3>ملخص المبيعات حسب المجموعة</h3>
    <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>المجموعة</th><th>عدد السجلات</th><th>الإجمالي المسعّر</th><th>سجلات بلا إجمالي</th></tr></thead><tbody>{summary.groups.map(g=><tr key={g.name}><td>{g.name}</td><td>{g.count}</td><td>{fmt(g.revenue)}</td><td>{g.unknownPrice}</td></tr>)}</tbody></table></div>
    <h3>بيان المبيعات التفصيلي</h3>
    <PosSalesDetails rows={filtered} canEdit={canCreate} disabled={saving||busy} onChanged={()=>Refresh(x=>x+1)}/>
   </>}
  </>}
 </section>;
}
