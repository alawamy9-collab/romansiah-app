import {importedFormRecipes,importedFormRecipe,formIncomingMaterials,withoutLegacyStandard} from './manufacturing-form-catalog.js';
// Approved restaurant standards per one sold unit. Bread is measured in loaves;
// reports convert five loaves to one bag. Salted cheese is measured in grams.
const clean=value=>String(value||'').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/\s+/g,' ').trim();
export const isFalafelDepartment=department=>clean(department)==='الفلافل';
export function falafelProductKey(name){
 let key=clean(name).replace(/^(?:ساندوتش|ساندويتش|ساندويش|سندوتش|سندويتش|سندويش|صحن)\s+/,'').replace(/\s*\(\s*(?:حبة|حبه)\s*\)\s*$/,'').replace(/\s+/g,' ').trim();
 if(key==='طعميه'||key==='الطعمية'||key==='الطعميه')key='طعمية';
 if(key==='البيض بدون الفلافل'||key==='بيض بدون الفلافل'||key==='البيض بدون فلافل')key='بيض بدون فلافل';
 if(key==='فلافل ابو 100')key='فلافل ابو 150';
 if(key==='فلافل عربي مع البيض والجبن')key='فلافل عربي مع الجبن والبيض';
 return key;
}
const materials=[['البيض','حبة'],['الخبز العربي','حبة'],['خبز عيش','رغيف'],['الجبن','حبة'],['الجبن المالح','جرام'],['الطعمية','حبة']];
export const falafelStandardMaterials=materials.map(([item_name,unit])=>({item_name,unit}));
export const falafelIncomingMaterials=[{item_name:'البيض',unit:'حبة'},{item_name:'الجبن',unit:'حبة'},{item_name:'الجبن المالح',unit:'جرام'},{item_name:'صحون سفري شبس',unit:'حبة'}];
export const falafelStandards=()=>importedFormRecipes.filter(r=>r.department==='الفلافل');
export const getFalafelStandard=sale=>isFalafelDepartment(sale?.department)?falafelStandards().find(s=>falafelProductKey(s.product_name)===falafelProductKey(sale.product_name)):undefined;
export function falafelRecipeCatalog(recipes=[]){
 const existing=new Map(recipes.filter(r=>isFalafelDepartment(r.department)).map(r=>[falafelProductKey(r.product_name),r]));
 const standards=falafelStandards(),approvedByKey=new Set(standards.map(s=>falafelProductKey(s.product_name)));
 return [...standards,...[...existing.values()].filter(r=>!approvedByKey.has(falafelProductKey(r.product_name))).map(withoutLegacyStandard)];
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
export function taamiyaRawRequirements(pieces){
 const count=Math.max(0,Number(pieces)||0);
 const model=importedFormRecipe('الطعميه','طعمية');
 return (model?.materials||[]).filter(m=>['دال','حمص'].includes(m.material_name)).sort((a,b)=>['دال','حمص'].indexOf(a.material_name)-['دال','حمص'].indexOf(b.material_name)).map(m=>({material_name:m.material_name,standard_quantity:count*m.standard_quantity,standard_unit:m.standard_unit}));
}
export function canonicalTaamiyaRawName(department,name){
 if(department!=='الطعميه')return name;
 const key=clean(name);
 return ['دال','الدال'].includes(key)?'دال':['حمص','الحمص'].includes(key)?'حمص':name;
}
export const isTaamiyaProductionProduct=(department,product)=>department==='الطعميه'&&falafelProductKey(product)==='طعمية';

// Daily theoretical output uses the limiting raw material (both inputs are necessary).
export function calculateTaamiyaBalance(rows){
 let dal=0,chickpeas=0,consumed=0,expectedDal=0,expectedChickpeas=0,outputConsumption=false;
 for(const row of rows||[]){
  const name=clean(row.name);
  if(row.department==='الطعميه'&&row.unit==='جرام'){
   if(['دال','الدال'].includes(name)){dal+=Number(row.received)||0;expectedDal+=Number(row.expected)||0;}
   if(['حمص','الحمص'].includes(name)){chickpeas+=Number(row.received)||0;expectedChickpeas+=Number(row.expected)||0;}
  }
  if((isFalafelDepartment(row.department)||row.department==='الطعميه')&&isFalafelMaterial(name)&&row.unit==='حبة'){consumed+=Number(row.expected)||0;outputConsumption=true;}
 }
 const requirements=taamiyaRawRequirements(1);const d=requirements.find(m=>m.material_name==='دال')?.standard_quantity,c=requirements.find(m=>m.material_name==='حمص')?.standard_quantity;
 const produced=d>0&&c>0?Math.floor(Math.max(0,Math.min(dal/d,chickpeas/c))+1e-9):0;
 if(!outputConsumption&&expectedDal>0&&expectedChickpeas>0&&d>0&&c>0)consumed=Math.min(expectedDal/d,expectedChickpeas/c);
 return {dal,chickpeas,produced,consumed,balance:produced-consumed};
}

