import {servingProductKey} from './sales-portion.js';
import {departmentReportName} from './manufacturing-departments.js';
const key=s=>String(s??'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/\s+/g,' ').trim();
const posKey=(date,dept,product)=>[date,key(departmentReportName(dept)),key(product)].join('¦');
export function buildPackagingSalesIndex(rows=[]){
 const index=new Map();
 for(const r of rows){
  if(!r.mapped_department||!r.mapped_product||r.mapped_quantity==null)continue;
  const k=posKey(r.sale_date,r.mapped_department,r.mapped_product),v=index.get(k)||{mapped:0,actual:0};
  v.mapped+=Number(r.mapped_quantity)||0;v.actual+=Number(r.actual_quantity)||0;index.set(k,v);
 }
 return index;
}
export function packagingForSale(sale,index=new Map()){
 if(sale.source_kind==='remaining')return [];
 const dept=key(departmentReportName(sale.department)),product=servingProductKey(sale.product_name);
 const pos=index.get(posKey(sale.sale_date,sale.department,sale.product_name));
 // Manual legacy quantities are base portions; actual counts are available for imported sales.
 const q=Number(sale.quantity)||0, count=sale.source_kind==='manual'&&pos&&Math.abs(pos.mapped-q)<0.00001?pos.actual:Math.ceil(Math.max(0,q)-1e-9);
 if(!(count>0))return [];
 const pack=(material_name,unit)=>({department:'الكاونتر',material_name,unit,quantity:count});
 if((['المضغوط','الرز الابيض'].includes(dept)||dept==='الشوايه'&&product.includes(' مع رز'))&&/(^| )رز( |$)/.test(product))return [pack('صحون سفري','حبة')];
 if(dept!=='المشكلات والملوخيه')return [];
 const result=[];
 if(product.includes('مشكل فرن'))result.push(pack('صحون سفري','حبة'));
 if(product==='مشكل'||product.includes('مشكل عادي')||product.includes('ملوخيه'))result.push(pack('علب ملوخيه','علبة'));
 return result;
}
