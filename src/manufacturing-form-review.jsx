import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Check,Search,Save,Plus,AlertTriangle,ChevronRight,RefreshCw} from 'lucide-react';
import {supabase} from './supabase';
import {manufacturingForms,baseManufacturingForms,formKey,effectiveFormRowReason,importedFormRecipe} from './manufacturing-form-catalog.js';
import {departmentReportName} from './manufacturing-departments.js';
import {reviewCopy,newReviewTemplate,reviewBlendTemplates,blankReviewMaterial,selectReviewItem,confirmReviewMaterial,reviewApproval,reviewIssueCount,reviewFormIdentity,reviewMaterialsUnits,catalogUnit,sourceMaterialRow} from './manufacturing-review-core.js';
import './manufacturing-form-review.css';
const num=n=>n==null?'غير محدد':Number(n).toLocaleString('en-US',{maximumFractionDigits:6});
const reviewFields='form_key,draft,approved,version,updated_at,approved_at';
const departments=['المضغوط','الرز الأبيض','المشكلات والملوخية','الطعميه','الفلافل','المطبق','الشوايه','الشاورما','المشروبات الساخنه','الكاونتر','المقبلات','العصائر','المشروبات البارده','البروست','المحروقات','الإضافات والنكهات','الخبز'];
async function fetchAll(factory){
 const rows=[];for(let offset=0;;offset+=500){const res=await factory().range(offset,offset+499);if(res.error)throw res.error;rows.push(...(res.data||[]));if((res.data||[]).length<500)return rows;}
}
function InventoryPicker({items,code,onSelect,disabled}){
 const current=items.find(i=>String(i.item_code)===String(code)),[query,Query]=useState(''),[open,Open]=useState(false);
 const options=useMemo(()=>{const k=formKey(query);return items.filter(i=>!k||formKey(i.name+' '+i.item_code).includes(k)).slice(0,25)},[items,query]);
 return <div className="mfr-picker"><label>الصنف المرتبط في الدليل<input value={open?query:(current?current.item_code+' — '+current.name:code||'')} placeholder="ابحث بالكود أو اسم الصنف" disabled={disabled} onFocus={()=>{Query('');Open(true)}} onChange={e=>{Query(e.target.value);Open(true)}} onBlur={()=>setTimeout(()=>Open(false),160)}/></label>{open&&!disabled&&<div className="mfr-options" role="listbox" aria-label="نتائج دليل المواد">{options.length?options.map(item=><button type="button" key={item.id} onMouseDown={e=>e.preventDefault()} onClick={()=>{onSelect(item);Open(false)}}><b>{item.name}</b><small>{item.item_code} · {catalogUnit(item)}</small></button>):<p>لا توجد نتائج. ابحث بكلمات أقل أو أضف المادة إلى دليل المواد أولاً.</p>}</div>}</div>
}
function MaterialEditor({row,index,form,items,available,options,onChange,onConfirm,onReviewChild,onExclude,onRemove,disabled}){
 const source=sourceMaterialRow(form.file,index);
 const raw=row[10]!=='intermediate',selected=items.find(i=>String(i.item_code)===String(row[8]));
 const reason=effectiveFormRowReason(row,available);
 const update=(column,value)=>{const next=[...row];next[column]=value;next[9]='تعديل غير مؤكد';onChange(next)};
 const children=options.filter(f=>!f.duplicate&&f.file!==form.file),child=children.find(f=>reviewFormIdentity(f)===reviewFormIdentity({department:row[7],product_name:row[4]}));
 return <article className={'mfr-material '+(reason?'needs-review':'')}><div className="mfr-material-head"><div><b>{raw&&selected?selected.name:row[4]||source?.[0]||'مادة جديدة'}</b><small>{source?'في النموذج: '+source[0]+' · '+num(source[1])+' '+source[2]:'مادة مضافة للمراجعة'}</small></div><span className={'mfr-status '+(reason?'pending':'ok')}>{reason?'يحتاج مراجعة':Number(row[5])===0?'صفر مؤكد':'مؤكد'}</span></div>
 {reason&&<p className="mfr-reason"><AlertTriangle size={16}/> {reason}</p>}
 <div className="mfr-fields"><label>نوع المادة<select disabled={disabled} value={raw?'raw':'intermediate'} onChange={e=>{const next=[...row];next[10]=e.target.value;next[8]=null;next[4]='';next[6]='';next[9]='اختر المادة من الدليل أو نموذج الخلطة';onChange(next)}}><option value="raw">مادة أولية</option><option value="intermediate">مكون وسيط / خلطة</option></select></label>
 {raw?<InventoryPicker items={items} code={row[8]} disabled={disabled} onSelect={item=>onChange(selectReviewItem(row,item))}/>:<label>نموذج المكون الوسيط<select value={child?.file||''} disabled={disabled} onChange={e=>{const f=children.find(x=>x.file===e.target.value);if(!f)return;const next=[...row];next[4]=f.product_name;next[7]=f.department;next[6]=f.output_unit;next[8]=null;next[9]='تعديل غير مؤكد';onChange(next)}}><option value="">اختر نموذج الخلطة</option>{children.map(f=><option key={f.file} value={f.file}>{f.department} / {f.product_name}</option>)}</select></label>}
 <label>الكمية المعيارية<input inputMode="decimal" value={row[5]??''} disabled={disabled} onChange={e=>update(5,e.target.value)} placeholder="الكمية"/></label>
 <label>الوحدة<input list={'mfr-units-'+index} value={row[6]||''} disabled={disabled} onChange={e=>update(6,e.target.value)}/><datalist id={'mfr-units-'+index}>{[...new Set([...reviewMaterialsUnits(selected),child?.output_unit,'جرام','كيلو','حبة','لتر','علبة','كيس','نفر','دبة'].filter(Boolean))].map(u=><option key={u} value={u}/>)}</datalist></label>
 <label>القسم المسؤول<select value={row[7]||form.department} disabled={disabled} onChange={e=>update(7,e.target.value)}>{[...new Set([...departments,row[7]].filter(Boolean))].map(d=><option key={d}>{d}</option>)}</select></label></div>
 {selected?.large_unit&&Number(selected.conversion_factor)>0&&<small className="mfr-note">1 {selected.large_unit} = {num(selected.conversion_factor)} {catalogUnit(selected)}. عند التأكيد تُحفظ الكمية بوحدة الدليل.</small>}
 <div className="mfr-material-actions"><button type="button" className="soft" disabled={disabled} onClick={onConfirm}><Check size={16}/> {Number(row[5])===0?'تأكيد الصفر':'تأكيد المادة'}</button>{!raw&&child&&<button type="button" className="soft" disabled={disabled} onClick={()=>onReviewChild(child)}>مراجعة نموذج الخلطة</button>}<button type="button" className="soft" disabled={disabled} onClick={onExclude}>استبعاد / صفر</button>{!source&&<button type="button" className="soft" disabled={disabled} onClick={onRemove}>حذف السطر</button>}</div></article>
}
export default function ManufacturingFormReview({department,profile}){
 const [search,SearchText]=useState(''),[dept,Dept]=useState(department||'all'),[onlyReview,OnlyReview]=useState(true),[records,Records]=useState([]),[items,Items]=useState([]),[recipeRows,RecipeRows]=useState([]),[draft,Draft]=useState(null),[version,Version]=useState(0),[onlyRows,OnlyRows]=useState(true),[loading,Loading]=useState(true),[loaded,Loaded]=useState(false),[saving,Saving]=useState(false),[error,ErrorText]=useState(''),[notice,Notice]=useState(''),[dirty,Dirty]=useState(false),[creating,Creating]=useState(false),[newName,NewName]=useState(''),[newDept,NewDept]=useState(department||departments[0]),[newUnit,NewUnit]=useState(''),[newBatch,NewBatch]=useState(false);
 const live=useRef(true);useEffect(()=>{live.current=true;return()=>{live.current=false}},[]);
 async function load(){Loading(true);Loaded(false);ErrorText('');try{
  const [rr,ii,pr]=await Promise.all([fetchAll(()=>supabase.from('manufacturing_form_reviews').select(reviewFields).eq('branch_id',profile.branch_id).order('form_key')),fetchAll(()=>supabase.from('inventory_items').select('id,item_code,name,unit,small_unit,large_unit,conversion_factor,warehouse_issue_unit').eq('branch_id',profile.branch_id).eq('is_active',true).order('name')),fetchAll(()=>supabase.from('manufacturing_recipes').select('department,product_name,output_unit').eq('branch_id',profile.branch_id).eq('is_active',true).order('id'))]);
  if(live.current){Records(rr);Items(ii.filter(i=>i.item_code));RecipeRows(pr);Loaded(true);}
 }catch(e){if(live.current)ErrorText(e.message||'تعذر تحميل المراجعة ودليل المواد')}finally{if(live.current)Loading(false)}}
 useEffect(()=>{load()},[profile.branch_id]);
 useEffect(()=>{
  let active=true;
  const refresh=()=>fetchAll(()=>supabase.from('manufacturing_form_reviews').select(reviewFields).eq('branch_id',profile.branch_id).order('form_key')).then(rr=>{if(active)Records(rr)}).catch(()=>{});
  window.addEventListener('romansiah:manufacturing-forms-changed',refresh);
  return()=>{active=false;window.removeEventListener('romansiah:manufacturing-forms-changed',refresh)};
 },[profile.branch_id]);
 const savedByKey=new Map(records.map(r=>[r.form_key,r]));
 // Prefer the latest DB approval for this screen even before the global refresh completes.
 const available=manufacturingForms;
 const allForms=useMemo(()=>{
  const map=new Map(available.map(f=>[f.file,f])),known=new Set(available.filter(f=>!f.duplicate).map(reviewFormIdentity));
  for(const t of reviewBlendTemplates)if(!known.has(reviewFormIdentity(t)))map.set(t.file,t);
  for(const r of recipeRows){const d=departmentReportName(r.department);if(importedFormRecipe(d,r.product_name)||known.has(reviewFormIdentity({department:d,product_name:r.product_name})))continue;const t=newReviewTemplate(d,r.product_name,r.output_unit);if(!map.has(t.file))map.set(t.file,t);}
  for(const r of records)if(!map.has(r.form_key)&&r.draft)map.set(r.form_key,r.draft);
  return [...map.values()];
 },[available,recipeRows,records]);
 const modelRows=allForms.filter(f=>!f.duplicate),visible=modelRows.filter(f=>(dept==='all'||f.department===dept)&&formKey(f.product_name+' '+f.file).includes(formKey(search))&&(!onlyReview||reviewIssueCount(savedByKey.get(f.file)?.draft||f,available)>0||!savedByKey.get(f.file)?.approved&&f.file.startsWith('review:')||hasDraft(f.file)));
 function hasDraft(file){const rec=savedByKey.get(file);return !!rec&&JSON.stringify(rec.draft)!==JSON.stringify(rec.approved)}
 function open(f){if(dirty&&!window.confirm('لديك تعديلات غير محفوظة. هل تريد تركها؟'))return;const rec=savedByKey.get(f.file);Draft(reviewCopy(rec?.draft||f));Version(rec?.version||0);OnlyRows(reviewIssueCount(rec?.draft||f,available)>0);Dirty(false);ErrorText('');Notice('');Creating(false);Dept(f.department)}
 function close(){if(dirty&&!window.confirm('هل تريد ترك التعديلات غير المحفوظة؟'))return;Draft(null);Dirty(false);ErrorText('');Notice('')}
 function editDraft(patch){Draft(old=>({...old,...patch}));Dirty(true);Notice('')}
 function setRow(i,row){Draft(old=>({...old,rows:old.rows.map((r,j)=>j===i?row:r)}));Dirty(true);ErrorText('');Notice('')}
 function confirm(i){const result=confirmReviewMaterial(draft.rows[i],items,available);if(result.error){ErrorText(result.error);return;}if(Number(result.row[5])===0&&!window.confirm('تأكيد أن هذه المادة لا تدخل في الاستهلاك النظري؟'))return;setRow(i,result.row);Notice('تم تأكيد المادة داخل المسودة')}
 async function save(approve){
  if(!loaded||!draft||saving||!profile?.id)return;
  ErrorText('');Notice('');const prepared=approve?reviewApproval(draft,available):{model:reviewCopy(draft),errors:[]};
  if(approve){
   const codes=new Set(items.map(i=>String(i.item_code)));
   for(const r of prepared.model.rows)if(r[10]==='raw'&&Number(r[5])>0&&r[8]&&!codes.has(String(r[8])))prepared.errors.push('المادة '+r[4]+' غير مرتبطة بصنف فعّال في دليل المواد؛ أعد اختيارها');
  }
  if(prepared.errors.length){ErrorText(prepared.errors.join('؛ '));return}
  if(approve&&!window.confirm('اعتماد النموذج؟ سيُستخدم في حساب الاستهلاك النظري فوراً بدلاً من النسخة السابقة.'))return;
  Saving(true);try{
   const payload={draft:prepared.model,updated_by:profile.id,...(approve?{approved:prepared.model}:{})};
   const request=version?supabase.from('manufacturing_form_reviews').update(payload).eq('branch_id',profile.branch_id).eq('form_key',draft.file).eq('version',version):supabase.from('manufacturing_form_reviews').insert({...payload,branch_id:profile.branch_id,form_key:draft.file});
   const {data,error}=await request.select(reviewFields).single();
   if(error)throw new Error(error.code==='23505'||error.code==='PGRST116'?'عدّل مستخدم آخر هذا النموذج. انسخ التعديلات اللازمة ثم أعد تحميل الشاشة قبل الحفظ.':error.message);
   if(!live.current)return;
   Records(old=>[...old.filter(r=>r.form_key!==data.form_key),data]);Draft(reviewCopy(data.draft));Version(data.version);Dirty(false);
   Notice(approve?'تم اعتماد النموذج وحفظه. سيُحدّث الاستهلاك النظري تلقائياً.':'تم حفظ المسودة. لم تتغير المعايير المعتمدة.');
   window.dispatchEvent(new CustomEvent('romansiah:manufacturing-review-saved',{detail:{branchId:profile.branch_id}}));
  }catch(e){if(live.current)ErrorText(e.message||'تعذر حفظ النموذج')}finally{if(live.current)Saving(false)}
 }
 function create(){const name=newName.trim();if(!name||!newDept||!newUnit.trim()){ErrorText('أدخل اسم الصنف والقسم ووحدة الناتج');return}
  const existing=allForms.find(f=>!f.duplicate&&reviewFormIdentity(f)===reviewFormIdentity({department:newDept,product_name:name}));if(existing){open(existing);return}
  const f=newReviewTemplate(newDept,name,newUnit.trim(),newBatch);f.rows=[blankReviewMaterial(newDept)];open(f);Dirty(true);NewName('');NewUnit('');
 }
 const issueCount=draft?reviewIssueCount(draft,available):0;
 const nestedReview=draft?importedFormRecipe(draft.department,draft.product_name)?.form_review||[]:[];
 return <section className="stocktake-list mfr-review" dir="rtl">
 <div className="stocktake-form-head"><div><h2>مراجعة واعتماد نماذج التصنيع</h2><p>عدّل النموذج، أكّد مواده، ثم احفظ مسودة أو اعتمدها للاستهلاك النظري. النسخ الأصلية محفوظة.</p></div><button type="button" className="soft" disabled={loading||saving} onClick={()=>{if(dirty&&!window.confirm('هل تريد ترك التعديلات قبل التحديث؟'))return;Draft(null);Dirty(false);load()}}><RefreshCw size={16}/> تحديث</button></div>
 {error&&<p className="alert mfr-message" role="alert">{error}</p>}{notice&&<p className="mfr-success mfr-message" role="status">{notice}</p>}
 {loading?<p>جارٍ تحميل النماذج ودليل المواد…</p>:!loaded?<p>أعد تحميل دليل المواد والنماذج قبل المراجعة.</p>:draft?<div className="mfr-editor">
 <div className="mfr-editor-header"><button type="button" className="soft" onClick={close} disabled={saving}><ChevronRight size={18}/> النماذج</button><div><h3>{draft.product_name}</h3><small>{draft.department} · {draft.file.startsWith('review:')?'نموذج مضاف':draft.file}</small></div><span className={'mfr-status '+(issueCount?'pending':'ok')}>{issueCount?issueCount+' ملاحظات محلية':'جاهز للاعتماد'}</span></div>
 {nestedReview.length>issueCount&&<p className="mfr-note">قد توجد ملاحظات في المكونات التابعة لهذا النموذج. راجع نماذج الخلطات المرتبطة لاستكمالها.</p>}
 {savedByKey.get(draft.file)?.approved_at&&<p className="mfr-note">آخر اعتماد: {new Date(savedByKey.get(draft.file).approved_at).toLocaleString('ar-YE')} {dirty||hasDraft(draft.file)?' · لديك مسودة غير معتمدة':''}</p>}
 <div className="mfr-fields"><label>كمية الناتج الفعلي<input inputMode="decimal" value={draft.output_quantity??''} onChange={e=>editDraft({output_quantity:e.target.value})} disabled={saving}/></label><label>وحدة الناتج<input value={draft.output_unit||''} onChange={e=>editDraft({output_unit:e.target.value})} disabled={saving}/></label><label className="mfr-check"><input type="checkbox" checked={!!draft.batch} disabled={saving||!draft.file.startsWith('review:')} onChange={e=>editDraft({batch:e.target.checked})}/> إنتاج وسيط / خلطة</label></div>
 <div className="mfr-toolbar"><label><input type="checkbox" checked={onlyRows} onChange={e=>OnlyRows(e.target.checked)}/> عرض المواد التي تحتاج مراجعة فقط</label><button type="button" className="soft" disabled={saving} onClick={()=>{editDraft({rows:[...draft.rows,blankReviewMaterial(draft.department)]});OnlyRows(false)}}><Plus size={16}/> إضافة مادة</button></div>
 {draft.rows.map((r,i)=>(!onlyRows||effectiveFormRowReason(r,available)||r[5]==null)&&<MaterialEditor key={i} row={r} index={i} form={draft} items={items} available={available} options={allForms} disabled={saving} onChange={row=>setRow(i,row)} onConfirm={()=>confirm(i)} onReviewChild={open} onExclude={()=>{if(window.confirm('تأكيد استبعاد المادة من الاستهلاك النظري بوضع الكمية صفر؟')){const next=[...r];next[5]=0;next[9]='';setRow(i,next)}}} onRemove={()=>{if(window.confirm('حذف المادة المضافة؟'))editDraft({rows:draft.rows.filter((_,j)=>i!==j)})}}/>)}
 {!draft.rows.length&&<p>أضف مواد النموذج وكمياتها قبل الاعتماد.</p>}
 {onlyRows&&draft.rows.length>0&&!draft.rows.some(r=>effectiveFormRowReason(r,available)||r[5]==null)&&<p className="mfr-success">لا توجد ملاحظات محلية متبقية. يمكنك عرض جميع المواد أو الاعتماد.</p>}
 <div className="mfr-save"><button type="button" className="soft" disabled={saving} onClick={()=>save(false)}><Save size={17}/> حفظ مسودة</button><button type="button" className="primary" disabled={saving} onClick={()=>save(true)}><Check size={18}/> {saving?'جارٍ الحفظ…':'اعتماد النموذج'}</button></div>
 </div>:<>
 <div className="mfr-summary"><div><b>{modelRows.length}</b><span>النماذج والأصناف</span></div><div><b>{modelRows.filter(f=>reviewIssueCount(savedByKey.get(f.file)?.draft||f,available)>0||hasDraft(f.file)).length}</b><span>تحتاج مراجعة</span></div><div><b>{records.filter(r=>r.approved).length}</b><span>اعتماد بعد المراجعة</span></div></div>
 <div className="stocktake-filters"><label>القسم<select value={dept} onChange={e=>Dept(e.target.value)}><option value="all">كل الأقسام</option>{departments.map(d=><option key={d}>{d}</option>)}</select></label><label>بحث عن النموذج<input value={search} onChange={e=>SearchText(e.target.value)} placeholder="اسم الصنف"/></label><label><input type="checkbox" checked={onlyReview} onChange={e=>OnlyReview(e.target.checked)}/> يحتاج مراجعة فقط</label><button type="button" className="soft" onClick={()=>Creating(!creating)}><Plus size={16}/> نموذج جديد</button></div>
 {creating&&<div className="mfr-new mfr-fields"><label>اسم الصنف أو الخلطة<input value={newName} onChange={e=>NewName(e.target.value)}/></label><label>القسم<select value={newDept} onChange={e=>NewDept(e.target.value)}>{departments.map(d=><option key={d}>{d}</option>)}</select></label><label>وحدة الناتج<input value={newUnit} onChange={e=>NewUnit(e.target.value)} placeholder="حبة، نفر، جرام…"/></label><label className="mfr-check"><input type="checkbox" checked={newBatch} onChange={e=>NewBatch(e.target.checked)}/> خلطة / إنتاج وسيط</label><button className="primary" type="button" onClick={create}>فتح النموذج</button></div>}
 <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>الصنف</th><th>القسم</th><th>الناتج</th><th>حالة المراجعة</th><th></th></tr></thead><tbody>{visible.map(f=>{const rec=savedByKey.get(f.file),shown=rec?.draft||f,count=reviewIssueCount(shown,available);return <tr key={f.file}><td><b>{f.product_name}</b>{f.batch&&<small className="mfr-note"> · خلطة</small>}</td><td>{f.department}</td><td>{num(shown.output_quantity)} {shown.output_unit}</td><td><span className={'mfr-status '+(count||hasDraft(f.file)?'pending':'ok')}>{count?count+' ملاحظات':hasDraft(f.file)?'مسودة':rec?.approved?'معتمد':'من النموذج'}</span></td><td><button type="button" className="soft" onClick={()=>open(f)}>مراجعة وتعديل</button></td></tr>})}</tbody></table>{!visible.length&&<p>لا توجد نماذج مطابقة لهذا الفلتر.</p>}</div></>}
 </section>
}
