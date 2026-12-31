import MoneyInput from "./money-input.jsx";
import React,{useEffect,useMemo,useState} from 'react';
import {supabase} from './supabase';
import {Plus,Search,RefreshCw,Pencil,Package,Utensils,FolderPlus,X,Save} from 'lucide-react';

const blank={name:'',item_code:'',barcode:'',small_unit:'',large_unit:'',conversion_factor:'',unit_price:'0',category_id:'',is_active:true,is_suspended:false,notes:''};
const managerRole=role=>['owner','manager','admin','administrator','مدير','المدير'].includes(String(role||'').trim().toLowerCase());

export default function ItemCatalog({profile}){
 const [kind,Kind]=useState('inventory'),[items,Items]=useState([]),[categories,Categories]=useState([]),[search,SearchText]=useState(''),[draft,Draft]=useState(blank),[editing,Editing]=useState(null),[showForm,ShowForm]=useState(false),[categoryName,CategoryName]=useState(''),[parentId,ParentId]=useState(''),[showCategory,ShowCategory]=useState(false),[busy,Busy]=useState(false),[error,ErrorText]=useState(''),[success,Success]=useState('');
 const allowed=managerRole(profile?.role);
 async function load(){
  if(!profile?.branch_id)return;
  Busy(true);ErrorText('');
  const [catRes,itemRes]=await Promise.all([
   supabase.from('item_categories').select('id,name,parent_id,category_type,sort_order,is_active').eq('branch_id',profile.branch_id).eq('category_type',kind).eq('is_active',true).order('sort_order').order('name'),
   kind==='inventory'
    ?supabase.from('inventory_items').select('id,name,item_code,barcode,unit,small_unit,large_unit,conversion_factor,category,category_id,is_active,notes').eq('branch_id',profile.branch_id).order('name').limit(1000)
    :supabase.from('menu_items').select('id,name,item_code,barcode,unit,unit_price,category_id,is_active,is_suspended,source_name').eq('branch_id',profile.branch_id).order('name').limit(1000)
  ]);
  if(catRes.error)ErrorText('تعذر تحميل الأقسام: '+catRes.error.message);
  else Categories(catRes.data||[]);
  if(itemRes.error)ErrorText('تعذر تحميل الأصناف: '+itemRes.error.message);
  else Items(itemRes.data||[]);
  Busy(false);
 }
 useEffect(()=>{load()},[kind,profile?.branch_id]);
 const visible=useMemo(()=>items.filter(x=>(x.name||'').toLowerCase().includes(search.trim().toLowerCase())||(x.item_code||'').toLowerCase().includes(search.trim().toLowerCase())||(x.barcode||'').includes(search.trim())),[items,search]);
 function begin(item=null){
  Editing(item?.id||null);
  Draft(item?{...blank,...item,small_unit:item.small_unit||item.unit||'',large_unit:item.large_unit||'',conversion_factor:item.conversion_factor==null?'':String(item.conversion_factor),unit_price:String(item.unit_price??0),category_id:item.category_id||'',is_active:item.is_active!==false,is_suspended:item.is_suspended===true}: {...blank});
  ShowForm(true);ErrorText('');
 }
 async function save(e){
  e.preventDefault();if(!allowed)return;
  if(!draft.name.trim())return ErrorText('اسم الصنف مطلوب');
  if(kind==='inventory'&&(!draft.small_unit.trim()||!draft.large_unit.trim()))return ErrorText('حدد الوحدة الصغرى والكبرى');
  if(kind==='inventory'&&draft.conversion_factor!==''&&Number(draft.conversion_factor)<=0)return ErrorText('معامل التحويل يجب أن يكون أكبر من صفر');
  if(kind==='menu'&&(!draft.small_unit.trim()||Number(draft.unit_price)<0))return ErrorText('حدد وحدة البيع وسعراً صحيحاً');
  Busy(true);ErrorText('');
  const cat=categories.find(x=>x.id===draft.category_id);
  const payload=kind==='inventory'?{
   branch_id:profile.branch_id,name:draft.name.trim(),item_code:draft.item_code.trim()||null,barcode:draft.barcode.trim()||null,
   unit:draft.small_unit.trim(),small_unit:draft.small_unit.trim(),large_unit:draft.large_unit.trim(),
   conversion_factor:draft.conversion_factor===''?null:Number(draft.conversion_factor),
   category:cat?.name||null,category_id:draft.category_id||null,is_active:draft.is_active,notes:draft.notes.trim()||null
  }:{
   branch_id:profile.branch_id,name:draft.name.trim(),item_code:draft.item_code.trim()||null,barcode:draft.barcode.trim()||null,
   unit:draft.small_unit.trim(),unit_price:Number(draft.unit_price||0),category_id:draft.category_id||null,
   is_active:draft.is_active&&!draft.is_suspended,is_suspended:draft.is_suspended,source_name:draft.name.trim()
  };
  const result=editing
   ?await supabase.from(kind==='inventory'?'inventory_items':'menu_items').update(payload).eq('id',editing).eq('branch_id',profile.branch_id)
   :await supabase.from(kind==='inventory'?'inventory_items':'menu_items').insert(payload);
  if(result.error){ErrorText('تعذر حفظ الصنف: '+result.error.message);Busy(false);return}
  Success(editing?'تم تحديث الصنف':'تمت إضافة الصنف');ShowForm(false);Editing(null);await load();Busy(false);
 }
 async function addCategory(e){
  e.preventDefault();if(!allowed)return;if(!categoryName.trim())return ErrorText('اكتب اسم القسم');
  Busy(true);ErrorText('');
  const {error}=await supabase.from('item_categories').insert({branch_id:profile.branch_id,name:categoryName.trim(),parent_id:parentId||null,category_type:kind});
  if(error)ErrorText('تعذر إضافة القسم: '+error.message);else{CategoryName('');ParentId('');ShowCategory(false);Success('تمت إضافة القسم');await load()}
  Busy(false);
 }
 if(!allowed)return <section className="records"><b>إدارة دليل الأصناف متاحة للمدير فقط.</b></section>;
 return <div className="item-catalog" dir="rtl">
  <div className="page-title"><div><small>إدارة البيانات الأساسية</small><h1>دليل الأصناف</h1><p>إدارة المواد الأولية والوجبات والأكواد والوحدات والأقسام.</p></div><button className="soft" onClick={load} disabled={busy}><RefreshCw/> تحديث</button></div>
  <div className="toolbar" style={{gap:10,flexWrap:'wrap'}}>
   <button className={'soft '+(kind==='inventory'?'selected':'')} onClick={()=>{Kind('inventory');SearchText('')}}><Package/> المواد الأولية</button>
   <button className={'soft '+(kind==='menu'?'selected':'')} onClick={()=>{Kind('menu');SearchText('')}}><Utensils/> الوجبات المباعة</button>
   <span style={{flex:1}}/>
   <button className="soft" onClick={()=>{ShowCategory(x=>!x);ShowForm(false)}}><FolderPlus/> إضافة قسم</button>
   <button className="primary" onClick={()=>begin()}><Plus/> إضافة صنف</button>
  </div>
  {showCategory&&<form className="records operation-form" onSubmit={addCategory}>
   <div className="records-head"><b>إضافة قسم {kind==='inventory'?'مواد أولية':'وجبات'}</b><button type="button" className="soft" onClick={()=>ShowCategory(false)}><X/></button></div>
   <div className="operation-fields"><label>اسم القسم<input value={categoryName} onChange={e=>CategoryName(e.target.value)} placeholder="اسم القسم الرئيسي أو الفرعي" required/></label><label>القسم الرئيسي<select value={parentId} onChange={e=>ParentId(e.target.value)}><option value="">قسم رئيسي</option>{categories.filter(x=>!x.parent_id).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
   <button className="primary" disabled={busy}><Save/> حفظ القسم</button>
  </form>}
  {showForm&&<form className="records operation-form" onSubmit={save}>
   <div className="records-head"><b>{editing?'تعديل بيانات الصنف':'إضافة صنف جديد'}</b><button type="button" className="soft" onClick={()=>ShowForm(false)}><X/></button></div>
   <div className="operation-fields">
    <label>اسم الصنف<input required value={draft.name} onChange={e=>Draft({...draft,name:e.target.value})}/></label>
    <label>كود الصنف<input value={draft.item_code} onChange={e=>Draft({...draft,item_code:e.target.value})} placeholder="كود إبداع سوفت"/></label>
    <label>الباركود<input value={draft.barcode} onChange={e=>Draft({...draft,barcode:e.target.value})}/></label>
    <label>القسم<select value={draft.category_id} onChange={e=>Draft({...draft,category_id:e.target.value})}><option value="">بدون قسم</option>{categories.map(x=><option key={x.id} value={x.id}>{x.parent_id?'↳ ':''}{x.name}</option>)}</select></label>
    {kind==='inventory'?<>
     <label>الوحدة الصغرى<input required value={draft.small_unit} onChange={e=>Draft({...draft,small_unit:e.target.value})} placeholder="جرام / حبة / مل"/></label>
     <label>الوحدة الكبرى<input required value={draft.large_unit} onChange={e=>Draft({...draft,large_unit:e.target.value})} placeholder="كيلو / كرتون / لتر"/></label>
     <label>معامل التحويل<input type="number" min="0.000001" step="any" value={draft.conversion_factor} onChange={e=>Draft({...draft,conversion_factor:e.target.value})}/><small>اتركه فارغاً إذا لم يُعتمد معامل التحويل لهذا الصنف.</small></label>
     <label>ملاحظات<input value={draft.notes} onChange={e=>Draft({...draft,notes:e.target.value})}/></label>
    </>:<>
     <label>وحدة البيع<input required value={draft.small_unit} onChange={e=>Draft({...draft,small_unit:e.target.value})} placeholder="حبة / نفر / قلاص"/></label>
     <label>سعر البيع<MoneyInput required type="number" min="0" step=".01" value={draft.unit_price} onChange={e=>Draft({...draft,unit_price:e.target.value})}/></label>
     <label>حالة الصنف<select value={draft.is_suspended?'suspended':draft.is_active?'active':'inactive'} onChange={e=>Draft({...draft,is_suspended:e.target.value==='suspended',is_active:e.target.value==='active'})}><option value="active">نشط</option><option value="suspended">موقوف</option><option value="inactive">غير نشط</option></select></label>
    </>}
   </div>
   {kind==='inventory'&&<label className="inline-check"><input type="checkbox" checked={draft.is_active} onChange={e=>Draft({...draft,is_active:e.target.checked})}/> الصنف نشط</label>}
   <div className="modal-actions"><button type="button" className="soft" onClick={()=>ShowForm(false)}>إلغاء</button><button className="primary" disabled={busy}><Save/> {busy?'جارٍ الحفظ…':'حفظ الصنف'}</button></div>
  </form>}
  <section className="records">
   <div className="records-head"><b>{kind==='inventory'?'المواد الأولية':'الوجبات المباعة'}</b><small>{visible.length} صنف</small></div>
   <div className="stock-search invoice-search"><Search/><input value={search} onChange={e=>SearchText(e.target.value)} placeholder="ابحث بالاسم أو الكود أو الباركود…"/></div>
   <div className="invoice-table-wrap"><table className="invoice-table structured-data-table"><thead><tr><th>الكود</th><th>اسم الصنف</th><th>القسم</th>{kind==='inventory'?<><th>الوحدة الصغرى</th><th>الوحدة الكبرى</th><th>معامل التحويل</th></>:<><th>الباركود</th><th>الوحدة</th><th>السعر</th><th>الحالة</th></>}<th>تعديل</th></tr></thead><tbody>
    {visible.map(x=><tr key={x.id}><td>{x.item_code||'—'}</td><td><b>{x.name}</b></td><td>{categories.find(c=>c.id===x.category_id)?.name||x.category||'—'}</td>{kind==='inventory'?<><td>{x.small_unit||x.unit||'—'}</td><td>{x.large_unit||'—'}</td><td>{x.conversion_factor??'—'}</td></>:<><td>{x.barcode||'—'}</td><td>{x.unit}</td><td>{Number(x.unit_price||0).toLocaleString('en-US')}</td><td>{x.is_suspended?'موقوف':x.is_active?'نشط':'غير نشط'}</td></>}<td><button type="button" className="soft" onClick={()=>begin(x)} aria-label="تعديل الصنف"><Pencil/></button></td></tr>)}
    {!visible.length&&<tr><td colSpan="9">{busy?'جارٍ التحميل…':'لا توجد أصناف مطابقة. يمكنك إضافة أول صنف.'}</td></tr>}
   </tbody></table></div>
  </section>
  {error&&<div className="alert">{error}</div>}{success&&<div className="auto-note">{success}</div>}
 </div>;
}
