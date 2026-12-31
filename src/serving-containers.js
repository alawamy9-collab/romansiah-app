import {formKey} from './form-key.js';
import {fuelName,fuelUnit,isFuelHalfUnit} from './fuel-portions.js';

const servingDepartments=new Set(['الرز الابيض','المضغوط','المشكلات والملوخيه']);
const halfNames={
 'الرز الابيض':{'رز ابيض':'رز أبيض','ارز ابيض':'رز أبيض','رز':'رز أبيض','الرز الابيض':'رز أبيض'},
 'المضغوط':{'رز مضغوط':'رز مضغوط','الرز المضغوط':'رز مضغوط','ارز مضغوط':'رز مضغوط','رز':'رز مضغوط'},
 'المشكلات والملوخيه':{'مشكل':'مشكل','مشكل عادي':'مشكل','مشكل فرن':'مشكل فرن','ملوخيه':'ملوخية','مشكل فرن مع ملوخيه':'مشكل فرن مع ملوخية','مشكل عادي مع ملوخيه':'مشكل عادي مع ملوخية','مشكل مع ملوخيه':'مشكل عادي مع ملوخية','مشكل فرن مع الملوخيه':'مشكل فرن مع ملوخية','مشكل عادي مع الملوخيه':'مشكل عادي مع ملوخية'}
};
export function servingHalfBaseName(department,name,unit){
 const parsed=fuelName(name),u=parsed.unit||fuelUnit(unit);
 if(!isFuelHalfUnit(u)||u!=='نص نفر')return '';
 return halfNames[formKey(department)]?.[parsed.name]||'';
}
export const servingHalfProductName=(department,name,unit)=>{
 const base=servingHalfBaseName(department,name,unit);
 return base?'نصف نفر '+base:'';
};
// Only the actual serving plates and packs in the approved recipe; never
// classify canned food or other measured ingredients as a serving container.
export function isWholeServingContainer(recipe,material){
 if(!servingDepartments.has(formKey(recipe.department))||!['نفر','نص نفر'].includes(fuelUnit(recipe.output_unit))||recipe.batch)return false;
 const code=String(material.inventory_item_code||'');
 const name=formKey(material.material_name);
 return ['1609032','1609027'].includes(code)||['صحون فلين رقم 2 نفر','صحون سفري','علب ملوخيه ابو غطاء','علب ملوخيه'].includes(name);
}
export function applyServingContainerRule(recipe){
 if(!(Number(recipe.output_quantity)>0)||!recipe.source_form)return recipe;
 const source=recipe.manufacturing_recipe_materials||recipe.materials||[];
 if(!source.some(m=>isWholeServingContainer(recipe,m)&&Number(m.standard_quantity)>0))return recipe;
 const materials=source.map(m=>isWholeServingContainer(recipe,m)&&Number(m.standard_quantity)>0?{...m,standard_quantity:Math.max(Number(m.standard_quantity),Number(recipe.output_quantity))}:m);
 return {...recipe,materials,manufacturing_recipe_materials:materials};
}
