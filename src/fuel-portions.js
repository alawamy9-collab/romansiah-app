import {formKey} from './form-key.js';

const unitPattern='(?:(?:نصف|نص)\\s*(?:ال)?(?:نفر|علب[هة])|(?:ال)?(?:نفر|علب[هة]))';
export function fuelUnit(value){
 const u=formKey(value).replace(/\s+/g,'').replace(/^نصف/,'نص').replace(/ال(?=نفر|علبه)/g,'');
 return {'نفر':'نفر','نصنفر':'نص نفر','علبه':'علبة','نصعلبه':'نصف علبة'}[u]||'';
}
export const isFuelHalfUnit=u=>['نص نفر','نصف علبة'].includes(fuelUnit(u));
export function fuelName(value){
 const raw=String(value??'').normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640\u200e\u200f]/g,'').replace(/\s+/g,' ').trim();
 const prefix=raw.match(new RegExp('^('+unitPattern+')[\\s:–—-]+(.+)$'));
 const suffix=raw.match(new RegExp('^(.+?)[\\s:–—-]+('+unitPattern+')$'));
 const displayName=(prefix?.[2]||suffix?.[1]||raw).trim();
 return {name:formKey(displayName),displayName,unit:fuelUnit(prefix?.[1]||suffix?.[2])};
}
export function fuelHalfProductName(name,unit){
 const parsed=fuelName(name),u=parsed.unit||fuelUnit(unit);
 return isFuelHalfUnit(u)?u+' '+parsed.displayName:name;
}
export function fuelRecipeIdentity(recipe){
 const name=fuelName(recipe.product_name);
 return name.name+'¦'+(name.unit||fuelUnit(recipe.output_unit||recipe.unit));
}
// Every sold fuel dish containing egg consumes one whole egg per physical
// portion, independent of serving size. Shakshuka remains full-only.
const plainName=name=>formKey(name).replace(/[()（）\[\]–—-]/g,' ').replace(/\s+/g,' ').trim();
export const isFuelShakshuka=name=>/^(?:ال)?شكشوكه$/.test(fuelName(plainName(name)).name.replace(/^(?:نص|نصف) | (?:نص|نصف)$/g,''));
export function isForbiddenFuelHalf(name,unit){
 return isFuelShakshuka(name)&&(isFuelHalfUnit(fuelName(plainName(name)).unit)||isFuelHalfUnit(unit)||/(?:^| )(?:نص|نصف)(?: |$)/.test(plainName(name))||/^(?:نص|نصف)$/.test(formKey(unit)));
}
const eggMaterial=m=>['حبه','حبات','عدد','قطعه'].includes(formKey(m.standard_unit))&&['بيض','البيض'].includes(formKey(m.material_name));
export function applyFuelEggRule(recipe){
 const unit=fuelName(recipe.product_name).unit||fuelUnit(recipe.output_unit);
 if(recipe.department!=='المحروقات'||!unit||isFuelShakshuka(recipe.product_name)||recipe.batch||!recipe.source_form||!(Number(recipe.output_quantity)>0))return recipe;
 const source=recipe.manufacturing_recipe_materials||recipe.materials||[];
 const target=Number(recipe.output_quantity);
 const total=source.filter(m=>eggMaterial(m)&&Number(m.standard_quantity)>0).reduce((sum,m)=>sum+Number(m.standard_quantity),0);
 if(!(total>0))return recipe;
 const materials=source.map(m=>eggMaterial(m)&&Number(m.standard_quantity)>0?{...m,standard_quantity:Number(m.standard_quantity)*target/total}:m);
 return {...recipe,materials,manufacturing_recipe_materials:materials};
}
// A food can is an ingredient, not a serving container. Never keep its full
// quantity merely because the inventory unit is "علبة".
const isServingPackage=name=>/^(?:ال)?(?:صحن|صحون|اطباق|طبق|اكياس|كيس|علب|علبه|عبوات|عبوه)(?:\s|$)/.test(formKey(name))&&/(?:^|\s)(?:سفري|تغليف|تقديم|فارغ[هه]?|فارغه|ملوخيه|فلين|بلاستيك|كرتون|ورقي)(?:\s|$)/.test(formKey(name));
export function deriveFuelHalfRecipe(base){
 if(base.department!=='المحروقات'||!base.source_form||base.batch||base.missing_model||!(Number(base.output_quantity)>0))return null;
 const parsed=fuelName(base.product_name),unit=parsed.unit||fuelUnit(base.output_unit);
 const halfUnit=unit==='نفر'?'نص نفر':unit==='علبة'?'نصف علبة':'';
 const source=base.manufacturing_recipe_materials||base.materials||[];
 if(!halfUnit||!source.length||isFuelShakshuka(base.product_name))return null;
 const materials=source.map(m=>{
  const quantity=Number(m.standard_quantity)/Number(base.output_quantity);
  const standard_quantity=quantity>0&&isServingPackage(m.material_name)?quantity:quantity*.5;
  return {...m,standard_quantity};
 });
 const product_name=halfUnit+' '+parsed.displayName;
 return applyFuelEggRule({...base,id:'derived-fuel-half-'+fuelRecipeIdentity(base),product_name,output_quantity:1,output_unit:halfUnit,derived_portion:true,base_product_name:base.product_name,materials,manufacturing_recipe_materials:materials});
}
export function findFuelSaleRecipe(recipes,sale){
 if(isForbiddenFuelHalf(sale.product_name,sale.unit))return undefined;
 const source=fuelName(sale.product_name),unit=source.unit||fuelUnit(sale.unit);
 const matches=recipes.filter(r=>{
  if(r.department!=='المحروقات'||!r.source_form||r.batch||r.missing_model)return false;
  const base=fuelName(r.product_name),recipeUnit=base.unit||fuelUnit(r.output_unit);
  return source.name===base.name&&(unit?unit===recipeUnit:!isFuelHalfUnit(recipeUnit));
 });
 return matches.length===1?matches[0]:matches.find(r=>formKey(r.product_name)===formKey(sale.product_name));
}
