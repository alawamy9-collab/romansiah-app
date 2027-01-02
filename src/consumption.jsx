import {fetchOperationalInvoiceSales,operationalInvoiceSales,isRecordedSale} from './operational-invoice-sales.js';
import {buildPackagingSalesIndex,modelMaterialConsumption} from './sales-packaging.js';
import {findFuelSaleRecipe,isForbiddenFuelHalf} from './fuel-portions.js';
import {canonicalFormMaterial,importedFormRecipe,isFormRecipe,formKey} from './manufacturing-form-catalog.js';
import React,{useEffect,useMemo,useState} from 'react';
import {supabase} from './supabase';
import {ADDONS_DEPARTMENT,COLD_DRINKS_DEPARTMENT,isAddonsDepartment,isColdDrinksDepartment,departmentReportName,departmentStorageName,flavorAddonSales,coldDrinksSales,isFalafelTransferredMaterial,isChipsTakeawaySale,isArabicBread,canonicalGrillMaterial,departmentProductName,departmentProductUnit,correctedDepartmentRecipes,correctedIncomingMaterials,isHotDrinksDepartment,hotDrinksItems,hotDrinksSales,canonicalHotDrinksMaterial} from './manufacturing-departments';
import {buildSalesEquivalentIndex,salesEquivalents} from './sales-equivalents';
import SalesEquivalentCell from './sales-equivalent-cell';
import {varianceStatus,manufacturingVarianceRowClass,finalizeManufacturingReportRow,manufacturingReportRowVisible,productionReportStatus} from './manufacturing-variance';
import ManufacturingVarianceCards,{VarianceQuantity} from './manufacturing-variance-cards';
import {isFalafelDepartment,getFalafelStandard,falafelRecipeCatalog,falafelIncomingMaterials,canonicalFalafelMaterial,falafelProductKey,isFalafelMaterial,canonicalTaamiyaRawName,isTaamiyaProductionProduct} from './manufacturing-standards';
import './consumption.css';
import {issueQuantities,grossQuantity,departmentActualUsage} from './stocktake-balances';
import ManufacturingPeriodFilter from './manufacturing-period-filter';
import {MovementStatement} from './department-movements';
import {makeManufacturingPeriod,manufacturingPeriodBounds,fetchManufacturingPeriodRows,periodDayCount,periodLabel} from './manufacturing-period';
import {RefreshCw,ClipboardList,Boxes,Calculator,AlertTriangle,CheckCircle2,Upload,Save,ClipboardPaste} from 'lucide-react';


const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:3});
const normalize=s=>String(s||'').replace(/[\u064B-\u065F\u0670]/g,'').replace(/\s+/g,' ').trim();
const digits=s=>String(s).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const kgUnits=['كيلو','كجم','كغ','kg','كجم.'];
const isWeight=u=>kgUnits.includes(String(u||'').toLowerCase())||['جرام','غرام','جم','g'].includes(String(u||'').toLowerCase());
const factor=u=>kgUnits.includes(String(u||'').toLowerCase())?1000:1;
const family=u=>isWeight(u)?'weight':String(u||'').trim();
function parsePastedRows(raw,department,recipes){
 const recipeMap=new Map(recipes.filter(r=>r.department===department).map(r=>[normalize(r.product_name),r]));
 const lines=String(raw||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 return lines.map((line,index)=>{
  let name='',amount='';
  const cells=line.split('\t');
  if(cells.length>=2){name=cells[0].trim();amount=cells[1].trim();if(normalize(name).includes('الصنف')||normalize(name).toLowerCase()==='item')return null}
  else{
   const m=line.match(/^(.+?)[,;|]\s*([0-9٠-٩۰-۹]+(?:[.,][0-9٠-٩۰-۹]+)?)\s*$/);
   const alt=line.match(/^(.+?)\s{2,}([0-9٠-٩۰-۹]+(?:[.,][0-9٠-٩۰-۹]+)?)\s*$/);
   const found=m||alt;if(found){name=found[1].trim();amount=found[2].trim()}
  }
  const q=Number(digits(amount).replace(',','.'));
  const recipe=recipeMap.get(normalize(departmentProductName(department,name)))||(isFalafelDepartment(department)?recipes.find(r=>isFalafelDepartment(r.department)&&falafelProductKey(r.product_name)===falafelProductKey(name)):undefined);
  return {line:index+1,name,quantity:q,recipe,valid:!!recipe&&Number.isFinite(q)&&q>0};
 }).filter(Boolean);
}
export default function Consumption({profile}){
 const [period,Period]=useState(()=>makeManufacturingPeriod()),[date,DateValue]=useState(today());
 const [recipes,Recipes]=useState([]),[sales,Sales]=useState([]),[posSales,PosSales]=useState([]),[issues,Issues]=useState([]),[openingBalances,OpeningBalances]=useState([]),[movements,Movements]=useState([]),[loading,Loading]=useState(false),[saving,Saving]=useState(false),[error,ErrorMsg]=useState(''),[success,Success]=useState('');
 const [department,Department]=useState(''),[reportDepartment,ReportDepartment]=useState('all'),[reportStatus,ReportStatus]=useState('all');
 const [paste,Paste]=useState(''),[issueValues,IssueValues]=useState({}),[issueReturns,IssueReturns]=useState({});

 const departments=useMemo(()=>[...new Set(recipes.map(r=>r.department))].sort((a,b)=>a.localeCompare(b,'ar')),[recipes]);
 const departmentRecipes=useMemo(()=>recipes.filter(r=>r.department===department),[recipes,department]);
 const materialRows=useMemo(()=>{
  if(isFalafelDepartment(department))return correctedIncomingMaterials(department,falafelIncomingMaterials).map(m=>({material_name:m.item_name,unit:m.unit}));
  if(department==='الخبز')return [{material_name:'خبز عيش',unit:'كيس'},{material_name:'الخبز العربي',unit:'حبة'}];
  const map=new Map();
  departmentRecipes.forEach(r=>(r.materials||[]).filter(m=>!m.material_department||departmentReportName(m.material_department)===department).forEach(m=>{
   const key=normalize(m.material_name)+'¦'+family(m.standard_unit);
   if(!map.has(key))map.set(key,{material_name:m.material_name,unit:isWeight(m.standard_unit)?'جرام':m.standard_unit});
  }));
  return correctedIncomingMaterials(department,[...map.values()].map(m=>({item_name:m.material_name,unit:m.unit}))).map(m=>({material_name:m.item_name,unit:m.unit})).sort((a,b)=>a.material_name.localeCompare(b.material_name,'ar'));
 },[departmentRecipes,department]);
 const oldIssue=m=>issues.find(x=>!x.source_order_id&&x.issue_date===date&&departmentReportName(x.department)===department&&canonicalGrillMaterial(department,x.material_name,x.unit).name===m.material_name);
 const oldRemaining=m=>{const old=oldIssue(m);return old?Number(old.remaining_quantity||0)*factor(old.unit)/factor(m.unit):0};
 const remainingFor=m=>issueReturns[m.material_name]??oldRemaining(m);
 const oldGross=m=>{const old=oldIssue(m);return old?grossQuantity(old)*factor(old.unit)/factor(m.unit):0};
 const grossFor=m=>issueValues[m.material_name]??(oldIssue(m)?oldGross(m):'');
 const changed=v=>v!=null&&String(v).trim()!=='';
 const parsed=useMemo(()=>parsePastedRows(paste,department,recipes),[paste,department,recipes]);
 const validPaste=parsed.filter(x=>x.valid),invalidPaste=parsed.filter(x=>!x.valid);
 const visibleSales=useMemo(()=>reportDepartment==='all'?sales:sales.filter(x=>departmentReportName(x.department)===reportDepartment),[sales,reportDepartment]);

 const missingModelSales=useMemo(()=>[...new Map(sales.filter(s=>s.source_kind!=='remaining'&&Number(s.quantity)>0&&!isTaamiyaProductionProduct(departmentReportName(s.department),s.product_name)).filter(s=>{
  if(s.is_service)return false;if(s.invoice_unmatched)return true;
  const d=departmentReportName(s.department);if(d==='الخبز')return false;
  if(d==='المحروقات')return isForbiddenFuelHalf(s.product_name,s.unit)||!findFuelSaleRecipe(recipes,s);
  return !importedFormRecipe(d,departmentProductName(d,s.product_name,s.unit))&&!recipes.some(r=>r.department===d&&formKey(r.product_name)===formKey(departmentProductName(d,s.product_name,s.unit))&&(isFormRecipe(r)||r.direct_sale));
 }).map(s=>[departmentReportName(s.department)+'¦'+s.product_name,{department:departmentReportName(s.department),name:s.product_name}])).values()],[sales,recipes]);
 const report=useMemo(()=>{
  const recipeMap=new Map(recipes.map(r=>[r.department+'¦'+normalize(r.product_name),r]));
  const totals=new Map();
  const normalizeReportMaterial=(department,name,qty,unit)=>{
   department=departmentReportName(department);
   const material=canonicalFalafelMaterial(department,name,unit);const grill=canonicalGrillMaterial(department,material.name,material.unit);const hot=canonicalHotDrinksMaterial(department,grill.name,grill.unit);name=canonicalTaamiyaRawName(department,hot.name);unit=hot.unit;
   if(isArabicBread(name))name='الخبز العربي';
   if(name==='خبز عيش'&&['رغيف','أرغفة','ارغفة','حبة','حبه','حبات','قطعة','قطعه','عدد'].includes(unit)){qty=Number(qty||0)/5;unit='كيس';}
   if(['غاز','الغاز'].includes(name))name='الغاز';
   if(['حبة','حبه'].includes(unit))unit='حبة';
   if(['علبة','علبه'].includes(unit))unit='علبة';
   const canonical=canonicalFormMaterial(name,unit,qty);name=canonical.name;unit=canonical.unit;qty=canonical.quantity;
   const key=department+'¦'+normalize(name)+'¦'+family(unit);
   return {key,department,name,unit:isWeight(unit)?'جرام':unit,amount:Number(qty||0)*factor(unit)};
  };
  const add=(department,name,qty,unit,kind)=>{
   const item=normalizeReportMaterial(department,name,qty,unit);
   const old=totals.get(item.key)||{department:item.department,name:item.name,unit:item.unit,expected:0,issued:0};
   if(kind==='expected')old.expected+=item.amount;
   else if(kind==='documented')old.documented=(old.documented||0)+item.amount;else {old.issued+=item.amount;old.hasActual=true;}
   totals.set(item.key,old);
  };
  function materialDestinations(department,name,unit){
   const d=departmentReportName(department),n=canonicalFalafelMaterial(d,name,unit).name;
   if(d==='الفلافل'&&n==='الطعمية')return [];
   if(isArabicBread(n))return ['الفلافل','البروست','الشاورما','الخبز'].includes(d)?['الخبز']:[];
   if(d==='الفلافل'&&n==='خبز عيش')return ['الخبز'];
   if(d==='البروست'&&n==='خبز عيش')return [d,'الخبز'];
   return [d];
  }
  const pendingFormMaterials=[];
  const packagingSalesIndex=buildPackagingSalesIndex(posSales);
  const findFormSale=s=>departmentReportName(s.department)==='المحروقات'?findFuelSaleRecipe(recipes,s):importedFormRecipe(departmentReportName(s.department),departmentProductName(departmentReportName(s.department),s.product_name,s.unit))||recipes.find(r=>r.department===departmentReportName(s.department)&&isFormRecipe(r)&&formKey(r.product_name)===formKey(departmentProductName(r.department,s.product_name,s.unit)));
  const fromModel=(recipe,s,kind)=>{
   if(Number(s.quantity)>0)pendingFormMaterials.push(...(recipe.form_review||[]));
   for(const m of recipe.materials||recipe.manufacturing_recipe_materials||[]){
    const d=m.material_department||recipe.department;
    if((isArabicBread(m.material_name)||normalize(m.material_name)==='خبز عيش')&&kind==='expected'&&!isRecordedSale(s))continue;
    add(d,m.material_name,modelMaterialConsumption(recipe,m,s,kind==='expected'?packagingSalesIndex:undefined),m.standard_unit,kind);
   }
  };
  sales.forEach(s=>{
   const dept=departmentReportName(s.department),falafel=isFalafelDepartment(dept);
   if(s.source_kind==='remaining'||s.is_service||s.invoice_unmatched)return;
   if(isTaamiyaProductionProduct(dept,s.product_name))return;
   if((falafel||isAddonsDepartment(dept)||isHotDrinksDepartment(dept)||dept==='المقبلات')&&!isRecordedSale(s))return;
   if(dept==='المحروقات'&&isForbiddenFuelHalf(s.product_name,s.unit))return;
   const imported=findFormSale(s);if(imported){if(!imported.batch)fromModel(imported,s,'expected');return;}
   if(dept==='الخبز'&&['خبز عيش','حبة خبز عيش','حبه خبز عيش','كيس خبز عيش'].includes(departmentProductName(dept,s.product_name))){if(isRecordedSale(s))add(dept,'خبز عيش',s.quantity,s.unit||'كيس','expected');return;}
   const r=falafel?getFalafelStandard(s):recipeMap.get(dept+'¦'+normalize(departmentProductName(dept,s.product_name)));if(!r)return;
   (r.materials||[]).forEach(m=>{
    if((isArabicBread(m.material_name)||normalize(m.material_name)==='خبز عيش')&&!isRecordedSale(s))return;
    const qty=Number(s.quantity)*Number(m.standard_quantity)/Number(r.output_quantity||1);
    if(falafel&&isFalafelMaterial(m.material_name)){add('الطعميه','طعمية',qty,m.standard_unit,'expected');return}
    materialDestinations(m.material_department||dept,m.material_name,m.standard_unit).forEach(d=>add(d,m.material_name,qty,m.standard_unit,'expected'));
   });
  });
  const bounds=manufacturingPeriodBounds(period);
  for(const m of movements){
   if(m.kind==='transfer'||bounds.from&&m.movement_date<bounds.from||m.movement_date>bounds.to)continue;
   const dept=departmentReportName(m.source_department);
   if(m.item_kind==='raw'){add(dept,m.item_name,m.quantity,m.unit,'documented');continue}
   const sale={department:dept,product_name:m.item_name,quantity:m.quantity,unit:m.unit};
   if(dept==='المحروقات'&&isForbiddenFuelHalf(sale.product_name,sale.unit))continue;
   const imported=findFormSale(sale);if(imported&&formKey(imported.output_unit)===formKey(m.unit)){if(imported.batch)add(imported.department,imported.product_name,m.quantity,m.unit,'documented');else fromModel(imported,sale,'documented');continue;}
   const r=isFalafelDepartment(dept)?getFalafelStandard(sale):recipeMap.get(dept+'¦'+normalize(departmentProductName(dept,m.item_name)));
   if(!r||normalize(r.output_unit).replace(/ة/g,'ه')!==normalize(m.unit).replace(/ة/g,'ه'))continue;
   for(const material of r.materials||r.manufacturing_recipe_materials||[]){
    const q=Number(m.quantity)*Number(material.standard_quantity)/Number(r.output_quantity||1);
    if(isFalafelDepartment(dept)&&isFalafelMaterial(material.material_name)){add('الطعميه','طعمية',q,material.standard_unit,'documented');continue}
    materialDestinations(material.material_department||dept,material.material_name,material.standard_unit).forEach(d=>add(d,material.material_name,q,material.standard_unit,'documented'));
   }
  }
  const actualIssues=bounds.valid?departmentActualUsage(issues,openingBalances,bounds.from,bounds.to,normalizeReportMaterial,movements):[];
  actualIssues.forEach(i=>{if(departmentReportName(i.department)==='البروست'&&normalize(i.material_name)==='خبز عيش')return;if(departmentReportName(i.department)!=='الخبز'&&isArabicBread(i.material_name))return;if(isFalafelDepartment(i.department)&&isFalafelTransferredMaterial(canonicalFalafelMaterial(i.department,i.material_name,i.unit).name))return;add(i.department||'',i.material_name,i.issued_quantity,i.unit,'issued');
   const row=totals.get(normalizeReportMaterial(i.department,i.material_name,0,i.unit).key);
   if(i.unexplained_quantity>0.0005){row.review=true;(row.reviewNotes??=[]).push(i.issue_date+': المتبقي يزيد على المتاح بمقدار '+fmt(i.unexplained_quantity)+' '+i.unit)}
   else if(i.unclosed){row.review=true;(row.reviewNotes??=[]).push(i.issue_date+': رصيد افتتاحي دون كمية متبقية مسجلة')}
  });
  for(const row of totals.values())if(row.department==='البروست'&&row.name==='خبز عيش')row.issued=row.expected;
  for(const problem of pendingFormMaterials){
   const canonical=canonicalFormMaterial(problem.name,problem.unit,0);
   for(const row of totals.values())if(row.department===problem.department&&formKey(row.name)===formKey(canonical.name)){
    row.review=true;(row.reviewNotes??=[]).push(problem.reason);
   }
  }
  for(const issue of missingModelSales)for(const row of totals.values())if(row.department===issue.department){row.review=true;(row.reviewNotes??=[]).push('لا يوجد نموذج تصنيع للصنف: '+issue.name);}
  const equivalentIndex=buildSalesEquivalentIndex(recipes.filter(r=>!r.batch),(r,m)=>{
   const dept=m.material_department||r.equivalentDepartment||r.department;
   if(isFormRecipe(r))return [normalizeReportMaterial(dept,m.material_name,m.standard_quantity,m.standard_unit)];
   if(isFalafelDepartment(dept)&&isFalafelMaterial(m.material_name))return [];
   return materialDestinations(dept,m.material_name,m.standard_unit).map(d=>normalizeReportMaterial(d,m.material_name,m.standard_quantity,m.standard_unit));
  });
  return [...totals.entries()].map(([key,x])=>{const row=finalizeManufacturingReportRow(x,'issued');return {...row,equivalents:row.varianceExempt?[]:salesEquivalents(equivalentIndex,key,row.difference)}}).filter(x=>(reportDepartment==='all'||x.department===reportDepartment)&&manufacturingReportRowVisible(x,reportStatus)).sort((a,b)=>a.department.localeCompare(b.department,'ar')||a.name.localeCompare(b.name,'ar'));
 },[recipes,sales,posSales,issues,openingBalances,movements,reportDepartment,reportStatus,period,missingModelSales]);
 async function load(){
  Loading(true);ErrorMsg('');Success('');
  try{
   const bounds=manufacturingPeriodBounds(period);if(!bounds.valid)throw new Error('حدد فترة صحيحة');
   const history={mode:'range',from:'1900-01-01',to:bounds.to};
   const [rr,ss,ii,oo,mm,pp,invoiceResult]=await Promise.all([
    supabase.from('manufacturing_recipes').select('id,department,product_name,output_quantity,output_unit,manufacturing_recipe_materials(material_name,standard_quantity,standard_unit)').eq('branch_id',profile.branch_id).eq('is_active',true).order('department').order('product_name'),
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_daily_sales').select('id,sale_date,department,product_name,quantity,unit,source_kind').eq('branch_id',profile.branch_id),'sale_date',period),
    fetchManufacturingPeriodRows(()=>supabase.from('consumption_issue_feed').select('id,issue_date,department,material_name,issued_quantity,remaining_quantity,gross_issued_quantity,entered_gross_quantity,unit,notes,source_order_id,source_document,source_ordinal,recorded_at').eq('branch_id',profile.branch_id),'issue_date',history),
    fetchManufacturingPeriodRows(()=>supabase.from('stocktake_opening_balances').select('balance_date,department,material_name,quantity,unit').eq('branch_id',profile.branch_id), 'balance_date',history,'material_name'),
    fetchManufacturingPeriodRows(()=>supabase.from('manufacturing_movements').select('*').eq('branch_id',profile.branch_id),'movement_date',history,'id'),
    fetchManufacturingPeriodRows(()=>supabase.from('pos_sales_daily').select('id,sale_date,mapped_department,mapped_product,mapped_quantity,actual_quantity').eq('branch_id',profile.branch_id),'sale_date',period,'id'),
    fetchOperationalInvoiceSales(supabase,profile.branch_id,period)
   ]);
   const e=rr.error||ss.error||ii.error||oo.error||mm.error||pp.error||invoiceResult.error;if(e)throw e;
   const dbRecipes=(rr.data||[]).map(r=>({...r,department:departmentReportName(r.department),materials:r.manufacturing_recipe_materials||[]}));
   const breadRecipe={id:'bread-sales-item',department:'الخبز',product_name:'خبز عيش',output_quantity:1,output_unit:'كيس',materials:[{material_name:'خبز عيش',standard_quantity:1,standard_unit:'كيس'}]};
   const mapped=correctedDepartmentRecipes([...dbRecipes.filter(r=>!isFalafelDepartment(r.department)&&!isAddonsDepartment(r.department)&&!isColdDrinksDepartment(r.department)&&!(r.department==='الخبز'&&r.product_name==='خبز عيش')),...falafelRecipeCatalog(dbRecipes),...flavorAddonSales,...coldDrinksSales,breadRecipe],'',true);Recipes(mapped);
   Sales([...(ss.data||[]),...operationalInvoiceSales(invoiceResult.data||[],rr.data||[])]);PosSales(pp.data||[]);Issues(ii.data||[]);OpeningBalances(oo.data||[]);Movements(mm.data||[]);
   if(!department&&mapped.length)Department(mapped[0].department);
   if(!mapped.length)ErrorMsg('لا توجد وصفات نشطة مسجلة حتى الآن.');
  }catch(e){Sales([]);PosSales([]);Issues([]);OpeningBalances([]);Movements([]);ErrorMsg(e.message||'تعذر تحميل بيانات الاستهلاك')}
  finally{Loading(false)}
 }
 useEffect(()=>{load()},[profile.branch_id,period]);
 useEffect(()=>{const changed=()=>load();window.addEventListener('romansiah:pos-sales-changed',changed);return()=>window.removeEventListener('romansiah:pos-sales-changed',changed)},[profile.branch_id,period]);
 useEffect(()=>{const handler=()=>load();window.addEventListener('romansiah:warehouse-changed',handler);return()=>window.removeEventListener('romansiah:warehouse-changed',handler)},[profile.branch_id,period]);
 async function saveIssues(){
  const selected=materialRows.filter(m=>changed(issueValues[m.material_name])||changed(issueReturns[m.material_name]));
  if(selected.some(m=>!oldIssue(m)&&Number(grossFor(m))>0&&issues.some(x=>x.source_order_id&&x.issue_date===date&&departmentReportName(x.department)===department&&canonicalGrillMaterial(department,x.material_name,x.unit).name===m.material_name))){ErrorMsg('الصنف مرتبط بأمر صرف؛ أضف المصروف من إدارة المخزون أو أدخل المتبقي فقط.');return}
  if(selected.some(m=>!issueQuantities(grossFor(m),remainingFor(m)))){ErrorMsg('أدخل كميات صحيحة غير سالبة.');return}
  const rows=selected.map(m=>{const old=oldIssue(m);return {branch_id:profile.branch_id,issue_date:date,department:old?.department||departmentStorageName(department),material_name:old?.material_name||m.material_name,...issueQuantities(grossFor(m),remainingFor(m)),unit:m.unit,created_by:profile.id}});
  if(!department){ErrorMsg('اختر القسم أولاً.');return}
  if(!rows.length){ErrorMsg('أدخل كمية مصروفة أو متبقية لمادة واحدة على الأقل.');return}
  Saving(true);ErrorMsg('');Success('');
  try{
   const {error}=await supabase.from('consumption_material_issues').upsert(rows,{onConflict:'branch_id,issue_date,department,material_name'});
   if(error)throw error;
   IssueValues({});IssueReturns({});Success('تم حفظ جميع مواد القسم دفعة واحدة.');await load();
  }catch(e){ErrorMsg(e.message||'تعذر حفظ المواد المنصرفة')}finally{Saving(false)}
 }
 async function saveSales(){
  if(!department){ErrorMsg('اختر القسم أولاً.');return}
  if(!parsed.length){ErrorMsg('الصق قائمة الأصناف والكميات أولاً.');return}
  if(invalidPaste.length){ErrorMsg('لم يتم الحفظ: راجع الأصناف أو الكميات غير المطابقة الموضحة أسفل القائمة.');return}
  Saving(true);ErrorMsg('');Success('');
  try{
   const rows=validPaste.map(x=>{const old=sales.find(s=>s.sale_date===date&&departmentReportName(s.department)===department&&departmentProductName(department,s.product_name)===x.recipe.product_name&&s.source_kind==='manual');return {branch_id:profile.branch_id,sale_date:date,department:old?.department||departmentStorageName(department),product_name:old?.product_name||x.recipe.product_name,quantity:x.quantity,unit:x.recipe.output_unit,source_kind:'manual',created_by:profile.id}});
   const {error}=await supabase.from('consumption_daily_sales').upsert(rows,{onConflict:'branch_id,sale_date,department,product_name,source_kind'});
   if(error)throw error;
   Paste('');Success('تم استيراد '+rows.length+' صنفاً من القائمة دفعة واحدة.');await load();
  }catch(e){ErrorMsg(e.message||'تعذر استيراد قائمة المبيعات')}finally{Saving(false)}
 }
 return <div className="consumption-page">
  <div className="consumption-head"><div><small>إدخال جماعي حسب الأقسام</small><h1>تقارير استهلاك المواد</h1><p>أدخل صرف القسم مرة واحدة، ثم الصق قائمة مبيعاته؛ والتطبيق يحسب الاستهلاك تلقائياً.</p></div><button className="soft" onClick={load} disabled={loading}><RefreshCw size={16}/> تحديث</button></div>
  <ManufacturingPeriodFilter period={period} disabled={loading||saving} onChange={p=>{Period(p);if(p.mode==='day'&&p.day)DateValue(p.day)}}><span>الفترة: {periodLabel(period)}</span></ManufacturingPeriodFilter>
  {error&&<div className="consumption-alert"><AlertTriangle size={16}/>{error}</div>}{success&&<div className="consumption-success"><CheckCircle2 size={16}/>{success}</div>}
  <section className="consumption-panel consumption-entry"><div className="consumption-section-title"><div><h2>إدخال بيانات القسم</h2><p>اختر القسم مرة واحدة، ثم أكمل المرحلتين التاليتين.</p></div><div className="consumption-entry-selectors"><label>تاريخ تسجيل البيانات<input type="date" value={date} onChange={e=>{DateValue(e.target.value);if(period.mode==='day'&&e.target.value)Period({...period,day:e.target.value})}}/></label><label>القسم<select value={department} onChange={e=>{Department(e.target.value);IssueValues({});IssueReturns({});Paste('')}}><option value="">اختر القسم</option>{departments.map(d=><option key={d} value={d}>{d}</option>)}</select></label></div></div>
   <div className="consumption-step"><span>1</span><div><h3><Boxes size={18}/> المواد المصروفة للقسم</h3><p>اكتب الكمية أمام كل مادة مستخدمة في هذا القسم. اترك المادة بدون كمية إذا لم تُصرف.</p></div></div>
   {department? <><div className="consumption-material-grid">{materialRows.map(m=><label key={m.material_name}><span>{m.material_name}<small>{m.unit}</small></span><input type="number" min="0" step="0.001" placeholder={oldIssue(m)?String(oldGross(m)):'المصروف اليوم'} aria-label="المصروف اليوم" value={issueValues[m.material_name]??''} onChange={e=>IssueValues(v=>({...v,[m.material_name]:e.target.value}))}/><input type="number" min="0" step="0.001" placeholder={String(oldRemaining(m))} aria-label="المتبقي اليوم" value={issueReturns[m.material_name]??''} onChange={e=>IssueReturns(v=>({...v,[m.material_name]:e.target.value}))}/><small>الصافي: {(changed(issueValues[m.material_name])||changed(issueReturns[m.material_name])||oldIssue(m))?(issueQuantities(grossFor(m),remainingFor(m))?.issued_quantity??'—'):'—'}</small></label>)}</div><div className="consumption-actions"><button className="primary" onClick={saveIssues} disabled={saving||!materialRows.length}><Save size={16}/> حفظ مواد القسم دفعة واحدة</button><small>يمكن تسجيل المتبقي دون صرف جديد. إذا أعدت الحفظ لنفس القسم والتاريخ تُحدّث الكميات السابقة بدلاً من تكرارها.</small></div></>:<div className="consumption-hint">اختر القسم لعرض قائمة مواده.</div>}
   <div className="consumption-step"><span>2</span><div><h3><ClipboardPaste size={18}/> لصق الأصناف المباعة وكمياتها</h3><p>انسخ عمود اسم الصنف وعمود كمية البيع من برنامجك والصقهما هنا. الأفضل أن يكون بينهما tab كما في Excel.</p></div></div>
   <textarea className="consumption-paste" rows="8" value={paste} onChange={e=>Paste(e.target.value)} placeholder={'مثال:\nشاورما عربي أبو 400    12\nشاورما صـــــــاروخ أبو 700    7\nشاورما    15\nشاورما عربي ابو 500    4'} disabled={!department}/>
   {paste.trim()&&<div className="consumption-paste-preview"><div className="consumption-preview-head"><b>معاينة القائمة قبل الحفظ</b><span>{validPaste.length} مطابق · {invalidPaste.length} يحتاج مراجعة</span></div><div className="table-scroll"><table><thead><tr><th>الصنف الملصوق</th><th>الكمية</th><th>النتيجة</th></tr></thead><tbody>{parsed.map((x,i)=><tr key={i}><td>{x.name||'لم يُقرأ اسم الصنف'}</td><td>{Number.isFinite(x.quantity)?fmt(x.quantity):'—'}</td><td className={x.valid?'paste-valid':'paste-invalid'}>{x.valid?'مطابق للوصفة':'اسم أو كمية غير صحيحة'}</td></tr>)}</tbody></table></div></div>}
   <div className="consumption-actions"><button className="primary" onClick={saveSales} disabled={saving||!paste.trim()||!department||!parsed.length||!!invalidPaste.length}><Upload size={16}/> حفظ قائمة المبيعات دفعة واحدة ({validPaste.length})</button><small>لا يحفظ التطبيق القائمة إذا وجد صنفاً غير مطابق؛ صحّح الاسم أو أضف وصفته أولاً.</small></div>
  </section>
  <p className="consumption-alert">الخلطات والمواد المصنّعة تُحتسب بناتجها الجاهز فقط، ولا تدخل في العجز والزيادة. المواد المشتركة مع الإنتاج تظهر دون فرق إلى أن يُفصل صرفها.</p><section className="consumption-stats"><ManufacturingVarianceCards rows={report} variant="consumption"/><article><small>الأصناف المباعة</small><b>{visibleSales.length}</b><em>في نطاق التقرير المحدد</em></article></section>
  {missingModelSales.filter(x=>reportDepartment==='all'||x.department===reportDepartment).length>0&&<p className="alert">مبيعات دون نموذج تصنيع معتمد: {missingModelSales.filter(x=>reportDepartment==='all'||x.department===reportDepartment).map(x=>x.name).join('، ')}</p>}
  <section className="consumption-panel consumption-report"><div className="consumption-section-title"><div><h2><Calculator size={19}/> مقارنة الاستهلاك النظري بالمنصرف</h2><p>الفعلي = رصيد أول اليوم + المصروف الجديد + التحويل الوارد − التحويل الصادر − المتبقي. الفرق = الاستهلاك المعياري + التالف والصرف المسجل بمعادل المواد − الفعلي. السالب عجز (المنصرف أكثر من المعيار)، والموجب زيادة (المنصرف أقل من المعيار). كل معادل مبيعات نظري ومستقل عن بقية الأصناف.</p></div><label>عرض التقرير<select value={reportDepartment} onChange={e=>ReportDepartment(e.target.value)}><option value="all">كل الأقسام</option>{departments.map(d=><option key={d} value={d}>{d}</option>)}</select></label><label>حالة المطابقة<select aria-label="حالة المطابقة" value={reportStatus} onChange={e=>ReportStatus(e.target.value)}><option value="all">الكل</option><option value="matched">الأصناف المطابقة</option><option value="deficit">أصناف العجز</option><option value="surplus">أصناف الزيادة</option></select></label></div><div className="table-scroll"><table><thead><tr><th>القسم</th><th>المادة</th><th>الاستهلاك النظري</th><th>تالف / صرف مسجل</th><th>الاستهلاك الفعلي بعد خصم المتبقي</th><th>الفرق</th><th>الفارق بما يعادل المبيعات</th><th>الحالة</th></tr></thead><tbody>{report.map((x,i)=><tr key={x.department+'-'+x.name+'-'+i} className={x.review||x.varianceExempt?'manufacturing-variance-row':manufacturingVarianceRowClass(x.difference)}><td>{x.department||'صرف عام'}</td><td>{x.name}</td><td>{fmt(x.expected)} {x.unit}</td><td>{fmt(x.documented||0)} {x.unit}</td><td>{x.review||x.varianceExempt&&!x.hasActual?'—':fmt(x.issued)+' '+x.unit}</td><td>{x.review||x.varianceExempt?'—':<VarianceQuantity value={x.difference} unit={x.unit}/>}</td><td>{x.review||x.varianceExempt?'—':<SalesEquivalentCell row={x}/>}</td><td>{x.varianceExempt?productionReportStatus(x):x.review?<><b>يحتاج مراجعة</b><small style={{display:'block'}}>{x.reviewNotes.join('؛ ')}</small></>:varianceStatus(x.difference)}</td></tr>)}{!report.length&&<tr><td colSpan="8">لا توجد بيانات لهذه الفترة. اختر القسم وابدأ بإدخال الصرف ثم لصق المبيعات.</td></tr>}</tbody></table></div>
  </section>
  <MovementStatement rows={movements.filter(x=>{const b=manufacturingPeriodBounds(period);return b.valid&&(!b.from||x.movement_date>=b.from)&&x.movement_date<=b.to&&(reportDepartment==='all'||[x.source_department,x.target_department].includes(reportDepartment))})}/>
 </div>;
}

