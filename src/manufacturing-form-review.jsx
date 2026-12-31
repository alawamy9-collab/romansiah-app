import React,{useState} from 'react';
import {manufacturingForms,formKey} from './manufacturing-form-catalog.js';
const num=n=>n==null?'غير محدد':Number(n).toLocaleString('en-US',{maximumFractionDigits:6});
export default function ManufacturingFormReview({department}){
 const [search,Search]=useState(''),[onlyReview,OnlyReview]=useState(false),[expanded,Expanded]=useState('');
 const rows=manufacturingForms.filter(f=>(!department||f.department===department)&&formKey(f.product_name+' '+f.file).includes(formKey(search))&&(!onlyReview||!f.output_quantity||f.rows.some(r=>r[9])));
 if(!rows.length&&!search&&!onlyReview)return null;
 return <section className="stocktake-list" dir="rtl">
  <div className="stocktake-form-head"><div><h2>نماذج التصنيع المعتمدة</h2><p>المصدر الوحيد للمعايير — الكميات مأخوذة من الكميات المطبوعة، مع ربط المادة بقسم الصرف ودليل المخزون. القيم التي تحتاج مراجعة مستبعدة من الاستهلاك النظري مؤقتاً.</p></div></div>
  <div className="stocktake-filters"><label>بحث عن النموذج<input value={search} onChange={e=>Search(e.target.value)} placeholder="اسم الصنف"/></label><label><input type="checkbox" checked={onlyReview} onChange={e=>OnlyReview(e.target.checked)}/> يحتاج مراجعة فقط</label></div>
  <div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>الصنف</th><th>الناتج</th><th>المواد</th><th>المراجعة</th><th></th></tr></thead><tbody>{rows.map(f=><React.Fragment key={f.file}><tr><td>{f.product_name}{f.duplicate?' (نسخة مرجعية مكررة)':f.batch?' (إنتاج وسيط)':''}</td><td>{num(f.output_quantity)} {f.output_unit}</td><td>{f.rows.length}</td><td>{f.rows.filter(r=>r[9]).length||(!f.output_quantity?'الناتج مطلوب':'—')}</td><td><button className="soft" onClick={()=>Expanded(expanded===f.file?'':f.file)}>{expanded===f.file?'إغلاق':'عرض النموذج'}</button></td></tr>{expanded===f.file&&<tr><td colSpan="5"><p>{f.file}</p>{f.batch&&f.output_unit==='جرام'&&f.output_quantity&&<p>الناتج النظري هو مجموع أوزان المكونات الجافة دون فاقد؛ يُراجع قبل اعتماد الإنتاج الفعلي.</p>}<div className="stocktake-table-wrap"><table className="stocktake-table"><thead><tr><th>المادة</th><th>الكمية الأصلية</th><th>القسم المسؤول</th><th>الربط</th><th>حالة المعيار</th></tr></thead><tbody>{f.rows.map((r,i)=><tr key={i}><td>{r[0]}</td><td>{num(r[1])} {r[2]}</td><td>{r[7]}</td><td>{r[8]||(r[10]==='intermediate'?'منتج وسيط':'ربط بالاسم')} — {r[4]}</td><td>{r[9]||num(r[5])+' '+r[6]}</td></tr>)}</tbody></table></div></td></tr>}</React.Fragment>)}</tbody></table></div>
  {department==='البروست'&&<p className="alert">خلطة الثوم وخلطة الصوص: يوجد نموذج مصور بخط اليد؛ يلزم تأكيد المكونات والناتج قبل تفعيل تحويلهما إلى المواد الأولية.</p>}
  {department==='الطعميه'&&<p className="alert">ناتج خلطة الشبس غير مذكور في النموذج؛ يلزم اعتماد وزن الناتج بعد التحضير.</p>}
 </section>
}
