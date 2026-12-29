// Convert a raw-material variance to independent potential output quantities.
// Normalization is supplied by each report so inputs and standards use the same units.
export function buildSalesEquivalentIndex(recipes,normalizeRecipeMaterial){
 const index=new Map();
 for(const recipe of recipes||[]){
  const quantity=Number(recipe.output_quantity);
  const product=String(recipe.product_name||'').trim(),unit=String(recipe.output_unit||'').trim();
  if(!Number.isFinite(quantity)||quantity<=0||!product||!unit)continue;
  const byMaterial=new Map();
  for(const material of recipe.manufacturing_recipe_materials||recipe.materials||[]){
   const amount=Number(material.standard_quantity);
   if(!Number.isFinite(amount)||amount<=0)continue;
   for(const item of normalizeRecipeMaterial(recipe,material)||[]){
    if(!item?.key||!Number.isFinite(item.amount)||item.amount<=0)continue;
    byMaterial.set(item.key,(byMaterial.get(item.key)||0)+item.amount/quantity);
   }
  }
  const outputKey=[recipe.department,product,unit].join('¦');
  for(const [key,perOutput] of byMaterial){
   if(!index.has(key))index.set(key,new Map());
   index.get(key).set(outputKey,{department:recipe.department,product,unit,perOutput});
  }
 }
 return index;
}
export function salesEquivalents(index,key,difference){
 const delta=Number(difference);
 if(!Number.isFinite(delta))return [];
 return [...(index.get(key)?.values()||[])].map(x=>({...x,quantity:Math.abs(delta)<0.0000001?0:delta/x.perOutput})).filter(x=>Number.isFinite(x.quantity)).sort((a,b)=>a.product.localeCompare(b.product,'ar')||String(a.department).localeCompare(String(b.department),'ar'));
}
export function formatSalesEquivalent(n){
 const rounded=Math.round(Math.abs(Number(n)||0)*1000)/1000;
 if(!rounded)return '0';
 return (n>0?'+':'−')+rounded.toLocaleString('en-US',{maximumFractionDigits:3});
}
