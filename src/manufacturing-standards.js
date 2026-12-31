import {importedFormRecipes,importedFormRecipe,formIncomingMaterials} from './manufacturing-form-catalog.js';
// Approved restaurant standards per one sold unit. Bread is measured in loaves;
// reports convert five loaves to one bag. Salted cheese is measured in grams.
const clean=value=>String(value||'').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/\s+/g,' ').trim();
export const isFalafelDepartment=department=>clean(department)==='الفلافل';
export function falafelProductKey(name){
 let key=clean(name).replace(/^(?:ساندوتش|ساندويتش|ساندويش|سندوتش|سندويتش|سندويش|صحن)\s+/,'').replace(/\s*\(\s*(?:حبة|حبه)\s*\)\s*$/,'').replace(/\s+/g,' ').trim();
 if(key==='طعميه'||key==='الطعمية'||key==='الطعميه')key='طعمية';
 if(key==='البيض بدون الفلافل'||key==='بيض بدون الفلافل'||key==='البيض بدون فلافل')key='بيض بدون فلافل';
 if(key==='فلافل عربي مع البيض والجبن')key='فلافل عربي مع الجبن والبيض';
 return key;
}
const materials=[['البيض','حبة'],['الخبز العربي','حبة'],['خبز عيش','رغيف'],['الجبن','حبة'],['الجبن المالح','جرام'],['الطعمية','حبة']];
const standards=[
 ['فلافل ماكس','صحن',2,0,5,2,0,10],
 ['طعمية (حبة)','حبة',0,0,0,0,0,1],
 ['فلافل أبو 100','سندوتش',0,0,1,0,0,1],
 ['فلافل دبل','سندوتش',0,0,2,0,0,2],
 ['فلافل دبل مع البيض','سندوتش',1,0,2,0,0,2],
 ['فلافل دبل مع الجبن','سندوتش',0,0,2,1,0,2],
 ['فلافل دبل مع البيض والجبن','سندوتش',1,0,2,1,0,2],
 ['فلافل عربي','سندوتش',0,1,0,0,0,2],
 ['فلافل عربي مع البيض','سندوتش',1,1,0,0,0,2],
 ['فلافل عربي مع الجبن','سندوتش',0,1,0,1,0,2],
 ['فلافل عربي مع الجبن والبيض','سندوتش',1,1,0,1,0,2],
 ['فلافل مع البيض','سندوتش',1,0,1,0,0,1],
 ['فلافل مع الجبن','سندوتش',0,0,1,1,0,2],
 ['فلافل مع الجبن المالح','سندوتش',0,0,1,0,50,1],
 ['بيض بدون فلافل','سندوتش',1,0,1,0,0,0],
];
export const falafelStandardMaterials=materials.map(([item_name,unit])=>({item_name,unit}));
export const falafelIncomingMaterials=[{item_name:'البيض',unit:'حبة'},{item_name:'الجبن',unit:'حبة'},{item_name:'الجبن المالح',unit:'جرام'},{item_name:'صحون سفري شبس',unit:'حبة'}];
const legacyFalafelStandards=standards.map(([product_name,output_unit,...quantities],i)=>{
 const rows=materials.map(([material_name,standard_unit],j)=>({material_name,standard_unit,standard_quantity:quantities[j]})).filter(x=>x.standard_quantity>0);
 return {id:'falafel-standard-'+i,department:'الفلافل',product_name,output_unit,output_quantity:1,is_active:true,materials:rows,manufacturing_recipe_materials:rows};
});
export const falafelStandards=[...legacyFalafelStandards.filter(r=>!importedFormRecipe('الفلافل',r.product_name)),...importedFormRecipes.filter(r=>r.department==='الفلافل')];
const approvedByKey=new Map(falafelStandards.map(s=>[falafelProductKey(s.product_name),s]));
export const getFalafelStandard=sale=>isFalafelDepartment(sale?.department)?approvedByKey.get(falafelProductKey(sale.product_name)):undefined;
export function falafelRecipeCatalog(recipes=[]){
 const existing=new Map(recipes.filter(r=>isFalafelDepartment(r.department)).map(r=>[falafelProductKey(r.product_name),r]));
 return falafelStandards.map(s=>({...s,product_name:existing.get(falafelProductKey(s.product_name))?.product_name||s.product_name}));
}
export function canonicalFalafelMaterial(department,name,unit){
 if(!isFalafelDepartment(department))return {name,unit};
 const n=clean(name),u=clean(unit);
 const aliases=[
  [['بيض','البيض','بيضة','بيضه','حبة بيض','حبه بيض'],'البيض'],
  [['طعمية','الطعمية','طعميه','الطعميه','فلافل','الفلافل','حبة طعمية','حبه طعميه'],'الطعمية'],
  [['جبن','الجبن','جبنة','الجبنة','جبنه','الجبنه','جبن عادي','جبنه عادي'],'الجبن'],
  [['جبن مالح','الجبن المالح','جبنة مالحة','الجبنة المالحة','جبنه مالح','جبنه مالحه'],'الجبن المالح'],
  [['خبز عربي','الخبز العربي','خبز العربي'],'الخبز العربي'],
  [['صحون سفري شبس','صحون سفري شيبس','صحن سفري شبس','صحن سفري شيبس'],'صحون سفري شبس'],
  [['خبز عيش','الخبز عيش','عيش'],'خبز عيش']
 ];
 const match=aliases.find(([names])=>names.includes(n));
 if(!match)return {name,unit};
 const canonical=match[1];
 const piece=['حبة','حبه','حبات','عدد','قطعة','قطعه','رغيف','ارغفة','ارغفه',''].includes(u);
 return {name:canonical,unit:canonical==='الجبن المالح'?unit:piece?(canonical==='خبز عيش'?'رغيف':'حبة'):unit};
}
export const isEggOnlyFalafelSandwich=sale=>isFalafelDepartment(sale?.department)&&falafelProductKey(sale.product_name)==='بيض بدون فلافل';
export const isEggMaterial=name=>canonicalFalafelMaterial('الفلافل',name,'حبة').name==='البيض';
export const isFalafelMaterial=name=>canonicalFalafelMaterial('الفلافل',name,'حبة').name==='الطعمية';
export const eggOnlyMaterialOverride=sale=>isEggOnlyFalafelSandwich(sale)&&sale.source_kind==='manual'?Number(sale.quantity)||0:0;
export const canonicalFalafelEgg=canonicalFalafelMaterial;

// The approved production yield is shared by both reports. Convert the
// number of taamiya pieces used in falafel sales to the two raw ingredients.
export const TAAMIYA_YIELD_PIECES=110;
export const TAAMIYA_YIELD_GRAMS=500;
export function taamiyaRawRequirements(pieces){
 const count=Math.max(0,Number(pieces)||0);
 return [{material_name:'دال',standard_quantity:count*3.5,standard_unit:'جرام'},{material_name:'حمص',standard_quantity:count*6.5,standard_unit:'جرام'}];
}
export function canonicalTaamiyaRawName(department,name){
 if(department!=='الطعميه')return name;
 const key=clean(name);
 return ['دال','الدال'].includes(key)?'دال':['حمص','الحمص'].includes(key)?'حمص':name;
}
export const isTaamiyaProductionProduct=(department,product)=>department==='الطعميه'&&falafelProductKey(product)==='طعمية';

// Daily theoretical output uses the limiting raw material (both inputs are necessary).
export function calculateTaamiyaBalance(rows){
 let dal=0,chickpeas=0,consumed=0,expectedDal=0,expectedChickpeas=0;
 for(const row of rows||[]){
  const name=clean(row.name);
  if(row.department==='الطعميه'&&row.unit==='جرام'){
   if(['دال','الدال'].includes(name)){dal+=Number(row.received)||0;expectedDal+=Number(row.expected)||0;}
   if(['حمص','الحمص'].includes(name)){chickpeas+=Number(row.received)||0;expectedChickpeas+=Number(row.expected)||0;}
  }
  if(isFalafelDepartment(row.department)&&name==='الطعمية'&&row.unit==='حبة')consumed+=Number(row.expected)||0;
 }
 const produced=Math.floor(Math.max(0,Math.min(dal/3.5,chickpeas/6.5))+1e-9);
 if(expectedDal>0&&expectedChickpeas>0)consumed=Math.min(expectedDal/3.5,expectedChickpeas/6.5);
 return {dal,chickpeas,produced,consumed,balance:produced-consumed};
}

