import {isBatchFormProduct} from './manufacturing-form-catalog.js';
import {salesPortion} from './sales-portion.js';
import {isForbiddenFuelHalf} from './fuel-portions.js';
import {servingHalfBaseName} from './serving-containers.js';
import {departmentReportName,departmentNames,departmentStorageName,departmentProductName,chickenPortionProduct,chickenBaseProduct,correctedDepartmentRecipes,isAddonsDepartment,isColdDrinksDepartment,flavorAddonSales,coldDrinksSales} from './manufacturing-departments.js';
import {isFalafelDepartment,falafelRecipeCatalog,falafelProductKey} from './manufacturing-standards.js';

const digits=s=>String(s??'').replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c));
export const salesPasteKey=s=>digits(s).normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640\u200e\u200f]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/\s+/g,' ').trim().toLowerCase();
export const isServiceSalesGroup=value=>['طباخه','الطباخه','خدمه العصر للزبون','خدمات العصر','خدمه العصر','خدمات العصر للزبون'].includes(salesPasteKey(value));
function nameKey(dept,name){
 return salesPasteKey(isFalafelDepartment(dept)?falafelProductKey(name):departmentProductName(dept,name));
}
const isGrillDepartmentForCatalog=d=>['الشوايه','الشواية'].includes(d);
export function departmentSalesCatalog(department,recipes=[],includeManualPortions=false){
 const rows=recipes.filter(r=>r.is_active!==false&&departmentNames(department).includes(r.department));
 const ready=isFalafelDepartment(department)?falafelRecipeCatalog(rows):department==='الخبز'?[{id:'bread-sales-item',department,product_name:'خبز عيش',output_quantity:1,output_unit:'كيس',is_active:true}]:department==='الكاونتر'?[{id:'counter-yogurt-sales-item',department,product_name:'زبادي صغير',output_quantity:1,output_unit:'حبة',is_active:true}]:isAddonsDepartment(department)?flavorAddonSales:isColdDrinksDepartment(department)?coldDrinksSales:rows;
 const inputs=isGrillDepartmentForCatalog(department)?[...ready,...recipes.filter(r=>r.is_active!==false&&r.department==='الرز الأبيض')]:ready;
 let corrected=correctedDepartmentRecipes(inputs,department,includeManualPortions).filter(r=>departmentNames(department).includes(r.department)&&!isBatchFormProduct(r.department,r.product_name));
 if(!includeManualPortions)corrected=corrected.filter(r=>{const base=servingHalfBaseName(r.department,r.product_name,r.output_unit);return !base||!corrected.some(b=>b.source_form&&b.product_name===base&&b.output_unit==='نفر');});
 // POS must normalize to the whole-chicken recipe, never match an old independent fraction recipe.
 const base=chickenBaseProduct(department);
 return !includeManualPortions&&base&&corrected.some(r=>r.product_name===base)?corrected.filter(r=>{const p=chickenPortionProduct(department,r.product_name);return !p||p.factor===1;}):corrected;
}
function recipeHasStandard(r,department){
 const materials=r.manufacturing_recipe_materials??r.materials;
 if(r.missing_model)return false;
 if(materials?.some(m=>Number(m.standard_quantity)>0))return true;
 if(department==='الخبز'||department==='الكاونتر'||isColdDrinksDepartment(department))return true;
 return false;
}
export function buildPasteCatalog(departments,recipes){
 return departments.flatMap(department=>departmentSalesCatalog(department,recipes).map(r=>({department,product_name:r.product_name,unit:r.output_unit||'',has_standard:recipeHasStandard(r,department)})));
}
const quantityValue=s=>{
 const v=digits(s).trim().replace(/٬/g,'').replace(/٫/g,'.').replace(/^(\d+),(\d{1,2})$/,'$1.$2').replace(/,(?=\d{3}(?:[,.]|$))/g,'');
 return /^\d+(?:\.\d+)?$/.test(v)&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
};
const nameHeaders=['الصنف','اسم الصنف','اسم المنتج','المنتج','البيان','item','item name','product','product name'].map(salesPasteKey);
const qtyHeaders=['الكمية','كمية البيع','كمية المبيعات','الكمية المباعة','عدد','العدد','المبيعات','quantity','qty','sales quantity'].map(salesPasteKey);
const actualHeaders=['الكمية الفعلية','كمية فعلية','صافي الكمية','صافي كمية البيع','صافي المبيعات','actual quantity','net quantity','net sales quantity'].map(salesPasteKey);
const priceHeaders=['سعر التجزئة','سعر البيع','السعر','سعر الوحدة','unit price','retail price','price'].map(salesPasteKey);
const totalHeaders=['الاجمالي','اجمالي البيع','اجمالي المبيعات','المبلغ','total','amount'].map(salesPasteKey);
const grossHeaders=['كمية البيع','كمية المبيعات','الكمية المباعة','gross quantity'].map(salesPasteKey);
const returnHeaders=['كمية المردود','كمية المرتجع','المردود','المرتجعات','returned quantity'].map(salesPasteKey);
const deptHeaders=['مجموعة الصنف','مجموعة الاصناف','اسم المجموعة','المجموعة','القسم','اسم القسم','department','item group','category'].map(salesPasteKey);
const totalLabels=['الاجمالي','الإجمالي','اجمالي','المجموع','الاجمالي العام','المجموع الكلي','Total','Grand Total'].map(salesPasteKey);
const isTotal=name=>totalLabels.includes(salesPasteKey(name));
const splitLine=line=>{
 if(line.includes('\t'))return line.split('\t').map(s=>s.trim());
 if(/[;؛|]/.test(line))return line.split(/[;؛|]/).map(s=>s.trim());
 if(/[,،]/.test(line))return line.split(/[,،]/).map(s=>s.trim());
 return line.trim().split(/\s{2,}/);
};
const unquote=s=>String(s??'').trim().replace(/^"(.*)"$/,'$1').replace(/""/g,'"');
// Detect either export direction when the copied report does not include headings.
// The report has five numeric columns and three text columns, in either order.
function reportLayout(columns){
 if(columns.length!==8)return null;
 const numeric=i=>quantityValue(columns[i])!==null;
 const left=[0,1,2,3,4].filter(numeric).length;
 const right=[3,4,5,6,7].filter(numeric).length;
 if(left>=4&&right<4)return {n:6,q:2,d:7,u:5,g:4,r:3,p:1,t:0,actual:true};
 if(right>=4&&left<4)return {n:1,q:5,d:0,u:2,g:3,r:4,p:6,t:7,actual:true};
 // Totals may have all values blank except their monetary sum.
 if(isTotal(columns[6]))return {n:6,q:2,d:7,u:5,g:4,r:3,p:1,t:0,actual:true};
 if(isTotal(columns[1]))return {n:1,q:5,d:0,u:2,g:3,r:4,p:6,t:7,actual:true};
 return null;
}
export function parseSalesPaste(text){
 let header=null,layout=null;const results=[];
 for(const [index,raw] of String(text??'').split(/\r?\n/).entries()){
  const line=raw.trim();if(!line)continue;
  // Preserve empty leading/trailing cells in copied spreadsheets.
  const columns=splitLine(raw).map(unquote);
  const keys=columns.map(salesPasteKey),n=keys.findIndex(k=>nameHeaders.includes(k)),actual=keys.findIndex(k=>actualHeaders.includes(k)),q=actual>=0?actual:keys.findIndex(k=>qtyHeaders.includes(k));
  if(n>=0&&q>=0){header={n,q,d:keys.findIndex(k=>deptHeaders.includes(k)),u:keys.findIndex(k=>['الوحده','unit'].includes(k)),g:keys.findIndex(k=>grossHeaders.includes(k)),r:keys.findIndex(k=>returnHeaders.includes(k)),p:keys.findIndex(k=>priceHeaders.includes(k)),t:keys.findIndex(k=>totalHeaders.includes(k)),actual:actual>=0};layout=null;continue;}
  let name='',amount='',department='',unit='',actualQuantity=false,gross='',returned='',price='',total='';
  const detected=header||reportLayout(columns)||(columns.length===8?layout:null);
  if(detected){if(!header)layout=detected;name=columns[detected.n]||'';amount=columns[detected.q]||'';department=columns[detected.d]||'';unit=columns[detected.u]||'';actualQuantity=detected.actual;gross=columns[detected.g]||'';returned=columns[detected.r]||'';price=columns[detected.p]||'';total=columns[detected.t]||'';}
  else if(columns.length===2){[name,amount]=columns;if(quantityValue(name)!==null&&quantityValue(amount)===null)[name,amount]=[amount,name];}
  else if(columns.length===3){[department,name,amount]=columns;}
  else if(columns.length===1){const match=line.match(/^(.*?)\s+([\d٠-٩۰-۹.,٫٬]+)$/);if(match){name=match[1];amount=match[2];}else name=line;}
  else name=line;
  if(isTotal(name))continue;
  const quantity=quantityValue(amount);
  const moneyError=[gross,returned,price,total].some(v=>v!==''&&quantityValue(v)===null);
  results.push({id:index+1,name,quantity,department,unit,actualQuantity,grossQuantity:gross===''?null:quantityValue(gross),returnedQuantity:returned===''?null:quantityValue(returned),unitPrice:price===''?null:quantityValue(price),lineTotal:total===''?null:quantityValue(total),error:moneyError?'تحقق من القيم الرقمية في التقرير':!name||quantity===null||(!actualQuantity&&quantity===0)?'أدخل اسم الصنف وكمية صحيحة'+(actualQuantity?' غير سالبة':' أكبر من صفر'):''});
 }
 return results;
}
// Name matching only: the stored catalog item and its unit always remain authoritative.
const candidateKey=c=>c.department+'\0'+c.product_name;
const uniqueCandidates=items=>[...new Map(items.map(c=>[candidateKey(c),c])).values()];
const wordsForName=name=>name.replace(/[\p{P}\p{S}]/gu,' ').replace(/([0-9])([^0-9\s])/g,'$1 $2').replace(/([^0-9\s])([0-9])/g,'$1 $2').split(/\s+/).filter(Boolean).map(w=>w.startsWith('ال')&&w.length>=5?w.slice(2):w);
const numeralSignature=name=>(name.match(/\d+(?:[.,٫]\d+)?/g)||[]).map(n=>n.replace('٫','.')).join('|');
// These words distinguish portion sizes, ingredients, preparation and sale variants.
// A missing or changed qualifier is not a spelling correction.
const protectedWords=new Set(['مع','بدون','بلا','نص','نصف','ربع','ثلث','كامل','دبل','دوبل','سنجل','مفرد','عادي','عربي','صاروخ','كبير','كبيره','صغير','صغيره','وسط','متوسط','لارج','ميني','ماكس','خاص','حار','بارد','ساخن','احمر','اخضر','ابيض','اسود','صافي','حليب','بالحليب','جبن','جبنه','بيض','مالح','دجاج','لحم','سمك','كبده','تونه','حبه','نفر','صحن','سندوتش','سندويتش','سفري','محلي','كرتون','كيس','علبه','كيلو','جرام','لتر','قلص']);
const protectedSignature=words=>words.filter(w=>protectedWords.has(w)).sort().join('|');
// Optimal string alignment: counts a swapped pair of adjacent letters as one typo.
function editDistance(a,b){
 const d=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
 for(let i=0;i<=a.length;i++)d[i][0]=i;
 for(let j=0;j<=b.length;j++)d[0][j]=j;
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
  d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
  if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
 }
 return d[a.length][b.length];
}
function nameSimilarity(department,input,product){
 const a=nameKey(department,input),b=nameKey(department,product);
 if(!a||!b||numeralSignature(a)!==numeralSignature(b))return null;
 const aw=wordsForName(a),bw=wordsForName(b),ac=aw.join(''),bc=bw.join('');
 if(!ac||!bc)return null;
 // Spaces, harmless punctuation and definite articles can differ.
 if(ac===bc)return {tier:'format',distance:0};
 if(aw.length!==bw.length||protectedSignature(aw)!==protectedSignature(bw))return null;
 const length=Math.max(ac.length,bc.length);
 if(length<5||length>200)return null;
 const budget=length>=14?2:1;
 if(Math.abs(ac.length-bc.length)>budget)return null;
 // Whole-word changes are never hidden by a long matching product name.
 let changed=0;
 for(let i=0;i<aw.length;i++){
  if(aw[i]===bw[i])continue;
  if(Math.max(aw[i].length,bw[i].length)<4||editDistance(aw[i],bw[i])>1)return null;
  changed++;
 }
 const distance=editDistance(ac,bc);
 return changed<=budget&&distance<=budget&&distance/length<=0.20?{tier:'approximate',distance}:null;
}
function groupKey(value){
 const k=salesPasteKey(value).replace(/^قسم /,'');
 if(['رز مضغوط','الرز المضغوط','ارز مضغوط','الارز المضغوط','المضغوط'].includes(k))return 'المضغوط';
 if(['رز ابيض','ارز ابيض','الارز الابيض','الرز الابيض'].includes(k))return 'الرز الابيض';
 if(['الدجاج الشوايه','الدجاج شوايه','دجاج شوايه','دجاج الشوايه','شوايه دجاج','شوايه الدجاج','الشوايه','شوايه','دجاج على الشوايه'].includes(k))return 'الشوايه';
 if(['الدجاج المضغوط','الدجاج مضغوط','دجاج مضغوط','دجاج المضغوط'].includes(k))return 'المضغوط';
 if(['العيش','خبز عيش','الخبز العيش'].includes(k))return 'الخبز';
 if(['المشكلات','الشكلات','المشكلات والملوخيه','الشكلات والملوخيه','مشكل وملوخيه','المشكلات والملوخيه'].includes(k))return 'المشكلات والملوخيه';
 return k;
}
export function matchSalesPaste(rows,catalog,scope='',choices={},options={}){
 return rows.map(row=>{
  const serviceGroup=row.department||scope;
  if(options.allowNew&&isServiceSalesGroup(serviceGroup)){
   const outside=scope&&row.department&&salesPasteKey(scope)!==salesPasteKey(row.department);
   return {...row,candidates:[],selected:null,newItem:!row.error&&!outside,isService:true,matchType:'service',standardQuantity:null,sourceUnit:row.unit,portionFactor:1,error:row.error||(outside?'المجموعة خارج القسم المختار؛ اختر كل الأقسام':'')};
  }
  let dept=row.department&&catalog.find(c=>departmentNames(c.department).some(d=>groupKey(d)===groupKey(row.department)))?.department;
  // If the copied group is unknown, a clearly named chicken or rice product can identify its own section.
  // Never infer from generic 'دجاج' alone or override a recognized, different department.
  const n=salesPasteKey(row.name);
  if(!dept&&row.department){
   const explicitlyGrill=/(?:^|\s|\()(?:(?:ال)?شوايه)(?:$|\s|\))/.test(n);
   const explicitlyPressure=/(?:^|\s|\()(?:(?:ال)?مضغوط)(?:$|\s|\))/.test(n);
   const explicitlyWhiteRice=/(?:^|\s|\()(?:ال)?(?:رز|ارز)\s+(?:ال)?ابيض(?:$|\s|\))/.test(n);
   const hint=explicitlyGrill&&!explicitlyPressure?'الشوايه':explicitlyPressure&&!explicitlyGrill?'المضغوط':explicitlyWhiteRice&&!explicitlyPressure&&!explicitlyGrill?'الرز الأبيض':'';
   if(hint){
    const matches=catalog.filter(c=>departmentReportName(c.department)===hint&&c.has_standard&&(!scope||c.department===scope)&&(()=>{
     const p=salesPortion(row,c);
     return p.compatible!==false&&nameKey(c.department,p.name)===nameKey(c.department,p.product);
    })());
    if(matches.length)dept=matches[0].department;
   }
  }
  if((dept==='المحروقات'||scope==='المحروقات'||!dept&&!scope)&&isForbiddenFuelHalf(row.name,row.unit))return {...row,candidates:[],selected:null,standardQuantity:null,sourceUnit:row.unit,portionFactor:1,error:'الشكشوكة تباع بالنفر فقط؛ لا يوجد نموذج للنصف'};
  let eligible=uniqueCandidates(catalog.filter(c=>(!scope||c.department===scope)&&(!row.department||c.department===dept)));
  const portions=new Map(eligible.map(c=>[candidateKey(c),salesPortion(row,c)]));
  eligible=eligible.filter(c=>portions.get(candidateKey(c)).compatible!==false);
  let candidates=eligible.filter(c=>nameKey(c.department,c.product_name)===nameKey(c.department,row.name));
  let matchType='exact';
  // POS add-on labels omit the serving word; distinguish it using the copied unit, not price.
  if(!candidates.length&&(isAddonsDepartment(dept)||isAddonsDepartment(scope))){
   const n=salesPasteKey(row.name),u=salesPasteKey(row.unit);
   const portion=u==='نفر'?'نفر':u==='نص نفر'||u==='نصف نفر'?'نص نفر':u==='علبه'?'علبه':'';
   let alias='';
   if(portion&&['ثوم','الثوم','صوص','الصوص'].includes(n))alias=portion+' '+n.replace(/^ال/,'');
   if(u==='نفر'&&/^ش(?:ي)?بس ابو\s*(200|300|500)$/.test(n)){const size=n.match(/(200|300|500)$/)[1];alias=({'200':'نفر شبس ابو 200','300':'نفر شيبس ابو 300','500':'نفر شبس ابو500'})[size];}
   if(alias){candidates=eligible.filter(c=>isAddonsDepartment(c.department)&&salesPasteKey(c.product_name)===salesPasteKey(alias));if(candidates.length)matchType='alias';}
  }
  if(!candidates.length&&row.name&&!row.error){
   candidates=eligible.filter(c=>{const p=portions.get(candidateKey(c));return nameKey(c.department,p.name)===nameKey(c.department,p.product)});
   if(candidates.length)matchType='portion';
  }
  if(!candidates.length&&row.name&&!row.error){
   const ranked=eligible.map(c=>{const p=portions.get(candidateKey(c));return {c,similarity:nameSimilarity(c.department,p.name,p.product)}}).filter(x=>x.similarity);
   const formats=ranked.filter(x=>x.similarity.tier==='format');
   const chosen=formats.length?formats:ranked;
   candidates=chosen.sort((a,b)=>a.similarity.distance-b.similarity.distance).map(x=>x.c);
   matchType=formats.length?'format':'approximate';
  }
  // When several catalog items match, make the user choose instead of guessing.
  const selected=candidates.length===1?candidates[0]:candidates.find(c=>candidateKey(c)===choices[row.id]);
  const explicitlyNew=choices[row.id]==='__new__';
  if(options.allowNew&&scope&&row.department&&salesPasteKey(scope)!==salesPasteKey(row.department)&&dept!==scope)return {...row,candidates:[],selected:null,error:'المجموعة خارج القسم المختار؛ اختر كل الأقسام'};
  const newItem=options.allowNew&&!row.error&&(!candidates.length||explicitlyNew)&&!!(row.department||scope);
  const conversion=selected&&!explicitlyNew?portions.get(candidateKey(selected)):null;
  const standardQuantity=conversion&&row.quantity!==null?row.quantity*conversion.factor:null;
  if(newItem)return {...row,candidates,selected:null,newItem:true,matchType:'new',standardQuantity:null,sourceUnit:row.unit,portionFactor:1,error:''};
  return {...row,candidates,selected,matchType:selected?matchType:null,standardQuantity,sourceUnit:conversion?.sourceUnit||row.unit,portionFactor:conversion?.factor??1,error:row.error||conversion?.error||(selected?'':candidates.length?'حدد الصنف والقسم الصحيح':'الصنف غير موجود في قائمة المبيعات المحددة')};
 });
}
export function salesPastePayload(matched,existing,profile,date){
 const grouped=new Map();
 for(const row of matched){
  if(row.error||!row.selected)throw Error('راجع جميع الأسطر قبل الحفظ');
  const item=row.selected,key=item.department+'\0'+item.product_name;
  const current=grouped.get(key);
  const quantity=row.standardQuantity??row.quantity;
  if(!Number.isFinite(quantity)||quantity<0)throw Error('الكمية المحولة غير صحيحة');
  if(current){current.quantity+=quantity;continue;}
  const old=existing.filter(x=>x.source_kind==='manual'&&x.sale_date===date&&departmentNames(item.department).includes(x.department)&&nameKey(item.department,x.product_name)===nameKey(item.department,item.product_name));
  if(old.length>1)throw Error('يوجد أكثر من سجل سابق للصنف '+item.product_name+' في '+item.department+'؛ راجع البيان أولاً');
  grouped.set(key,{branch_id:profile.branch_id,created_by:profile.id,sale_date:date,department:old[0]?.department||departmentStorageName(item.department),product_name:old[0]?.product_name||item.product_name,unit:item.unit,quantity,source_kind:'manual'});
 }
 const payload=[...grouped.values()].filter(p=>{
  if(p.quantity!==0)return true;
  if(existing.some(x=>x.source_kind==='manual'&&x.sale_date===date&&x.department===p.department&&x.product_name===p.product_name))throw Error('الكمية الفعلية صفر للصنف '+p.product_name+'؛ احذف الكمية السابقة من البيان أولاً.');
  return false;
 });
 if(payload.some(p=>!Number.isFinite(p.quantity)))throw Error('الكمية الإجمالية غير صحيحة');
 return payload;
}

