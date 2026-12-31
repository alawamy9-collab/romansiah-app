import {applyServingContainerRule,servingHalfProductName} from './serving-containers.js';
import {fuelHalfProductName,fuelRecipeIdentity,deriveFuelHalfRecipe,applyFuelEggRule,isForbiddenFuelHalf} from './fuel-portions.js';
import {mergeFormRecipes,formIncomingMaterials,importedFormRecipes,canonicalFormMaterial,formKey,isBatchFormProduct,modelRecipeCatalog} from './manufacturing-form-catalog.js';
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
// Standards come exclusively from the approved manufacturing models.
export const hotDrinksSales=()=>importedFormRecipes.filter(r=>r.department===hotDrinksAliases[0]);
export function canonicalHotDrinksMaterial(department,name,unit){
 if(!isHotDrinksDepartment(department))return {name,unit};
 const key=catalogKey(name).replace(/ة/g,'ه').replace(/^(?:ال)(?=سكر|شاي|حليب|زنجبيل|بن|غاز)/,'');
 const aliases={'الشاهي':'شاي','شاهي':'شاي','قلص سفري':'قلاصات عادي سفري','قلص كرتوني':'قلاصات سفري كرتوني','قلاصات كرتوني':'قلاصات سفري كرتوني','بن صافي':'بن مطحون','البن':'بن مطحون','بن':'بن مطحون','الزنجبيل':'زنجبيل مطحون','زنجبيل':'زنجبيل مطحون'};
 const canonicalKey=aliases[key]||key;
 const row=hotDrinksItems.find(([n])=>catalogKey(n).replace(/ة/g,'ه').replace(/^(?:ال)(?=سكر|شاي|حليب|زنجبيل|بن|غاز)/,'')===canonicalKey);
 if(!row)return {name,unit};
 const [canonical,expectedUnit]=row;
 const u=catalogKey(unit).replace(/ة/g,'ه');
 const compatible=expectedUnit==='حبة'?['حبه','عدد','حبات','قطعه',''].includes(u):expectedUnit==='علبة'?['علبه','علب',''].includes(u):expectedUnit==='لتر'?['لتر','لترات',''].includes(u):['جرام','غرام','جم','g',''].includes(u);
 return {name:canonical,unit:compatible?expectedUnit:unit};
}
// Chicken sales always use the whole bird as the underlying approved recipe.
export function chickenBaseProduct(department){
 const d=departmentReportName(department);
 return d==='الشوايه'?'دجاج شوايه':d==='المضغوط'?'دجاج مضغوط':'';
}
export function chickenPortionProduct(department,name){
 const base=chickenBaseProduct(department);if(!base)return null;
 const clean=s=>catalogKey(s).normalize('NFKC').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[()（）\[\]{}–—-]/g,' ').replace(/[\u200e\u200f]/g,'').replace(/\s+/g,' ').trim();
 // 'سادة' and 'بدون رز' explicitly describe the chicken-only recipe.
 const key=clean(name).replace(/(?:^| )(?:ساده|بدون رز|بدون ارز)(?= |$)/g,' ').replace(/\s+/g,' ').trim();
 const aliases=departmentReportName(department)==='الشوايه'?['دجاج','الدجاج','دجاج شوايه','دجاج الشوايه','الدجاج شوايه','الدجاج الشوايه','شوايه دجاج','شوايه الدجاج','دجاجه شوايه','دجاجه الشوايه','دجاج على الشوايه','شوايه','الشوايه']:['دجاج','الدجاج','دجاج مضغوط','دجاج المضغوط','الدجاج مضغوط','الدجاج المضغوط','دجاجه مضغوط','دجاجه المضغوط','مضغوط','المضغوط'];
 if(aliases.includes(key))return {name:base,factor:1};
 const portions=[['ربع',.25,['ربع','1/4']],['نصف',.5,['نصف','نص','1/2']],['ثلاثة أرباع',.75,['ثلاثه ارباع','ثلاث ارباع','3/4']],['',1,['كامل','كامله']]];
 for(const [label,factor,words] of portions)for(const word of words)for(const alias of aliases){
  if([word+' '+alias,word+' حبه '+alias,alias+' '+word,alias+' '+word+' حبه',alias+' حبه '+word].includes(key))return {name:label?label+' '+base:base,factor};
 }
 return null;
}
export function departmentProductName(department,name,unit){
 if(department==='المحروقات')return fuelHalfProductName(name,unit);
 const halfServing=servingHalfProductName(department,name,unit);if(halfServing)return halfServing;
 const key=catalogKey(name);
 const chicken=chickenPortionProduct(department,name);if(chicken)return chicken.name;
 if(isHotDrinksDepartment(department))return hotNames.find(x=>hotKey(x)===hotKey(name))||name;
 if(department==='المشكلات والملوخية'){
  const n=catalogKey(name).replace(/ة/g,'ه');
  if(n==='مشكل عادي')return 'مشكل';
  if(n==='مشكل فرن مع الملوخيه')return 'مشكل فرن مع ملوخية';
  if(n==='مشكل عادي مع الملوخيه')return 'مشكل عادي مع ملوخية';
 }
 if(department==='الشاورما'&&catalogKey(name)==='صحن شاورما')return 'شاورما';
 if(department==='المقبلات'){
  const n=key.replace(/ة/g,'ه').replace(/ نفر$/,'');
  if(n==='سحاوق جبن'||n==='سحاوق عادي')return n;
  if(['علبه زبادي صغير','زبادي صغير','زبادي'].includes(n))return 'علبه زبادي صغير';
 }
 if(department==='الخبز'&&['خبز عيش','خبز العيش','الخبز العيش','العيش','عيش','خبز','الخبز'].includes(key))return 'خبز عيش';
 if(isGrillDepartment(department)&&['دجاج شوايه','دجاج شواية','دجاج الشوايه','دجاج الشواية','شوايه دجاج','شواية دجاج','دجاج'].includes(key))return 'دجاج شوايه';
 return name;
}
export function departmentProductUnit(department,name,unit){
 const chicken=chickenPortionProduct(department,name);if(chicken)return ({1:'حبة',0.25:'ربع حبة',0.5:'نصف حبة',0.75:'ثلاثة أرباع حبة'})[chicken.factor];
 if(isHotDrinksDepartment(department)&&hotNames.includes(departmentProductName(department,name)))return HOT_DRINK_SALES_UNIT;
 return department==='الشاورما'&&catalogKey(name)==='شاورما'?'صحن':unit;
}
export function correctedDepartmentRecipes(recipes=[],department='',includeManualPortions=false){
 const map=new Map();
 for(const r of recipes){
  const name=departmentProductName(r.department,r.product_name,r.output_unit);
  const unit=departmentProductUnit(r.department,r.product_name,r.output_unit);
  const key=departmentReportName(r.department)+'¦'+formKey(name);
  const next={...r,department:departmentReportName(r.department),product_name:name,output_unit:unit};
  if(!map.has(key)||r.product_name===name)map.set(key,next);
 }
 // All previously stored ingredient quantities are discarded; only PDF-derived standards are applied.
 const mergedForms=mergeFormRecipes([...map.values()],departmentReportName(department));map.clear();
 for(const r of mergedForms){
  const name=departmentProductName(r.department,r.product_name,r.output_unit);
  if(r.department==='المحروقات'&&isForbiddenFuelHalf(name,r.output_unit))continue;
  const key=departmentReportName(r.department)+'¦'+catalogKey(name);
  const old=map.get(key);
  if(!old?.source_form||r.source_form)map.set(key,applyFuelEggRule(name===r.product_name?r:{...r,product_name:name}));
 }
 // Half portions for fuel sales must remain separate physical sale counts:
 // egg and serving packaging stay whole for each sold portion.
 if(!department||department==='المحروقات'){
  const fuel=[...map.values()].filter(r=>r.department==='المحروقات');
  const existing=new Map(fuel.map(r=>[fuelRecipeIdentity(r),r]));
  for(const base of fuel){
   const half=deriveFuelHalfRecipe(base);if(!half)continue;
   const old=existing.get(fuelRecipeIdentity(half));
   if(old?.source_form)continue;
   if(old)map.delete('المحروقات¦'+catalogKey(old.product_name));
   if(old)half.id=old.id;
   map.set('المحروقات¦'+catalogKey(half.product_name),half);
   existing.set(fuelRecipeIdentity(half),half);
  }
 }
 // Resale is inventory movement of the same item, not a manufacturing standard.
 if(!department||isColdDrinksDepartment(department))for(const r of coldDrinksSales)map.set(r.department+'¦'+catalogKey(r.product_name),{...r,missing_model:false,direct_sale:true});
 if(!department||department==='الكاونتر'){
 const materials=[{material_name:'زبادي صغير',standard_quantity:1,standard_unit:'حبة'}];
 map.set('الكاونتر¦زبادي صغير',{id:'counter-yogurt-sales-item',department:'الكاونتر',product_name:'زبادي صغير',output_quantity:1,output_unit:'حبة',is_active:true,direct_sale:true,materials,manufacturing_recipe_materials:materials});
 }
 if(!department||department==='الخبز') {
 const materials=[{material_name:'خبز عيش',standard_quantity:1,standard_unit:'كيس'}];
 map.set('الخبز¦خبز عيش',{id:'bread-sales-item',department:'الخبز',product_name:'خبز عيش',output_quantity:1,output_unit:'كيس',is_active:true,direct_sale:true,materials,manufacturing_recipe_materials:materials});
 }
 // A quarter chicken with rice is one rice serving + one quarter chicken.
 // Each larger combination is the equivalent number of quarter meals.
 if(!department||department==='المضغوط'||isGrillDepartment(department)){
  const deriveMeals=(dept,chicken,rice,riceDepartment,chickenName)=>{
   if(!chicken?.source_form||!rice?.source_form||!(Number(chicken.output_quantity)>0)||!(Number(rice.output_quantity)>0)||!(chicken.manufacturing_recipe_materials||chicken.materials||[]).length||!(rice.manufacturing_recipe_materials||rice.materials||[]).length)return;
   for(const [label,f] of [['ربع',.25],['نصف',.5],['ثلاثة أرباع',.75],['كامل',1]]){
    const product_name=label+' '+chickenName+' مع رز',key=dept+'¦'+product_name;
    const direct=map.get(dept+'¦كامل '+chickenName+' مع رز');
    const parts=direct?.source_form?[[direct,f,dept]]:[[chicken,f,dept],[rice,f*4,riceDepartment]];
    const materials=parts.flatMap(([r,q,material_department])=>(r.manufacturing_recipe_materials||r.materials||[]).map(m=>({...m,material_department:m.material_department||material_department,standard_quantity:Number(m.standard_quantity)*q/Number(r.output_quantity)})));
    map.set(key,{...(direct?.source_form?{source_form:direct.source_form,form_review:direct.form_review}:chicken.source_form&&rice.source_form?{source_form:chicken.source_form+' + '+rice.source_form,form_review:[...(chicken.form_review||[]),...(rice.form_review||[])]}:{}),id:map.get(key)?.id||'derived-chicken-rice-'+dept+'-'+f,department:dept,product_name,output_quantity:1,output_unit:'وجبة',is_active:true,materials,manufacturing_recipe_materials:materials});
   }
  };
  if(!department||department==='المضغوط')deriveMeals('المضغوط',map.get('المضغوط¦دجاج مضغوط'),map.get('المضغوط¦رز مضغوط'),'المضغوط','دجاج مضغوط');
  if(!department||isGrillDepartment(department))deriveMeals('الشوايه',map.get('الشوايه¦دجاج شوايه'),map.get('الرز الأبيض¦رز أبيض'),'الرز الأبيض','دجاج شوايه');
 }
 // Sales combinations inherit the approved ingredients, never invented quantities.
 if(!department||department==='المشكلات والملوخية'){
  const dept='المشكلات والملوخية';
  const base=map.get(dept+'¦مشكل'),green=[...map.values()].find(r=>r.department===dept&&['ملوخية','ملوخيه'].includes(r.product_name));
  const derive=(id,product_name,parts)=>{
   if(parts.some(([r])=>!r?.source_form||!(Number(r.output_quantity)>0)))return;
   const materials=parts.flatMap(([r,f])=>(r.manufacturing_recipe_materials||r.materials||[]).map(m=>({...m,standard_quantity:Number(m.standard_quantity)*f/Number(r.output_quantity)})));
   const key=dept+'¦'+product_name;
   if(!map.get(key)?.source_form)map.set(key,{source_form:parts.map(([r])=>r.source_form).join(' + '),form_review:parts.flatMap(([r])=>r.form_review||[]),id:'derived-mix-'+id,department:dept,product_name,output_quantity:1,output_unit:'نفر',is_active:true,materials,manufacturing_recipe_materials:materials});
  };
  derive('oven','مشكل فرن',[[base,1]]);
  derive('oven-green','مشكل فرن مع ملوخية',[[base,.5],[green,.5]]);
  derive('regular-green','مشكل عادي مع ملوخية',[[base,.5],[green,.5]]);
 }
 if(includeManualPortions){
  // Physical sale counts for manual entry; POS continues to use normalized base units.
  const addPortions=(dept,product,parts)=>{
   const base=map.get(dept+'¦'+product),source=base?.manufacturing_recipe_materials||base?.materials||[];
   if(!base?.source_form||!(Number(base.output_quantity)>0)||!source.length)return;
   for(const [label,unit,f] of parts){
    const product_name=label+' '+product,key=dept+'¦'+product_name;
    const materials=source.map(m=>({...m,standard_quantity:Number(m.standard_quantity)*f/Number(base.output_quantity)}));
    if(chickenBaseProduct(dept)===product||!map.get(key)?.source_form)map.set(key,{...(base.source_form?{source_form:base.source_form,form_review:base.form_review}:{}),id:'derived-manual-portion-'+key,department:dept,product_name,output_quantity:1,output_unit:unit,is_active:true,materials,manufacturing_recipe_materials:materials});
   }
  };
  for(const [dept,product] of [['المضغوط','رز مضغوط'],['الرز الأبيض','رز أبيض'],...['مشكل','مشكل فرن','ملوخية','مشكل عادي مع ملوخية','مشكل فرن مع ملوخية'].map(p=>['المشكلات والملوخية',p])])if(!department||department===dept)addPortions(dept,product,[['نصف نفر','نصف نفر',.5]]);
  for(const [dept,product] of [['المضغوط','دجاج مضغوط'],['الشوايه','دجاج شوايه']])if(!department||departmentReportName(department)===dept)addPortions(dept,product,[['ربع','ربع حبة',.25],['نصف','نصف حبة',.5],['ثلاثة أرباع','ثلاثة أرباع حبة',.75]]);
  if(!department||department==='الخبز'){
   const materials=[{material_name:'خبز عيش',standard_quantity:1,standard_unit:'حبة'}];
   map.set('الخبز¦حبة خبز عيش',{id:'derived-bread-piece-sale',direct_sale:true,department:'الخبز',product_name:'حبة خبز عيش',output_quantity:1,output_unit:'حبة',is_active:true,materials,manufacturing_recipe_materials:materials});
  }
 }
 return [...map.values()].map(applyServingContainerRule);
}
export function correctedIncomingMaterials(department,materials=[]){
 if(isHotDrinksDepartment(department))materials=materials.filter(m=>!['حليب ممتاز صغير'].includes(m.item_name));
 const map=new Map();
 const owner=departmentReportName(department);
 const sourceMaterials=formIncomingMaterials(owner),owned=new Set(sourceMaterials.map(m=>formKey(m.item_name)));
 const foreign=new Set(modelRecipeCatalog.filter(r=>r.department===owner).flatMap(r=>r.materials.filter(m=>m.material_department&&m.material_department!==owner).map(m=>formKey(m.material_name))));
 for(const m of materials){
  const mapped=canonicalFormMaterial(m.item_name,m.unit,1);
  // Where source forms exist, use the approved material identity rather than legacy OCR/historical names.
  // Preserve the separately agreed hot-drinks health cups and falafel takeaway containers.
  const explicitlyAdded=(isHotDrinksDepartment(department)&&catalogKey(m.item_name)==='علب صحه')||(departmentReportName(department)==='الفلافل'&&catalogKey(m.item_name)==='صحون سفري شبس');
  if(sourceMaterials.length&&!owned.has(formKey(mapped.name))&&!explicitlyAdded)continue;
  if(sourceMaterials.length&&owned.has(formKey(mapped.name)))continue;
  if(foreign.has(formKey(m.item_name))&&!owned.has(formKey(m.item_name)))continue;
  if(departmentReportName(department)==='البروست'&&catalogKey(m.item_name)==='خبز عيش')continue;
  if(departmentReportName(department)==='الشاورما'&&isArabicBread(m.item_name))continue;
  const c=canonicalGrillMaterial(department,m.item_name,m.unit);
  map.set(c.name,{item_name:c.name,unit:c.unit});
 }
 for(const m of formIncomingMaterials(departmentReportName(department)))map.set(m.item_name,m);
 if(isHotDrinksDepartment(department))map.set('علب صحه',{item_name:'علب صحه',unit:'علبة'});
 if(departmentReportName(department)==='الفلافل')map.set('صحون سفري شبس',{item_name:'صحون سفري شبس',unit:'حبة'});
 if(departmentReportName(department)==='الطعميه')map.set('صحون سفري شبس',{item_name:'صحون سفري شبس',unit:'حبة'});
 if(department==='المقبلات')map.set('الجبن المالح',{item_name:'الجبن المالح',unit:'جرام'});
 if(isGrillDepartment(department))map.set('دجاج',{item_name:'دجاج',unit:'حبة'});
 return [...map.values()];
}

