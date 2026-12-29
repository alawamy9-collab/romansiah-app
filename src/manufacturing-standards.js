// Confirmed product standard: one egg, no falafel, per sold egg-only sandwich.
const clean=value=>String(value||'').replace(/[\u064B-\u065F\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/\s+/g,' ').trim();
export const isEggOnlyFalafelSandwich=sale=>clean(sale?.department)==='الفلافل'&&/^(?:ساندوتش|ساندويتش|ساندويش|سندوتش|سندويتش|سندويش)\s+(?:ال)?بيض\s+بدون\s+(?:ال)?فلافل$/.test(clean(sale?.product_name));
export const isEggMaterial=name=>['بيض','البيض','بيضة','بيضه','حبة بيض','حبه بيض'].includes(clean(name));
export const isFalafelMaterial=name=>['طعمية','الطعمية','طعميه','الطعميه','فلافل','الفلافل','حبة طعمية','حبه طعميه'].includes(clean(name));
export const eggOnlyMaterialOverride=sale=>isEggOnlyFalafelSandwich(sale)&&sale.source_kind==='manual'?Number(sale.quantity)||0:0;
export function canonicalFalafelEgg(department,name,unit){
 if(clean(department)!=='الفلافل'||!isEggMaterial(name))return {name,unit};
 return {name:'البيض',unit:['حبة','حبه','حبات','عدد',''].includes(clean(unit))?'حبة':unit};
}
