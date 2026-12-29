// Stable display names and backwards-compatible stored department aliases.
export const ADDONS_DEPARTMENT='الإضافات والنكهات';
export const COLD_DRINKS_DEPARTMENT='المشروبات البارده';
const addonAliases=[ADDONS_DEPARTMENT,'النكهات والإضافات','الاضافات والنكهات','النكهات والاضافات'];
const coldAliases=[COLD_DRINKS_DEPARTMENT,'المشروبات الباردة','المشروبات البراده','المشروبات البرادة'];
const taamiyaAliases=['إنتاج الطعمية','الطعميه','الطعمية'];
export const isAddonsDepartment=d=>addonAliases.includes(String(d||'').trim());
export const isColdDrinksDepartment=d=>coldAliases.includes(String(d||'').trim());
export function departmentReportName(d){
 const name=String(d||'').trim();
 if(isAddonsDepartment(name))return ADDONS_DEPARTMENT;
 if(isColdDrinksDepartment(name))return COLD_DRINKS_DEPARTMENT;
 if(taamiyaAliases.includes(name))return 'الطعميه';
 return name;
}
export function departmentNames(d){
 if(isAddonsDepartment(d))return addonAliases;
 if(isColdDrinksDepartment(d))return coldAliases;
 if(taamiyaAliases.includes(d))return taamiyaAliases;
 return [d];
}
export function departmentStorageName(d){
 if(isAddonsDepartment(d))return 'النكهات والإضافات';
 if(isColdDrinksDepartment(d))return COLD_DRINKS_DEPARTMENT;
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
