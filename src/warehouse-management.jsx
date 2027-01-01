import MoneyInput from "./money-input.jsx";
import {useManufacturingReviewRevision} from './manufacturing-review-sync.js';
import React,{useEffect,useRef,useState,useMemo} from 'react';
import {Boxes,ClipboardList,Plus,Camera,Upload,RefreshCw,Save,Check,Trash2,Pencil,FileSpreadsheet,Copy,Eye,RotateCw,Search} from 'lucide-react';
import {supabase} from './supabase';
import {departmentReportName,departmentStorageName,correctedIncomingMaterials} from './manufacturing-departments';
import {modelMaterialIdentity,modelMaterialKey,modelMaterialName} from './model-material-identity.js';
import {falafelIncomingMaterials} from './manufacturing-standards';
import ManufacturingPeriodFilter from './manufacturing-period-filter';
import {makeManufacturingPeriod,manufacturingPeriodBounds,fetchManufacturingPeriodRows,manufacturingToday} from './manufacturing-period';
import {WAREHOUSE_DEPARTMENTS,warehouseKey,warehouseNumber,issueUnit,convertUnit,matchesFor,chooseWarehouseItem,checkIssueLine,lineTotal,exportHeaders,exportRows,warehouseExcel,warehouseCopy} from './warehouse-core';
import {readWarehouseImage} from './warehouse-ocr';
import './warehouse-management.css';
const manager=r=>['owner','manager','admin','administrator','مدير','المدير'].includes(String(r||'').toLowerCase());
const uid=()=>crypto.randomUUID();
const newLine=()=>({id:uid(),read_name:'',item_id:'',catalog_name:'',unit:'',quantity:'',remaining:'',unit_price:'',discount:'',expiry:'',notes:'',confirmed:false});
const emptyItem=()=>({name:'',item_code:'',barcode:'',category:'',unit:'',small_unit:'',large_unit:'',conversion_factor:'',warehouse_issue_unit:'',warehouse_brand:'',warehouse_pack:'',warehouse_price:'',warehouse_aliases:[],warehouse_links:[],is_active:true});
const orderFields='id,branch_id,department,document_date,document_number,reference_number,cost_center,notes,source,status,lines,created_by,creator_name,created_at,updated_at,approved_at,version';
const displayNum=n=>n===null||n===undefined?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:6});
const listValue=(n)=>String(n??'');
async function allRows(factory){
 const rows=[];for(let off=0;;off+=500){const r=await factory().order('id').range(off,off+499);if(r.error)throw r.error;rows.push(...(r.data||[]));if((r.data||[]).length<500)return rows;}
}
function collectMaterials(recipes,history){
 const byDept=new Map();
 for(const r of recipes){const d=departmentReportName(r.department);if(!byDept.has(d))byDept.set(d,[]);for(const m of r.manufacturing_recipe_materials||[])byDept.get(d).push({item_name:m.material_name,unit:m.standard_unit});}
 for(const h of history){const d=departmentReportName(h.department);if(!byDept.has(d))byDept.set(d,[]);byDept.get(d).push({item_name:h.material_name,unit:h.unit})}
 byDept.set('الفلافل',[...(byDept.get('الفلافل')||[]),...falafelIncomingMaterials]);
 byDept.set('الخبز',[{item_name:'خبز عيش',unit:'كيس'},{item_name:'الخبز العربي',unit:'حبة'}]);
 byDept.set('الكاونتر',[...(byDept.get('الكاونتر')||[]),...['صحون سفري','علب سحاوق','علب ملوخيه','زبادي صغير'].map(item_name=>({item_name,unit:item_name.includes('علب')?'علبة':'حبة'}))]);
 return WAREHOUSE_DEPARTMENTS.flatMap(department=>correctedIncomingMaterials(department,byDept.get(department)||[]).map(m=>({department:departmentStorageName(department),material_name:modelMaterialName(department,m.item_name,m.inventory_item_code),internal_name:m.item_name,inventory_item_code:m.inventory_item_code||modelMaterialIdentity(department,m.item_name)?.code,unit:m.unit,printed_name:m.printed_name||m.item_name}))).filter(m=>m.material_name&&m.unit);
}
function WarehouseItemSearch({line,index,items,chosen,suggestions,department,learned,disabled,onSelect}){
 const [open,Open]=useState(false),[query,Query]=useState(''),[active,Active]=useState(-1);
 const inputRef=useRef(null),listId='warehouse-items-'+line.id;
 const result=useMemo(()=>{
  const k=warehouseKey(query);
  if(!k)return suggestions.filter(i=>i.is_active!==false||i.id===chosen?.id);
  const words=k.split(' ');
  const candidates=items.filter(i=>i.is_active!==false).map(item=>{
   const keys=[item.name,item.item_code,item.barcode,...(item.warehouse_aliases||[]),...learned.filter(a=>a.item_id===item.id&&a.department===department).map(a=>a.alias)].filter(Boolean).map(warehouseKey);
   const rank=Math.max(0,...keys.map(v=>v===k?4:v.startsWith(k)?3:v.includes(k)?2:words.every(w=>v.includes(w))?1:0));
   return {item,rank,linked:(item.warehouse_links||[]).some(l=>l.department===department)};
  }).filter(m=>m.rank>0).sort((a,b)=>b.rank-a.rank||Number(b.linked)-Number(a.linked)||a.item.name.localeCompare(b.item.name,'ar'));
  return candidates.length?candidates.map(m=>m.item):k.length>=3?matchesFor(query,items,department,line.unit,learned).map(m=>m.item):[];
 },[query,items,chosen,suggestions,department,learned,line.unit]);
 const visible=result.slice(0,25);
 function close(){Open(false);Query('');Active(-1)}
 function pick(item){onSelect(item?.id||'');close();inputRef.current?.blur()}
 function keyDown(e){
  if(e.key==='Escape'){e.preventDefault();close();inputRef.current?.blur();return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!open)Open(true);Active(n=>visible.length?Math.max(0,Math.min(visible.length-1,n+(e.key==='ArrowDown'?1:-1))):-1);return}
  if(e.key==='Enter'&&open){e.preventDefault();if(visible[active])pick(visible[active]);else if(visible.length===1)pick(visible[0]);}
 }
 return <div onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close()}}>
  <input ref={inputRef} role="combobox" aria-label={'الصنف المطابق '+(index+1)} aria-autocomplete="list" aria-expanded={open&&!disabled} aria-controls={open&&!disabled?listId:undefined} aria-activedescendant={open&&visible[active]?listId+'-'+visible[active].id:undefined} autoComplete="off" placeholder="ابحث باسم الصنف أو الكود" disabled={disabled} value={open&&!disabled?query:chosen?.name||line.catalog_name||''} onFocus={()=>{if(!disabled){Query('');Open(true);Active(-1)}}} onChange={e=>{Query(e.target.value);Open(true);Active(-1)}} onKeyDown={keyDown}/>
  {open&&!disabled&&<div id={listId} role="listbox" aria-label="نتائج البحث عن الأصناف" style={{maxHeight:230,overflowY:'auto',marginTop:5,border:'1px solid #d9e2db',borderRadius:8,background:'#fff',textAlign:'right'}}>
   {visible.map((item,n)=><button id={listId+'-'+item.id} role="option" aria-selected={item.id===line.item_id} key={item.id} type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>pick(item)} style={{display:'block',width:'100%',background:n===active?'#e3f0e7':item.id===line.item_id?'#f0f7f2':'white',color:'#284131',border:0,borderBottom:'1px solid #e7ebe8',borderRadius:0,padding:'9px 8px',cursor:'pointer',textAlign:'right',whiteSpace:'normal'}}>{item.name}{item.item_code&&<small>{item.item_code}{item.barcode?' — '+item.barcode:''}</small>}{!item.item_code&&item.barcode&&<small>{item.barcode}</small>}</button>)}
   {!visible.length&&<small style={{padding:8}}>لا توجد أصناف مطابقة</small>}
   {result.length>visible.length&&<small style={{padding:8}}>اكتب مزيداً من الاسم أو الكود لتضييق النتائج ({result.length})</small>}
  </div>}
  {chosen&&<small>{chosen.item_code||''} {chosen.barcode||''}</small>}
  {chosen&&!disabled&&open&&<button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>pick(null)} style={{fontSize:12,background:'transparent',border:0,color:'#806629',cursor:'pointer',padding:'5px 0'}}>إلغاء المطابقة</button>}
 </div>;
}
function ItemEditor({draft,setDraft,materials,items,onSave,onCancel,busy}){
 const d=draft;const set=(k,v)=>setDraft({...d,[k]:v});
 const links=d.warehouse_links||[];
 function updateLink(i,k,v){
  const a=links.map((l,j)=>j===i?{...l,[k]:v}:l);
  if(k==='department'){a[i].material_name='';a[i].unit='';a[i].factor='';}
  if(k==='material_name'){const m=materials.find(x=>x.department===a[i].department&&x.material_name===v);if(m){a[i].unit=m.unit;a[i].factor=convertUnit(issueUnit(d),m.unit,d)??''}}
  if(k==='unit'){a[i].factor=convertUnit(issueUnit(d),v,d)??a[i].factor}
  set('warehouse_links',a);
 }
 return <form id="warehouse-item-editor" className="stocktake-form warehouse-editor" onSubmit={onSave}>
  <div className="stocktake-form-head"><h3>{d.id?'تعديل الصنف':'إضافة / ربط صنف'}</h3></div>
  <div className="stocktake-filters warehouse-fields">
   {[['name','اسم الصنف'],['item_code','كود الصنف'],['barcode','الباركود'],['category','مجموعة الصنف'],['warehouse_issue_unit','وحدة الصرف'],['warehouse_brand','الماركة'],['warehouse_pack','العبوة'],['warehouse_price','سعر الوحدة'],['small_unit','الوحدة الصغرى'],['large_unit','الوحدة الكبرى'],['conversion_factor','عدد الوحدات الصغرى في الكبرى']].map(([k,label])=>{const Field=k==='warehouse_price'?MoneyInput:'input';return <label key={k}>{label}<Field required={k==='name'||k==='warehouse_issue_unit'} value={d[k]??''} onChange={e=>set(k,e.target.value)} inputMode={['warehouse_price','conversion_factor'].includes(k)?'decimal':undefined}/></label>})}
   <label>أسماء بديلة (كل اسم في سطر)<textarea rows={3} value={(d.warehouse_aliases||[]).join('\n')} onChange={e=>set('warehouse_aliases',e.target.value.split('\n'))}/></label>
  </div>
  <h4>ربط الصنف باستهلاك أقسام التصنيع</h4>
  <p className="auto-note">معامل الربط = كمية وحدة الاستهلاك لكل وحدة صرف واحدة. مثال: كرتون يحتوي 24 حبة، معامل الربط 24 إذا كان الاستهلاك بالحبة.</p>
  {links.map((l,i)=><div className="warehouse-link" key={i}>
   <label>القسم<select value={l.department} onChange={e=>updateLink(i,'department',e.target.value)} required><option value="">اختر القسم</option>{WAREHOUSE_DEPARTMENTS.map(x=><option value={departmentStorageName(x)} key={x}>{x}</option>)}</select></label>
   <label>اسم المادة في التصنيع<input list={'warehouse-materials-'+i} value={l.material_name||''} onChange={e=>updateLink(i,'material_name',e.target.value)} required/><datalist id={'warehouse-materials-'+i}>{materials.filter(x=>x.department===l.department).map((x,j)=><option key={j} value={x.material_name}>{x.unit}</option>)}</datalist></label>
   <label>وحدة الاستهلاك<input required value={l.unit||''} onChange={e=>updateLink(i,'unit',e.target.value)}/></label>
   <label>معامل الربط<input required inputMode="decimal" value={l.factor??''} onChange={e=>updateLink(i,'factor',e.target.value)}/></label>
   <button type="button" className="soft" title="حذف الربط" onClick={()=>set('warehouse_links',links.filter((_,j)=>i!==j))}><Trash2 size={16}/></button>
  </div>)}
  <button type="button" className="soft" onClick={()=>set('warehouse_links',[...links,{department:'',material_name:'',unit:'',factor:''}])}><Plus/> ربط قسم</button>
  <label className="inline-check"><input type="checkbox" checked={d.is_active!==false} onChange={e=>set('is_active',e.target.checked)}/> الصنف نشط</label>
  <div className="stocktake-actions"><button className="soft" type="button" onClick={onCancel}>إلغاء</button><button className="primary" disabled={busy}><Save/> حفظ الصنف</button></div>
 </form>;
}
export default function WarehouseManagement({profile,isVisible,reportOnly=false}){
 const formRevision=useManufacturingReviewRevision();
 const [tab,Tab]=useState(reportOnly?'reports':'home'),[items,Items]=useState([]),[materials,Materials]=useState([]),[learned,Learned]=useState([]),[branch,Branch]=useState(''),[period,Period]=useState(()=>makeManufacturingPeriod()),[orders,Orders]=useState([]),[search,SearchText]=useState(''),[deptFilter,DeptFilter]=useState(''),[userFilter,UserFilter]=useState(''),[groupFilter,GroupFilter]=useState(''),[statusFilter,StatusFilter]=useState('all'),[busy,Busy]=useState(false),[notice,Notice]=useState(''),[error,ErrorText]=useState(''),[itemDraft,ItemDraft]=useState(null),[order,Order]=useState(null),[selected,Selected]=useState(new Set()),[onlySelected,OnlySelected]=useState(false),[headers,Headers]=useState(true),[showImport,ShowImport]=useState(false),[ocrBusy,OcrBusy]=useState(false),[progress,Progress]=useState(null),[rotation,Rotation]=useState(0),[showImage,ShowImage]=useState(true),[camera,CameraOpen]=useState(false),[canCreate,CanCreate]=useState(manager(profile.role));
 const video=useRef(null),stream=useRef(null),upload=useRef(null),capture=useRef(null),liveOrder=useRef(null),pendingLink=useRef(null);liveOrder.current=order;
 const allowed=manager(profile.role);
 const editOrder=tab!=='reports'&&order&&(allowed||order.created_by===profile.id)&&canCreate;
 async function loadCatalog(){
  try{
   const [i,r,h,a,b,perm]=await Promise.all([
    allRows(()=>supabase.from('inventory_items').select('id,name,item_code,barcode,unit,category,category_id,small_unit,large_unit,conversion_factor,is_active,warehouse_brand,warehouse_pack,warehouse_price,warehouse_issue_unit,warehouse_aliases,warehouse_links').eq('branch_id',profile.branch_id)),
    allRows(()=>supabase.from('manufacturing_recipes').select('id,department,manufacturing_recipe_materials(material_name,standard_unit)').eq('branch_id',profile.branch_id).eq('is_active',true)),
    supabase.from('consumption_material_issues').select('department,material_name,unit').eq('branch_id',profile.branch_id).order('issue_date',{ascending:false}).limit(1000),
    supabase.from('warehouse_learned_aliases').select('department,item_id,alias').eq('branch_id',profile.branch_id).limit(5000),
    supabase.from('branches').select('id,name').eq('id',profile.branch_id).maybeSingle(),
    supabase.rpc('has_item_permission',{p_section_key:'stocktake_reports',p_item_key:'create_report',p_action_key:'create',p_owner_user_id:profile.id})
   ]);
   if(h.error||a.error)throw h.error||a.error;Items(i);Materials(collectMaterials(r,h.data||[]));Learned(a.data||[]);Branch(b.data?.name||'الفرع الحالي');CanCreate(allowed||perm.data===true);
  }catch(e){ErrorText(e.message||'تعذر تحميل دليل الأصناف')}
 }
 async function loadOrders(){
  if(!manufacturingPeriodBounds(period).valid)return;
  try{const r=await fetchManufacturingPeriodRows(()=>supabase.from('warehouse_issue_orders').select(orderFields).eq('branch_id',profile.branch_id).neq('status','deleted'),'document_date',period);if(r.error)throw r.error;Orders(r.data||[])}catch(e){ErrorText(e.message||'تعذر تحميل أوامر الصرف')}
 }
 useEffect(()=>{if(isVisible){loadCatalog();loadOrders()}},[isVisible,profile.branch_id,formRevision]);
 useEffect(()=>{if(isVisible)loadOrders()},[period]);
 useEffect(()=>{if(!isVisible)return;const back=()=>{if(camera){stopCamera();return}if(itemDraft){cancelItem();return}if(order){Order(null);return}if(tab!=='home'&&!reportOnly){Tab('home');return}window.dispatchEvent(new Event('romansiah:back-root'))};window.addEventListener('romansiah:back-inner',back);return()=>window.removeEventListener('romansiah:back-inner',back)},[isVisible,tab,itemDraft,order,camera]);
 useEffect(()=>()=>{stream.current?.getTracks().forEach(t=>t.stop())},[]);
 const normDept=d=>departmentStorageName(departmentReportName(d));
 const groups=[...new Set(items.map(i=>i.category).filter(Boolean))].sort();
 const visibleItems=items.filter(i=>(!search||[i.name,i.item_code,i.barcode,...(i.warehouse_aliases||[])].some(v=>warehouseKey(v).includes(warehouseKey(search))))&&(!groupFilter||i.category===groupFilter)&&(!deptFilter||i.warehouse_links?.some(l=>l.department===deptFilter)));
 const visibleOrders=orders.filter(o=>(allowed||o.created_by===profile.id)&&(!userFilter||o.created_by===userFilter)&&(!deptFilter||normDept(o.department)===deptFilter)&&(statusFilter==='all'||o.status===statusFilter)&&(!search||[o.document_number,o.reference_number,o.creator_name,o.department,...o.lines.map(l=>l.catalog_name||l.read_name)].some(v=>warehouseKey(v).includes(warehouseKey(search)))));
 const matchMaterial=(m,i)=>i.is_active!==false&&i.warehouse_links?.some(l=>l.department===m.department&&(m.inventory_item_code?String(i.item_code)===String(m.inventory_item_code):warehouseKey(modelMaterialKey(m.department,l.material_name))===warehouseKey(modelMaterialKey(m.department,m.material_name))));
 const missing=materials.filter(m=>!items.some(i=>matchMaterial(m,i)));
 function go(t){Tab(t);SearchText('');DeptFilter('');GroupFilter('');ErrorText('');Notice('');ItemDraft(null);Order(null)}
 function beginItem(i=null,link=null){
  pendingLink.current=null;
  const d=i?{...emptyItem(),...i,warehouse_issue_unit:issueUnit(i),warehouse_links:[...(i.warehouse_links||[])]}:emptyItem();
  if(link){if(!i){d.name=link.material_name;d.unit=link.unit;d.warehouse_issue_unit=link.unit;d.small_unit=link.unit}
   const old=d.warehouse_links.find(x=>x.department===link.department);if(old){ErrorText('هذا الصنف مرتبط بالفعل بالقسم؛ عدّل الربط من الدليل');return}
   d.warehouse_links.push({...link,factor:convertUnit(issueUnit(d),link.unit,d)??''});}
  ItemDraft(d);ErrorText('');
 }
 function candidateLink(line,item,department){
  const names=new Set([item.name,line.read_name,...(item.warehouse_aliases||[])].map(warehouseKey).filter(Boolean));
  const candidates=materials.filter(m=>m.department===department&&names.has(warehouseKey(m.material_name)));
  const unique=[...new Map(candidates.map(m=>[warehouseKey(m.material_name)+'|'+warehouseKey(m.unit),m])).values()];
  if(unique.length!==1)return null;
  const m=unique[0],factor=convertUnit(issueUnit(item),m.unit,item);
  if(!(factor>0)||items.some(i=>i.id!==item.id&&i.is_active!==false&&i.warehouse_links?.some(l=>l.department===department&&warehouseKey(l.material_name)===warehouseKey(m.material_name))))return null;
  return {...m,factor};
 }
 function cancelItem(){pendingLink.current=null;ItemDraft(null)}
 function reviewLineLink(line,item,department,proposal=null){
  if(!allowed){ErrorText('يحتاج ربط الصنف بالقسم إلى صلاحية إدارة دليل الأصناف.');return}
  const links=[...(item.warehouse_links||[])];
  if(!links.some(l=>l.department===department))links.push(proposal||{department,material_name:'',unit:'',factor:''});
  pendingLink.current={orderId:liveOrder.current?.id,lineId:line.id,itemId:item.id,department};
  ItemDraft({...emptyItem(),...item,warehouse_issue_unit:issueUnit(item),warehouse_links:links});
  ErrorText('أكمل الربط لهذا القسم ووحدة الاستهلاك مرة واحدة؛ بعد حفظ الصنف تعود إلى أمر الصرف وتُؤكّد المطابقة.');
  requestAnimationFrame(()=>document.getElementById('warehouse-item-editor')?.scrollIntoView({block:'start',behavior:'smooth'}));
 }
 async function confirmLine(line,checked){
  if(!checked){patchLine(line.id,{confirmed:false});return}
  const o=liveOrder.current,item=items.find(i=>i.id===line.item_id);
  if(!o||!item||!editOrder||busy)return;
  if(!o.department){ErrorText('حدد القسم قبل تأكيد المطابقة.');return}
  const current=checkIssueLine(line,items,o.department,o.status==='approved');
  if(current.factor>0){patchLine(line.id,{confirmed:true});ErrorText('');return}
  patchLine(line.id,{confirmed:false});
  if(!allowed){ErrorText('يحتاج ربط الصنف بالقسم إلى صلاحية إدارة دليل الأصناف.');return}
  const proposal=candidateLink(line,item,o.department),oldLinks=item.warehouse_links||[];
  if(oldLinks.some(l=>l.department===o.department)||!proposal||!(convertUnit(line.unit,issueUnit(item),item)>0)){
   reviewLineLink(line,item,o.department,proposal);return;
  }
  const next=[...oldLinks,proposal];Busy(true);ErrorText('');
  try{
   const res=await supabase.from('inventory_items').update({warehouse_links:next}).eq('branch_id',profile.branch_id).eq('id',item.id).eq('warehouse_links',JSON.stringify(oldLinks)).select('id,warehouse_links').single();
   if(res.error)throw res.error;
   Items(prev=>prev.map(i=>i.id===item.id?{...i,warehouse_links:res.data?.warehouse_links||next}:i));
   Order(prev=>prev?.id===o.id&&prev.department===o.department?{...prev,lines:prev.lines.map(l=>l.id===line.id&&l.item_id===item.id&&l.unit===line.unit?{...l,confirmed:true}:l)}:prev);
   Notice('تم تأكيد الصنف وربطه بالقسم في الدليل مرة واحدة.');
  }catch(e){ErrorText('تعذر حفظ الربط؛ حدّث الدليل وأعد المحاولة. '+(e.message||''));await loadCatalog()}finally{Busy(false)}
 }
 async function linkExactItems(){
  if(!allowed)return;
  const updates=new Map();
  for(const m of missing){
   const exact=items.filter(i=>i.is_active!==false&&(m.inventory_item_code?String(i.item_code)===String(m.inventory_item_code):warehouseKey(i.name)===warehouseKey(m.material_name))&&convertUnit(issueUnit(i),m.unit,i)!==null);
   if(exact.length!==1)continue;
   const i=exact[0],links=updates.get(i.id)||[...(i.warehouse_links||[])];
   if(links.some(l=>l.department===m.department))continue;
   links.push({...m,factor:convertUnit(issueUnit(i),m.unit,i)});updates.set(i.id,links);
  }
  if(!updates.size){Notice('لا توجد مطابقات حرفية فريدة بوحدات متوافقة؛ راجع المواد يدوياً.');return}
  if(!window.confirm('ربط '+updates.size+' صنف موجود مطابق بالاسم والوحدة دون إنشاء أصناف جديدة؟'))return;
  Busy(true);ErrorText('');let done=0;
  try{for(const [id,links] of updates){const r=await supabase.from('inventory_items').update({warehouse_links:links}).eq('branch_id',profile.branch_id).eq('id',id).select('id').single();if(r.error)throw r.error;done++}Notice('تم ربط '+done+' صنف موجود. راجع بقية المواد.')}catch(e){ErrorText('تم ربط '+done+' قبل التوقف: '+e.message)}finally{Busy(false);await loadCatalog()}
 }
 async function saveItem(e){
  e.preventDefault();if(!allowed||!itemDraft)return;
  const d=itemDraft;const code=d.item_code?.trim()||null;
  if(items.some(i=>i.id!==d.id&&(warehouseKey(i.name)===warehouseKey(d.name)||code&&i.item_code===code))){ErrorText('اسم أو كود موجود بالفعل؛ استخدم الصنف المسجل');return}
  const ls=d.warehouse_links||[];
  if(new Set(ls.map(l=>l.department)).size!==ls.length||ls.some(l=>!l.department||!l.material_name?.trim()||!l.unit?.trim()||!(warehouseNumber(l.factor)>0))){ErrorText('أكمل ربط الأقسام ومعامل التحويل دون تكرار القسم');return}
  if(ls.some(l=>items.some(i=>i.id!==d.id&&i.is_active!==false&&i.warehouse_links?.some(x=>x.department===l.department&&warehouseKey(x.material_name)===warehouseKey(l.material_name))))){ErrorText('هذه المادة مرتبطة بصنف آخر في القسم؛ راجع الدليل');return}
  if(String(d.warehouse_price??'').trim()&&warehouseNumber(d.warehouse_price)===null||String(d.conversion_factor??'').trim()&&!(warehouseNumber(d.conversion_factor)>0)){ErrorText('راجع السعر أو معامل تحويل الوحدة');return;}
  const payload={branch_id:profile.branch_id,name:d.name.trim(),item_code:code,barcode:d.barcode?.trim()||null,category:d.category?.trim()||null,unit:d.unit||d.warehouse_issue_unit.trim(),small_unit:d.small_unit?.trim()||null,large_unit:d.large_unit?.trim()||null,conversion_factor:warehouseNumber(d.conversion_factor),warehouse_issue_unit:d.warehouse_issue_unit.trim(),warehouse_brand:d.warehouse_brand?.trim()||null,warehouse_pack:d.warehouse_pack?.trim()||null,warehouse_price:warehouseNumber(d.warehouse_price),warehouse_aliases:[...new Set((d.warehouse_aliases||[]).map(x=>x.trim()).filter(Boolean))],warehouse_links:ls.map(l=>({...l,material_name:l.material_name.trim(),unit:l.unit.trim(),factor:warehouseNumber(l.factor)})),is_active:d.is_active!==false};
  Busy(true);ErrorText('');try{const res=d.id?await supabase.from('inventory_items').update(payload).eq('branch_id',profile.branch_id).eq('id',d.id).select('id').single():await supabase.from('inventory_items').insert(payload).select('id').single();if(res.error)throw res.error;const pending=pendingLink.current;pendingLink.current=null;ItemDraft(null);Notice('تم حفظ الصنف والارتباطات');await loadCatalog();window.dispatchEvent(new Event('romansiah:catalog-changed'));if(pending&&pending.itemId===d.id){const o=liveOrder.current,line=o?.lines.find(l=>l.id===pending.lineId&&l.item_id===d.id);if(o?.id===pending.orderId&&o.department===pending.department&&line){const linkedItem={...d,...payload,id:d.id};const check=checkIssueLine(line,[linkedItem],o.department,false);if(check.factor>0){patchLine(line.id,{confirmed:true});Notice('تم حفظ الربط وتأكيد المطابقة؛ يمكنك حفظ أمر الصرف.')}else{patchLine(line.id,{confirmed:false});ErrorText('تم حفظ الربط، لكن وحدة السطر لا تتوافق مع وحدة الصرف. راجع الوحدة قبل الاعتماد.')}}}}catch(e){ErrorText(e.message)}finally{Busy(false)}
 }
 async function disableItem(i){if(!allowed||!window.confirm('إيقاف الصنف؟ لن يحذف أي سجل سابق.'))return;Busy(true);const r=await supabase.from('inventory_items').update({is_active:false}).eq('id',i.id).eq('branch_id',profile.branch_id).select('id').single();Busy(false);if(r.error)ErrorText(r.error.message);else{Notice('تم إيقاف الصنف مع حفظ حركاته');loadCatalog()}}
 async function deleteItem(i){if(!allowed||!window.confirm('حذف الصنف غير المستخدم؟ إذا كان مرتبطاً بأمر صرف سيُرفض الحذف.'))return;Busy(true);const r=await supabase.from('inventory_items').delete().eq('id',i.id).eq('branch_id',profile.branch_id).select('id').single();Busy(false);if(r.error)ErrorText(r.error.message);else{Notice('تم حذف الصنف');loadCatalog()}}
 function linkedManualLines(department){
  const linked=items.filter(i=>i.is_active!==false&&i.warehouse_links?.some(l=>l.department===department));
  const seen=new Set();
  const rows=materials.filter(m=>m.department===department).map(m=>{
   const item=linked.find(i=>matchMaterial(m,i));
   if(!item)return {...newLine(),read_name:m.material_name,unit:m.unit};
   seen.add(item.id);const line=chooseWarehouseItem({...newLine(),read_name:m.material_name,unit:issueUnit(item)},item);
   return {...line,confirmed:checkIssueLine(line,items,department).factor>0};
  });
  return [...rows,...linked.filter(i=>!seen.has(i.id)&&!materials.some(m=>m.department===department&&m.inventory_item_code&&linked.some(j=>matchMaterial(m,j))&&i.warehouse_links?.some(l=>l.department===department&&modelMaterialKey(department,l.material_name)===modelMaterialKey(department,m.material_name,m.inventory_item_code)))).map(i=>{
   const link=i.warehouse_links.find(l=>l.department===department);
   const line=chooseWarehouseItem({...newLine(),read_name:link.material_name||i.name,unit:issueUnit(i)},i);
   return {...line,confirmed:checkIssueLine(line,items,department).factor>0};
  })];
 }
 function startOrder(source='manual'){
  if(!canCreate)return;
  const o={id:uid(),version:0,branch_id:profile.branch_id,department:deptFilter||'',document_date:period.mode==='day'?period.day:manufacturingToday(),document_number:'',reference_number:'',cost_center:'',notes:'',source,status:'draft',lines:source==='manual'&&deptFilter?linkedManualLines(deptFilter):[newLine()],image_data:null,created_by:profile.id,creator_name:profile.full_name,created_at:null};
  Order(o);liveOrder.current=o;Selected(new Set());Rotation(0);ShowImage(true);Notice('');ErrorText('');
  if(source==='camera')setTimeout(openCamera,50);else if(source==='upload')setTimeout(()=>upload.current?.click(),50);
 }
 async function openOrder(id){Busy(true);ErrorText('');try{const r=await supabase.from('warehouse_issue_orders').select('*').eq('branch_id',profile.branch_id).eq('id',id).single();if(r.error)throw r.error;Order({...r.data,lines:r.data.lines.map(l=>({...l,quantity:listValue(l.quantity),remaining:listValue(l.remaining),unit_price:listValue(l.unit_price),discount:listValue(l.discount)}))});Selected(new Set());Rotation(0);ShowImage(true)}catch(e){ErrorText(e.message)}finally{Busy(false)}}
 const changeOrder=(k,v)=>Order(o=>o?{...o,[k]:v}:o);
 const patchLine=(id,p)=>Order(o=>o?{...o,lines:o.lines.map(l=>l.id===id?{...l,...p}:l)}:o);
 function selectItem(id,itemId){const i=items.find(x=>x.id===itemId),line=liveOrder.current?.lines.find(x=>x.id===id);if(!line)return;patchLine(id,i?{...chooseWarehouseItem({...line,consumption_factor:null,unit_price:line.item_id&&line.item_id!==i.id?'':line.unit_price,discount:line.item_id&&line.item_id!==i.id?'':line.discount},i),confirmed:false}:{item_id:'',catalog_name:'',item_code:'',barcode:'',brand:'',pack:'',unit_price:'',discount:'',confirmed:false,consumption_factor:null})}
 async function readImage(data=null,source=null,angle=null){
  const o=liveOrder.current;if(!o)return;const input=data||o.image_data;if(!input)return;
  if(o.lines.some(l=>l.read_name||l.item_id)&&!window.confirm('ستستبدل القراءة صفوف المراجعة الحالية. هل تريد المتابعة؟'))return;
  OcrBusy(true);Progress(null);ErrorText('');
  try{const parsed=await readWarehouseImage(input,Progress,angle);if(liveOrder.current?.id!==o.id)return;
   const department=o.department|| (parsed.department?normDept(parsed.department):'');
   const lines=parsed.lines.map(raw=>{const l={...newLine(),...raw};const matches=matchesFor(l.read_name,items,department,l.unit,learned);return matches[0]?.score>=.58?chooseWarehouseItem(l,matches[0].item):l});
   const branchWarning=parsed.branch&&warehouseKey(parsed.branch)!==warehouseKey(branch)?' الفرع المقروء: '+parsed.branch+'؛ لا يُصرَف إلا للفرع المصرح به.':'';
   Order(prev=>prev?.id===o.id?{...prev,image_data:input,source:source||prev.source,department,document_number:parsed.document_number||prev.document_number,document_date:parsed.date||prev.document_date,lines:lines.length?lines:[newLine()]}:prev);Rotation(parsed.angle||0);ShowImage(true);
   Notice('تمت قراءة '+lines.length+' سطر. '+(parsed.headerFound?'راجع جميع الحقول وأكد المطابقة.':'لم يتم تحديد الأعمدة بثقة؛ أدخل الكميات يدوياً من الصورة.')+branchWarning+(parsed.date?'':' لم يُقرأ تاريخ مؤكد؛ تحقق من التاريخ.')+' لا تُعتبر الخانات الفارغة صفراً.');
  }catch(e){ErrorText('تعذرت قراءة الصورة: '+e.message+'؛ يمكنك مراجعتها وإدخال البيانات يدوياً.')}finally{OcrBusy(false);Progress(null)}
 }
 async function fileChosen(e,source){const f=e.target.files?.[0];e.target.value='';if(!f)return;if(!/^image\/(jpeg|png|webp|gif|bmp)$/.test(f.type)||f.size>12*1024*1024){ErrorText('اختر صورة JPG أو PNG أو WebP لا تتجاوز 12 ميجابايت');return;}
  const reader=new FileReader();reader.onload=()=>{Order(o=>o?{...o,image_data:reader.result,source}:o);ShowImage(true);readImage(reader.result,source)};reader.readAsDataURL(f)}
 async function openCamera(){
  if(!navigator.mediaDevices?.getUserMedia){capture.current?.click();return;}
  try{stream.current=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});CameraOpen(true);setTimeout(()=>{if(video.current){video.current.srcObject=stream.current;video.current.play().catch(()=>{})}},100)}catch{capture.current?.click()}
 }
 function stopCamera(){stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;CameraOpen(false)}
 function takePhoto(){if(!video.current?.videoWidth)return;const canvas=document.createElement('canvas');canvas.width=video.current.videoWidth;canvas.height=video.current.videoHeight;canvas.getContext('2d').drawImage(video.current,0,0);const data=canvas.toDataURL('image/jpeg',.95);stopCamera();Order(o=>o?{...o,image_data:data,source:'camera'}:o);readImage(data,'camera')}
 async function saveOrder(status){
  if(!order||!editOrder||busy||itemDraft)return;const o=order.source==='manual'?{...order,lines:order.lines.filter(l=>String(l.quantity??'').trim()!==''||String(l.remaining??'').trim()!=='')}:order;ErrorText('');if(!o.department||!o.document_date){ErrorText('حدد التاريخ والقسم');return}
  if(status==='approved'){
   const bad=o.lines.map((l,i)=>({i,errors:checkIssueLine(l,items,o.department,o.status==='approved').errors})).filter(x=>x.errors.length);
   if(!o.lines.length||bad.length){ErrorText(!o.lines.length?'أضف صنفاً واحداً على الأقل':bad.map(x=>'السطر '+(x.i+1)+': '+x.errors.join('، ')).join(' | '));return}
   if(!window.confirm(o.status==='approved'?'اعتماد التعديلات؟ سيتم تحديث الكميات المرتبطة دون تكرار.':'اعتماد أمر الصرف وترحيل المصروف والمتبقي المؤكد إلى التصنيع؟'))return;
  }
  const lines=status==='draft'?o.lines:o.lines.map(l=>({...l,quantity:warehouseNumber(l.quantity),remaining:warehouseNumber(l.remaining),unit_price:warehouseNumber(l.unit_price),discount:warehouseNumber(l.discount)}));
  const payload={branch_id:profile.branch_id,department:o.department,document_date:o.document_date,document_number:o.document_number?.trim()||null,reference_number:o.reference_number?.trim()||null,cost_center:o.cost_center?.trim()||null,notes:o.notes?.trim()||null,source:o.source,status,lines,image_data:o.image_data||null,version:o.version+1};
  Busy(true);try{const res=o.version?await supabase.from('warehouse_issue_orders').update(payload).eq('branch_id',profile.branch_id).eq('id',o.id).eq('version',o.version).select('*').single():await supabase.from('warehouse_issue_orders').insert({...payload,id:o.id,created_by:profile.id}).select('*').single();if(res.error)throw res.error;
   Order({...res.data,lines:res.data.lines.map(l=>({...l,quantity:listValue(l.quantity),remaining:listValue(l.remaining),unit_price:listValue(l.unit_price),discount:listValue(l.discount)}))});Notice(status==='approved'?'تم اعتماد أمر الصرف؛ الكميات ظاهرة في التصنيع':'تم حفظ المسودة دون ترحيل');await loadOrders();await loadCatalog();window.dispatchEvent(new Event('romansiah:warehouse-changed'));
  }catch(e){ErrorText(e.code==='23505'?'المستند مكرر (رقم المستند أو الصورة نفسها)، افتح المستند السابق.':e.message||'تعذر حفظ أمر الصرف')}finally{Busy(false)}
 }
 async function deleteOrder(o){if(!canCreate||!(allowed||o.created_by===profile.id)||!window.confirm(o.status==='approved'?'حذف أمر الصرف المعتمد؟ ستسحب كمياته من التصنيع مع الحفاظ على سجل التدقيق.':'حذف المسودة؟'))return;
  Busy(true);try{const r=await supabase.from('warehouse_issue_orders').update({status:'deleted',version:o.version+1}).eq('branch_id',profile.branch_id).eq('id',o.id).eq('version',o.version).select('id').single();if(r.error)throw r.error;Order(null);Notice('تم حذف المستند وتحديث الربط');await loadOrders();window.dispatchEvent(new Event('romansiah:warehouse-changed'))}catch(e){ErrorText(e.message)}finally{Busy(false)}
 }
 const exportData=()=>exportRows(order,order.lines,branch,profile.full_name,onlySelected?selected:null);
 async function copy(){if(!exportData().length){ErrorText('حدد أصنافاً للنسخ');return}try{await warehouseCopy(exportData(),headers);Notice('تم نسخ البيانات بالترتيب المطلوب')}catch(e){ErrorText(e.message)}}
 function excel(){const rows=exportData();if(!rows.length){ErrorText('حدد أصنافاً للتصدير');return}const blob=new Blob([warehouseExcel(rows,headers)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='warehouse-issue-'+(order.document_number||order.document_date).replace(/[^\p{L}\p{N}-]/gu,'-')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 const filters=<div className="stocktake-filters"><label>بحث<input value={search} onChange={e=>SearchText(e.target.value)} placeholder="الاسم أو الكود أو رقم المستند"/></label><label>القسم<select value={deptFilter} onChange={e=>DeptFilter(e.target.value)}><option value="">كل الأقسام</option>{WAREHOUSE_DEPARTMENTS.map(d=><option key={d} value={normDept(d)}>{d}</option>)}</select></label>{tab==='catalog'?<label>المجموعة<select value={groupFilter} onChange={e=>GroupFilter(e.target.value)}><option value="">كل المجموعات</option>{groups.map(g=><option key={g}>{g}</option>)}</select></label>:<><label>الفرع<select value={profile.branch_id} onChange={()=>{}}><option value={profile.branch_id}>{branch||'الفرع الحالي'}</option></select></label><label>الحالة<select value={statusFilter} onChange={e=>StatusFilter(e.target.value)}><option value="all">الكل</option><option value="approved">معتمد</option><option value="draft">مسودة</option></select></label></>}</div>;
 return <section className="stocktake-list warehouse-manager" dir="rtl">
  <div className="stocktake-form-head"><div><small>إدارة المخزون</small><h2>{tab==='home'?'إدارة المخزون':tab==='catalog'?'دليل الأصناف':tab==='reports'?'تقارير الصرف المخزني':order?'أمر الصرف / النقل المخزني':'أوامر الصرف المخزني'}</h2></div><button className="soft" disabled={busy||ocrBusy} onClick={()=>{loadCatalog();loadOrders()}}><RefreshCw/> تحديث</button></div>
  {error&&<p className="alert" role="alert">{error}</p>}{notice&&<p className="auto-note" role="status">{notice}</p>}
  {tab==='home'&&<div className="modules stocktake-menu"><button className="module" onClick={()=>go('reports')}><span className="module-icon orange"><FileSpreadsheet/></span><span className="module-text"><b>تقارير إدارة المخزون</b><small>بيان أوامر الصرف حسب الفترة والقسم والمستخدم</small></span></button><button className="module" onClick={()=>go('catalog')}><span className="module-icon green"><Boxes/></span><span className="module-text"><b>دليل الأصناف</b><small>الأكواد والوحدات والارتباطات</small></span></button><button className="module" onClick={()=>go('orders')}><span className="module-icon blue"><ClipboardList/></span><span className="module-text"><b>أوامر الصرف المخزني</b><small>إدخال وتصوير واعتماد الصرف</small></span></button></div>}
  {tab==='catalog'&&<>
   <div className="stocktake-actions">{allowed&&<><button className="primary" onClick={()=>beginItem()}><Plus/> إضافة صنف</button><button className="soft" onClick={()=>ShowImport(!showImport)}>ربط مواد التصنيع ({missing.length})</button></>}</div>{filters}
   {showImport&&allowed&&<div className="stocktake-form"><h3>مواد التصنيع غير المرتبطة</h3><p>اربط المادة بصنف موجود أولاً، أو أضف صنفاً فقط إذا لم يكن له مطابق فعلي.</p><button className="soft" disabled={busy} onClick={linkExactItems}>ربط المطابقات الحرفية ذات الوحدات المتوافقة</button><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>القسم</th><th>المادة</th><th>الوحدة</th><th>المطابقة المقترحة</th><th>ربط</th></tr></thead><tbody>{missing.map((m,i)=>{const candidates=matchesFor(m.material_name,items,m.department,m.unit,learned);return <tr key={i}><td>{departmentReportName(m.department)}</td><td>{m.material_name}</td><td>{m.unit}</td><td><select id={'match-material-'+i} defaultValue={candidates[0]?.nameScore>=.65?candidates[0].item.id:''}><option value="">إضافة صنف بعد التحقق</option>{items.filter(x=>x.is_active!==false).map(x=><option key={x.id} value={x.id}>{x.name} {x.item_code||''}</option>)}</select></td><td><button className="soft" onClick={()=>beginItem(items.find(x=>x.id===document.getElementById('match-material-'+i)?.value),m)}>مراجعة وربط</button></td></tr>})}</tbody></table></div></div>}
   {itemDraft&&<ItemEditor draft={itemDraft} setDraft={ItemDraft} items={items} materials={materials} onSave={saveItem} onCancel={cancelItem} busy={busy}/>}
   <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>الكود</th><th>الباركود</th><th>اسم الصنف</th><th>المجموعة</th><th>وحدة الصرف</th><th>الماركة</th><th>العبوة</th><th>السعر</th><th>الأقسام</th><th>الحالة</th>{allowed&&<th>الإجراءات</th>}</tr></thead><tbody>{visibleItems.map(i=><tr key={i.id}><td>{i.item_code}</td><td>{i.barcode}</td><td>{i.name}</td><td>{i.category}</td><td>{issueUnit(i)}</td><td>{i.warehouse_brand}</td><td>{i.warehouse_pack}</td><td>{i.warehouse_price??''}</td><td>{(i.warehouse_links||[]).map(l=>departmentReportName(l.department)).join('، ')||'غير مرتبط'}</td><td>{i.is_active?'نشط':'موقوف'}</td>{allowed&&<td><div className="stocktake-row-actions"><button className="icon-button" title="تعديل الصنف" onClick={()=>beginItem(i)}><Pencil size={16}/></button><button className="icon-button" title="إيقاف الصنف" disabled={!i.is_active} onClick={()=>disableItem(i)}>إيقاف</button><button className="icon-button" title="حذف صنف غير مستخدم" onClick={()=>deleteItem(i)}><Trash2 size={16}/></button></div></td>}</tr>)}</tbody></table></div>
  </>}
  {(tab==='orders'||tab==='reports')&&!order&&<>
   {tab==='orders'&&canCreate&&<div className="stocktake-actions"><button className="primary" onClick={()=>startOrder()}><Plus/> إضافة أمر صرف يدوي</button><button className="soft" onClick={()=>startOrder('camera')}><Camera/> تصوير أمر صرف</button><button className="soft" onClick={()=>startOrder('upload')}><Upload/> رفع صورة</button></div>}
   <ManufacturingPeriodFilter period={period} onChange={Period} disabled={busy}/>{filters}
   {allowed&&<label>اسم المستخدم<select value={userFilter} onChange={e=>UserFilter(e.target.value)}><option value="">كل المستخدمين</option>{[...new Map(orders.map(o=>[o.created_by,o.creator_name])).entries()].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>}<div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>رقم الأمر</th><th>التاريخ</th><th>الفرع</th><th>القسم</th><th>الأصناف</th><th>الإدخال</th><th>الحالة</th><th>المستخدم</th><th>الإجراءات</th></tr></thead><tbody>{visibleOrders.map(o=><tr key={o.id}><td>{o.document_number||'—'}</td><td>{o.document_date}</td><td>{branch}</td><td>{departmentReportName(o.department)}</td><td>{o.lines.length}</td><td>{o.source==='manual'?'يدوي':o.source==='camera'?'تصوير':'صورة مرفوعة'}</td><td>{o.status==='draft'?'مسودة':'معتمد'}</td><td>{o.creator_name}</td><td><div className="stocktake-row-actions"><button className="icon-button" title="عرض التفاصيل" onClick={()=>openOrder(o.id)}><Eye/></button>{tab==='orders'&&canCreate&&(allowed||o.created_by===profile.id)&&<><button className="icon-button" title="تعديل أمر الصرف" onClick={()=>openOrder(o.id)}><Pencil/></button><button className="icon-button" title="حذف أمر الصرف" onClick={()=>deleteOrder(o)}><Trash2/></button></>}</div></td></tr>)}</tbody></table>{!visibleOrders.length&&<p className="auto-note">لا توجد أوامر صرف للفترة المختارة.</p>}</div>
  </>}
  {order&&<>
   {itemDraft&&<ItemEditor draft={itemDraft} setDraft={ItemDraft} items={items} materials={materials} onSave={saveItem} onCancel={cancelItem} busy={busy}/>}
   <div className="stocktake-form warehouse-editor">
    <div className="stocktake-filters warehouse-fields"><label>رقم أمر النقل<input value={order.document_number||''} disabled={!editOrder} onChange={e=>changeOrder('document_number',e.target.value)}/></label><label>التاريخ<input type="date" value={order.document_date} disabled={!editOrder} onChange={e=>changeOrder('document_date',e.target.value)}/></label><label>من مخزن<input value="المخزن الرئيسي" readOnly/></label><label>إلى القسم<select aria-label="إلى القسم" value={order.department} disabled={!editOrder} onChange={e=>{const department=e.target.value;if(order.source==='manual'&&order.lines.some(l=>String(l.quantity??'').trim()||String(l.remaining??'').trim())&&!window.confirm('تغيير القسم سيستبدل الأصناف والكميات الحالية. متابعة؟'))return;Order(o=>({...o,department,lines:o.source==='manual'?linkedManualLines(department):o.lines.map(l=>({...l,confirmed:false,consumption_factor:null}))}));Selected(new Set())}}><option value="">اختر القسم</option>{WAREHOUSE_DEPARTMENTS.map(d=><option key={d} value={normDept(d)}>{d}</option>)}</select></label><label>الفرع<input value={branch} readOnly/></label>{[['reference_number','رقم المرجع'],['cost_center','مركز التكلفة'],['notes','الملاحظات']].map(([k,n])=><label key={k}>{n}<input value={order[k]||''} disabled={!editOrder} onChange={e=>changeOrder(k,e.target.value)}/></label>)}<label>الإجمالي المتاح<input value={displayNum(order.lines.some(l=>lineTotal(l)!==null)?order.lines.reduce((n,l)=>n+(lineTotal(l)||0),0):null)} readOnly/></label></div>
    <div className="stocktake-actions warehouse-actions">{editOrder&&<><button className="soft" disabled={ocrBusy} onClick={openCamera}><Camera/> تصوير</button><button className="soft" disabled={ocrBusy} onClick={()=>upload.current?.click()}><Upload/> رفع صورة</button><input ref={upload} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/bmp" hidden onChange={e=>fileChosen(e,'upload')}/><input ref={capture} type="file" accept="image/*" capture="environment" hidden onChange={e=>fileChosen(e,'camera')}/></>}{order.image_data&&<><button className="soft" onClick={()=>ShowImage(!showImage)}><Eye/> {showImage?'إخفاء الصورة':'عرض الصورة الأصلية'}</button><button className="soft" onClick={()=>Rotation(r=>(r+90)%360)}><RotateCw/> تدوير</button>{editOrder&&<button className="soft" disabled={ocrBusy} onClick={()=>readImage()}><RefreshCw/> إعادة القراءة تلقائياً</button>}{editOrder&&<button className="soft" disabled={ocrBusy} onClick={()=>readImage(null,null,rotation)}><RefreshCw/> قراءة بالاتجاه الحالي</button>}</>}</div>
    {ocrBusy&&<div role="status" className="auto-note">جارٍ قراءة الصورة محلياً {progress!=null?progress+'%':'…'}؛ انتظر حتى انتهاء القراءة.</div>}
    {camera&&<div className="warehouse-camera"><video ref={video} autoPlay muted playsInline/><div className="stocktake-actions"><button className="primary" onClick={takePhoto}><Camera/> التقاط الصورة</button><button className="soft" onClick={stopCamera}>إلغاء</button></div></div>}
    {order.image_data&&showImage&&<div className="warehouse-preview"><img src={order.image_data} alt="الصورة الأصلية لأمر الصرف" style={{transform:'rotate('+rotation+'deg)'}}/></div>}
   </div>
   <div className="stocktake-form"><div className="stocktake-form-head"><h3>مراجعة بيانات الصرف</h3>{editOrder&&<button className="primary" onClick={()=>Order(o=>({...o,lines:[...o.lines,newLine()]}))} disabled={ocrBusy}><Plus/> إضافة صنف</button>}</div><p className="auto-note">راجع الاسم والكمية والوحدة ثم اضغط تأكيد. الربط الفريد ذو الوحدات المتوافقة يُحفظ مرة واحدة في الدليل، وإلا يفتح نموذج الربط للمراجعة. المتبقي الفارغ ليس صفراً.</p>
    <div className="stocktake-table-wrap"><table className="stocktake-table warehouse-review"><thead><tr><th>تحديد</th><th>الاسم المقروء / بحث</th><th>الصنف المطابق</th><th>الوحدة</th><th>المصروف</th><th>المتبقي</th><th>حالة المطابقة</th><th>سعر الوحدة</th><th>الخصم</th><th>الإجمالي</th><th>الانتهاء</th><th>ملاحظات</th><th>إجراء</th></tr></thead><tbody>{order.lines.map((l,index)=>{
     const matches=matchesFor(l.read_name,items,order.department,l.unit,learned),chosen=items.find(x=>x.id===l.item_id),validation=checkIssueLine(l,items,order.department,order.status==='approved'),suggestions=[...new Map([...matches.map(m=>m.item),...(chosen?[chosen]:[]),...items.filter(x=>x.is_active!==false&&x.warehouse_links?.some(a=>a.department===order.department)),...items.filter(x=>x.is_active!==false)].map(i=>[i.id,i])).values()];
     const input=(k,mode)=> {const Field=['unit_price','discount'].includes(k)?MoneyInput:'input';return <Field aria-label={k+' '+(index+1)} value={l[k]??''} inputMode={mode} disabled={!editOrder||ocrBusy} onChange={e=>patchLine(l.id,{[k]:e.target.value,...(k==='unit'?{confirmed:false,consumption_factor:null,unit_price:'',discount:''}:k==='read_name'?{confirmed:false}:{})})}/>;}
     return <tr key={l.id} className={l.confirmed?'':'warehouse-unconfirmed'}><td><input type="checkbox" checked={selected.has(l.id)} onChange={e=>Selected(old=>{const next=new Set(old);if(e.target.checked)next.add(l.id);else next.delete(l.id);return next})}/></td><td>{input('read_name')}<small>{l.ocr_warning}</small>{matches[0]&&<small>اقتراح: {matches[0].item.name} ({Math.round(matches[0].score*100)}%) {matches[0].score<.82?'— ثقة منخفضة':''}</small>}</td><td><WarehouseItemSearch line={l} index={index} items={items} chosen={chosen} suggestions={suggestions} department={order.department} learned={learned} disabled={!editOrder||ocrBusy} onSelect={id=>selectItem(l.id,id)}/></td><td>{input('unit')}</td><td>{input('quantity','decimal')}</td><td>{input('remaining','decimal')}</td><td><label className="inline-check"><input type="checkbox" disabled={!editOrder||!chosen||ocrBusy||busy||!!itemDraft} checked={!!l.confirmed&&validation.factor>0} onChange={e=>confirmLine(l,e.target.checked)}/> {validation.factor>0?'تأكيد':'تأكيد وربط'}</label><small>{validation.errors.filter(e=>e!=='أكد المطابقة').join('، ')||'جاهز'}</small>{chosen&&allowed&&editOrder&&!(validation.factor>0)&&<button type="button" className="soft" disabled={busy||ocrBusy||!!itemDraft} onClick={()=>reviewLineLink(l,chosen,order.department,candidateLink(l,chosen,order.department))}>مراجعة الربط</button>}</td><td>{input('unit_price','decimal')}</td><td>{input('discount','decimal')}</td><td>{displayNum(lineTotal(l))}</td><td><input type="date" value={l.expiry||''} disabled={!editOrder} onChange={e=>patchLine(l.id,{expiry:e.target.value})}/></td><td>{input('notes')}</td><td>{allowed&&editOrder&&(!chosen||!chosen.warehouse_links?.some(x=>x.department===order.department))&&<button type="button" className="soft" disabled={!order.department} onClick={()=>beginItem(chosen,{department:order.department,material_name:chosen?.name||l.read_name,unit:l.unit||issueUnit(chosen)})}>{chosen?'ربط الصنف':'إضافة صنف بعد التحقق'}</button>}{editOrder&&<button className="icon-button" title="حذف الصنف من الأمر" onClick={()=>Order(o=>({...o,lines:o.lines.filter(x=>x.id!==l.id)}))}><Trash2/></button>}</td></tr>
    })}</tbody></table></div>
    <details className="warehouse-export"><summary>معاينة جدول أمر النقل المخزني — 16 عموداً</summary><div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr>{exportHeaders.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{exportData().map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></details>
    <div className="stocktake-actions warehouse-actions"><label className="inline-check"><input type="checkbox" checked={onlySelected} onChange={e=>OnlySelected(e.target.checked)}/> الأصناف المحددة فقط</label><label className="inline-check"><input type="checkbox" checked={headers} onChange={e=>Headers(e.target.checked)}/> مع عناوين الأعمدة</label><button className="soft" onClick={copy}><Copy/> نسخ إلى Excel</button><button className="soft" onClick={excel}><FileSpreadsheet/> تصدير Excel</button></div>
    <div className="stocktake-actions">{editOrder&&order.status!=='approved'&&<button className="soft" disabled={busy||ocrBusy||!!itemDraft} onClick={()=>saveOrder('draft')}><Save/> حفظ كمسودة</button>}{editOrder&&<button className="primary" disabled={busy||ocrBusy||!!itemDraft} onClick={()=>saveOrder('approved')}><Check/> {order.status==='approved'?'اعتماد التعديل':'اعتماد وحفظ'}</button>}{order.version>0&&editOrder&&<button className="soft" disabled={busy} onClick={()=>deleteOrder(order)}><Trash2/> حذف الأمر</button>}</div>
   </div>
  </>}
 </section>
}
