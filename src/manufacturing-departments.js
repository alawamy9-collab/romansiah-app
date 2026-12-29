// Stable display names and backwards-compatible stored department aliases.
export const ADDONS_DEPARTMENT='الإضافات والنكهات';
export const COLD_DRINKS_DEPARTMENT='المشروبات البارده';
const addonAliases=[ADDONS_DEPARTMENT,'النكهات والإضافات','الاضافات والنكهات','النكهات والاضافات'];
const coldAliases=[COLD_DRINKS_DEPARTMENT,'المشروبات الباردة','المشروبات البراده','المشروبات البرادة'];
const grillAliases=['الشوايه','الشواية'];
const hotDrinksAliases=['المشروبات الساخنه','المشروبات الساخنة'];
export const isGrillDepartment=d=>grillAliases.includes(String(d||'').trim());
export const isHotDrinksDepartment=d=>hotDrinksAliases.includes(String(d||'').trim());
const taamiyaAliases=['إنتاج الطعمية','الطعميه','الطعمية'];
export const isAddonsDepartment=d=>addonAliases.includes(String(d||'').trim());
export const isColdDrinksDepartment=d=>coldAliases.includes(String(d||'').trim());
export function departmentReportName(d){
 const name=String(d||'').trim();
 if(isAddonsDepartment(name))return ADDONS_DEPARTMENT;
 if(isColdDrinksDepartment(name))return COLD_DRINKS_DEPARTMENT;
 if(isGrillDepartment(name))return grillAliases[0];
 if(isHotDrinksDepartment(name))return hotDrinksAliases[0];
 if(taamiyaAliases.includes(name))return 'الطعميه';
 return name;
}
export function departmentNames(d){
 if(isAddonsDepartment(d))return addonAliases;
 if(isColdDrinksDepartment(d))return coldAliases;
 if(isGrillDepartment(d))return grillAliases;
 if(isHotDrinksDepartment(d))return hotDrinksAliases;
 if(taamiyaAliases.includes(d))return taamiyaAliases;
 return [d];
}
export function departmentStorageName(d){
 if(isAddonsDepartment(d))return 'النكهات والإضافات';
 if(isColdDrinksDepartment(d))return COLD_DRINKS_DEPARTMENT;
 if(isGrillDepartment(d))return grillAliases[0];
 if(isHotDrinksDepartment(d))return hotDrinksAliases[0];
 if(taamiyaAliases.includes(d))return taamiyaAliases[0];
 return d;
}
export const flavorAddonSales=[['نفر ثوم','نفر'],['نص نفر ثوم','نص نفر'],['علبه ثوم','علبة'],['نفر شبس ابو 200','نفر'],['نفر صوص','نفر'],['نص نفر صوص','نص نفر'],['علبه صوص','علبة'],['نفر شيبس ابو 300','نفر'],['نفر شبس ابو500','نفر'],['بيض (حبة)','حبة'],['جبنه (حبة)','حبة'],['تونه صغير (حبة)','حبة'],['تونه كبير (حبة)','حبة']].map(([product_name,output_unit],i)=>({id:'flavor-addon-'+i,department:ADDONS_DEPARTMENT,product_name,output_quantity:1,output_unit,is_active:true,materials:[],manufacturing_recipe_materials:[]}));
export const coldDrinksItems=[['ماء صنعاء وسط *20','حبه'],['بيبسي طويل كنزا *30','حبه'],['بيبسي ون سي ابو زياده','حبه']];
export const coldDrinksSales=coldDrinksItems.map(([product_name,output_unit],i)=>({id:'cold-drink-'+i,department:COLD_DRINKS_DEPARTMENT,product_name,output_quantity:1,output_unit,is_active:true,materials:[{material_name:product_name,standard_quantity:1,standard_unit:output_unit}],manufacturing_recipe_materials:[{material_name:product_name,standard_quantity:1,standard_unit:output_unit}]}));
export function isFalafelTransferredMaterial(name){return ['خبز عيش','الخبز العربي','الطعمية'].includes(String(name||'').trim())}

// One takeaway plate is consumed for chips size 300 or 500 only.
export function isChipsTakeawaySale(name){
 const n=String(name||'').replace(/[\u0640\u064B-\u065F]/g,'').replace(/[أإآ]/g,'ا').replace(/[٠-٩]/g,x=>'٠١٢٣٤٥٦٧٨٩'.indexOf(x)).replace(/\s+/g,' ');
 return /ش(?:ي)?بس\s*ابو\s*(?:300|500)(?!\d)/.test(n);
}

// Catalog corrections apply across entry and reports without changing previously saved records.
const catalogKey=value=>String(value||'').replace(/[\u0640\u064B-\u065F\u0670]/g,'').replace(/\s+/g,' ').trim();
export const isArabicBread=name=>['الخبز العربي','خبز عربي','خبز العربي'].includes(catalogKey(name));
export function isGrillChickenMaterial(name){return ['دجاج','الدجاج','حبة دجاج','حبه دجاج','دجاج حبة','دجاج حبه'].includes(catalogKey(name))}
export function canonicalGrillMaterial(department,name,unit){
 if(isGrillDepartment(department)&&isGrillChickenMaterial(name)){
  return {name:'دجاج',unit:['حبة','حبه','حبات','عدد','قطعة','قطعه',''].includes(catalogKey(unit))?'حبة':unit};
 }
 return {name,unit};
}
export const hotDrinksItems=[['سكر','جرام'],['شاي','جرام'],['حليب ممتاز صغير','علبة'],['زنجبيل مطحون','جرام'],['بن مطحون','جرام'],['قلاصات عادي سفري','حبة'],['قلاصات سفري كرتوني','حبة'],['علب صحه','علبة'],['الغاز','لتر']];
export const HOT_DRINK_SALES_UNIT='قلص';
const hotNames=['شاي أحمر','شاي حليب','بن صافي','بن بالحليب','زنجبيل'];
const hotKey=name=>catalogKey(name).replace(/[أإآ]/g,'ا');
export const hotDrinksSales=hotNames.map((product_name,i)=>({id:'hot-drink-standard-'+i,department:hotDrinksAliases[0],product_name,output_quantity:1,output_unit:HOT_DRINK_SALES_UNIT,is_active:true,materials:[],manufacturing_recipe_materials:[]}));
export function departmentProductName(department,name){
 const key=catalogKey(name);
 if(isHotDrinksDepartment(department))return hotNames.find(x=>hotKey(x)===hotKey(name))||name;
 if(isGrillDepartment(department)&&['دجاج شوايه','دجاج شواية','دجاج الشوايه','دجاج الشواية','شوايه دجاج','شواية دجاج','دجاج'].includes(key))return 'دجاج شوايه';
 return name;
}
export function departmentProductUnit(department,name,unit){
 if(isHotDrinksDepartment(department)&&hotNames.includes(departmentProductName(department,name)))return HOT_DRINK_SALES_UNIT;
 return department==='الشاورما'&&catalogKey(name)==='شاورما'?'صحن':unit;
}
const grillChickenStandard={id:'grill-chicken-standard',department:'الشوايه',product_name:'دجاج شوايه',output_quantity:1,output_unit:'حبة',is_active:true,materials:[{material_name:'دجاج',standard_quantity:1,standard_unit:'حبة',is_yield_basis:true}],manufacturing_recipe_materials:[{material_name:'دجاج',standard_quantity:1,standard_unit:'حبة',is_yield_basis:true}]};
export function correctedDepartmentRecipes(recipes=[],department=''){
 const map=new Map();
 for(const r of recipes){
  const name=departmentProductName(r.department,r.product_name);
  const unit=departmentProductUnit(r.department,r.product_name,r.output_unit);
  const key=departmentReportName(r.department)+'¦'+catalogKey(name);
  const next={...r,product_name:name,output_unit:unit};
  if(!map.has(key)||r.product_name===name)map.set(key,next);
 }
 if(!department||isGrillDepartment(department)){
  const key='الشوايه¦دجاج شوايه';
  if(!map.has(key))map.set(key,grillChickenStandard);
 }
 if(!department||isHotDrinksDepartment(department)){
  for(const r of hotDrinksSales){
   const key=hotDrinksAliases[0]+'¦'+catalogKey(r.product_name);
   if(!map.has(key))map.set(key,r);
  }
 }
 return [...map.values()];
}
export function correctedIncomingMaterials(department,materials=[]){
 if(isHotDrinksDepartment(department))return hotDrinksItems.map(([item_name,unit])=>({item_name,unit}));
 const map=new Map();
 for(const m of materials){
  if(department!=='الخبز'&&isArabicBread(m.item_name))continue;
  const c=canonicalGrillMaterial(department,m.item_name,m.unit);
  map.set(c.name,{item_name:c.name,unit:c.unit});
 }
 if(isGrillDepartment(department))map.set('دجاج',{item_name:'دجاج',unit:'حبة'});
 return [...map.values()];
}
