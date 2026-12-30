import {chickenPortionProduct} from './manufacturing-departments.js';
// Convert POS portions into the already approved recipe unit, without editing recipes.
const clean=s=>String(s??'').normalize('NFKC').replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[\u064B-\u065F\u0670\u0640\u200e\u200f]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/⁄/g,'/').replace(/\s+/g,' ').trim();
const aliquots=[
 ['(?:ثلاث[هة]? ارباع|ثلاث ارباع|3\\s*/\\s*4|0[.,٫]75)',.75],
 ['(?:نصف|نص|1\\s*/\\s*2|0[.,٫]5)',.5],
 ['(?:ربع|1\\s*/\\s*4|0[.,٫]25)',.25],
 ['(?:كامل[ه]?|واحد[ه]?)',1],
 ['(?:نفرين|حبتين|دجاجتين)',2],
 ['(?:نفر ونص|نفر ونصف|حبه ونص|حبه ونصف)',1.5],
];
const fractionPattern=aliquots.map(([p])=>p).join('|');
const measurePattern='(?:نفر|حبه|دجاجه|دجاج|وجبه|وحده بيع)';
function portionToken(text){
 for(const [p,v] of aliquots)if(new RegExp('^'+p+'$').test(text))return v;
 return null;
}
function measureFamily(text){
 if(/^(نفر|نفرين)$/.test(text))return 'serving';
 if(/^(حبه|حبتين|دجاج|دجاجه|دجاجتين)$/.test(text))return 'chicken';
 return '';
}
function parseMeasure(value){
 const u=clean(value);
 if(!u)return {fraction:null,family:'',known:true};
 if(u==='نفر ونص'||u==='نفر ونصف')return {fraction:1.5,family:'serving',known:true};
 if(u==='حبه ونص'||u==='حبه ونصف')return {fraction:1.5,family:'chicken',known:true};
 const m=u.match(new RegExp('^('+fractionPattern+')(?:\\s*('+measurePattern+'))?$'));
 if(m)return {fraction:portionToken(m[1]),family:measureFamily(m[2]||m[1]),known:true};
 const reversed=u.match(new RegExp('^('+measurePattern+')\\s+('+fractionPattern+')$'));
 if(reversed)return {fraction:portionToken(reversed[2]),family:measureFamily(reversed[1]),known:true};
 if(new RegExp('^'+measurePattern+'$').test(u))return {fraction:null,family:measureFamily(u),known:true};
 return {fraction:null,family:'',known:false};
}
function portionName(value){
 const n=clean(value);
 // Leave meaningful "دجاج" in product names: it is not just a unit label here.
 const first=n.match(new RegExp('^('+fractionPattern+')(?:\\s+(نفر|حبه|وجبه))?\\s+(.+)$'));
 if(first)return {name:first[3],fraction:portionToken(first[1]),family:measureFamily(first[2]||first[1])};
 const last=n.match(new RegExp('^(.+?)\\s+('+fractionPattern+')(?:\\s+(نفر|حبه|وجبه))?$'));
 if(last)return {name:last[1],fraction:portionToken(last[2]),family:measureFamily(last[3]||last[2])};
 const label=n.match(/^(?:نفر|حبه)\s+(.+)$|^(.+?)\s+(?:نفر|حبه)$/);
 if(label)return {name:label[1]||label[2],fraction:null,family:measureFamily(n.startsWith('نفر ')||n.endsWith(' نفر')?'نفر':'حبه')};
 return {name:n,fraction:null,family:''};
}
// Fuel-department recipes have independent standards for the four sale units.
// A half-can recipe can use a whole egg, so never multiply its approved recipe by 0.5.
const fuelUnitPattern='(?:(?:نصف|نص)\\s*(?:نفر|(?:ال)?علبه)|نفر|(?:ال)?علبه)';
function fuelUnit(value){
 const u=clean(value).replace(/\s+/g,'').replace(/^نصف/,'نص').replace(/العلبه/g,'علبه');
 return {'نفر':'نفر','نصنفر':'نص نفر','علبه':'علبة','نصعلبه':'نصف علبة'}[u]||'';
}
function fuelName(value){
 const n=clean(value);
 const prefix=n.match(new RegExp('^('+fuelUnitPattern+')(?:[\\s:–—-]+)(.+)$'));
 if(prefix)return {name:prefix[2].trim(),unit:fuelUnit(prefix[1])};
 const suffix=n.match(new RegExp('^(.+?)(?:[\\s:–—-]+)('+fuelUnitPattern+')$'));
 if(suffix)return {name:suffix[1].trim(),unit:fuelUnit(suffix[2])};
 return {name:n,unit:''};
}
function fuelPortion(row,item){
 const source=fuelName(row.name),base=fuelName(item.product_name);
 // POS product name is authoritative; the copied unit column can be generic.
 const inputUnit=source.unit||fuelUnit(row.unit);
 const recipeUnit=base.unit||fuelUnit(item.unit);
 return {name:source.name,product:base.name,factor:1,error:'',compatible:!inputUnit||inputUnit===recipeUnit,sourceUnit:inputUnit};
}
// Resolve only known portion names; retain meaningful preparation and ingredient words.
export function servingProductKey(value){
 let n=clean(value).replace(/(?:^| )(?:ال)?ارز(?= |$)/g,' رز').trim()
  .replace(/(^| )ال(?=رز(?: |$)|مضغوط(?: |$)|ابيض(?: |$)|مشكل(?: |$)|ملوخيه(?: |$)|فرن(?: |$))/g,'$1');
 n=n.replace(/(?:^| )نفر(?= |$)/g,' ').replace(/\s+/g,' ').trim();
 if(n==='مشكل عادي')return 'مشكل';
 if(n==='مشكل مع ملوخيه'||n==='ملوخيه مع مشكل'||n==='ملوخيه مع مشكل عادي')return 'مشكل عادي مع ملوخيه';
 if(n==='ملوخيه مع مشكل فرن')return 'مشكل فرن مع ملوخيه';
 return n;
}
// Portions of chicken/rice are independently parsed: one quarter meal = 1 rice + .25 chicken.
function chickenRiceName(value,unit,dept){
 const n=clean(value).replace(/(^| )ال(?=دجاج|شوايه|مضغوط|ارز|رز|ابيض)/g,'$1').replace(/دجاجه(?= |$)/g,'دجاج');
 const parts=n.split(/ مع /);if(parts.length!==2)return null;
 const isRice=x=>/^(?:نفرين |نفر |نص نفر |نصف نفر |ربع نفر |[234] نفر )?(?:رز|ارز)(?: (?:مضغوط|ابيض))?$/.test(x)||/^(?:رز|ارز)(?: (?:مضغوط|ابيض))? (?:نفر|نفرين|نص نفر|نصف نفر|ربع نفر)$/.test(x);
 const rice=parts.find(isRice);if(!rice)return null;
 const rawChicken=parts[parts.indexOf(rice)===0?1:0],c=portionName(rawChicken);
 const chickenName=dept==='المضغوط'?'دجاج مضغوط':'دجاج شوايه';
 if(![chickenName,chickenName.replace('دجاج ','')].includes(c.name))return null;
 const m=parseMeasure(unit),f=c.fraction??m.fraction??(m.family==='chicken'?1:null);
 if(![.25,.5,.75,1].includes(f))return null;
 const r=portionName(rice);
 const explicitRice=/نفرين/.test(rice)?2:/[234] نفر/.test(rice)?Number(rice.match(/[234]/)[0]):r.fraction??(/نفر/.test(rice)?1:null);
 let error='';
 if(c.fraction!==null&&m.fraction!==null&&c.fraction!==m.fraction)error='الجزء المكتوب في اسم الصنف يختلف عن وحدة البيع';
 if(explicitRice!==null&&explicitRice!==f*4)error='كمية الرز المكتوبة تختلف عن معيار حجم الوجبة؛ راجع الصنف';
 if((dept==='المضغوط'&&rice.includes('ابيض'))||(dept==='الشوايه'&&rice.includes('مضغوط')))error='نوع الرز يختلف عن معيار الوجبة';
 const label={'.25':'ربع','0.25':'ربع','0.5':'نصف','0.75':'ثلاثة أرباع','1':'كامل'}[f];
 return {name:clean(label+' '+chickenName+' مع رز'),error};
}
function breadPortion(row,item){
 const breadName=n=>clean(n).replace(/(?:^| )(?:ال)?(?:كيس|حبه|حبات|رغيف|ارغفه|قطعه)(?= |$)/g,' ').replace(/\s+/g,' ').trim();
 const aliases=['خبز عيش','خبز العيش','الخبز العيش','عيش','العيش','خبز','الخبز'];
 const name=breadName(row.name);
 if(!aliases.includes(name))return {name:row.name,product:item.product_name,factor:1,error:''};
 const u=clean(row.unit),n=clean(row.name);
 const piece=/^(?:حبه|حبات|رغيف|ارغفه|قطعه|عدد)(?: خبز)?$/;
 const bag=/^(?:كيس|اكياس)(?: خبز)?$/;
 const fromName=/(?:^| )(?:حبه|حبات|رغيف|ارغفه|قطعه)(?: |$)/.test(n)?'piece':/(?:^| )كيس(?: |$)/.test(n)?'bag':'';
 const fromUnit=piece.test(u)?'piece':bag.test(u)?'bag':'';
 const error=u&&!fromUnit?'وحدة الخبز غير معروفة؛ اختر حبة أو كيس':fromName&&fromUnit&&fromName!==fromUnit?'وحدة الخبز المكتوبة في الاسم تختلف عن وحدة البيع':'';
 return {name:item.product_name,product:item.product_name,factor:(fromUnit||fromName)==='piece'?.2:1,error,sourceUnit:row.unit|| (fromName==='piece'?'حبة':'كيس')};
}
export function salesPortion(row,item){
 const dept=clean(item.department),product=clean(item.product_name),baseUnit=clean(item.unit);
 if(dept==='المحروقات')return fuelPortion(row,item);
 if(dept==='الخبز'&&product==='خبز عيش')return breadPortion(row,item);
 if(['المضغوط','الشوايه'].includes(dept)&&product.includes(' مع رز')&&baseUnit==='وجبه'){
  const parsed=chickenRiceName(row.name,row.unit,dept);
  return {name:parsed?.name??row.name,product:item.product_name,factor:1,error:parsed?.error||'',compatible:!!parsed};
 }
 const broast=dept==='البروست'&&product==='ربع بروست مع التوابع';
 const grill=dept==='الشوايه'&&(product==='دجاج شوايه'||product==='دجاج الشوايه');
 const chicken=dept==='المضغوط'&&product==='دجاج مضغوط'&&baseUnit==='حبه';
 const serving=['الرز الابيض','المضغوط','المشكلات والملوخيه'].includes(dept)&&baseUnit==='نفر';
 if(!broast&&!grill&&!chicken&&!serving)return {name:row.name,product:item.product_name,factor:1,error:''};
 const rice=serving&&['رز مضغوط','رز ابيض'].includes(servingProductKey(product));
 // POS rice descriptions can include parenthesized serving sizes and takeaway labels.
 // These do not alter the approved rice recipe; meaningful ingredients still do.
 const riceName=rice?clean(row.name).replace(/[()（）\[\]–—-]/g,' ').replace(/(?:^| )(?:سفري|محلي|ساده|بدون دجاج)(?= |$)/g,' ').replace(/\s+/g,' ').trim():row.name;
 let original=portionName(riceName);
 // Some POS reports label the product only as 'ربع حبة' or 'نصف حبة'.
 const bare=parseMeasure(riceName);
 if(rice&&bare.family==='serving')original={name:product,fraction:bare.fraction,family:'serving'};
 const namedChicken=(grill||chicken)?chickenPortionProduct(item.department,row.name):null;
 // Explicit quarter/half in the product name is authoritative even if the POS uses a generic count unit.
 if(namedChicken)original={name:product,fraction:namedChicken.factor===1?original.fraction:namedChicken.factor,family:'chicken'};
 if((grill||chicken)&&bare.family==='chicken'&&bare.fraction!==null)original={name:product,fraction:bare.fraction,family:'chicken'};
 const base=portionName(item.product_name);
 let unit=parseMeasure(row.unit);
 if((grill||chicken)&&(/^(?:عدد|قطعه|صحن|وحده|حبات)$/.test(clean(row.unit))||(original.fraction!==null&&unit.family==='serving'&&unit.fraction===null)))unit={fraction:null,family:'',known:true};
 if(rice&&/^(?:عدد|صحن|وحده|وجبه)$/.test(clean(row.unit)))unit={fraction:null,family:'',known:true};
 let componentConflict=false;
 if(dept==='المشكلات والملوخيه'&&clean(row.name).includes(' مع ')){
  const parts=clean(row.name).split(' مع ');
  if(parts.length===2){
   const [a,b]=parts.map(portionName);
   componentConflict=a.fraction!==null&&b.fraction!==null&&a.fraction!==b.fraction;
   original={name:a.name+' مع '+b.name,fraction:a.fraction??b.fraction,family:a.family||b.family};
  }
 }

 const family=serving?'serving':'chicken';
 let name=original.name,canonical=base.name;
 if(broast&&['بروست','البروست','بروست مع التوابع','البروست مع التوابع'].includes(name))name=canonical;
 if(grill&&['دجاج','الدجاج','شوايه','الشوايه','دجاج شوايه','دجاج الشوايه','شوايه دجاج'].includes(name))name=canonical;
 if(chicken&&['دجاج','الدجاج','دجاج المضغوط','دجاج مضغوط','مضغوط'].includes(name))name=canonical;
 if(serving){
  name=servingProductKey(name);canonical=servingProductKey(canonical);
  if(dept==='المضغوط'&&canonical==='رز مضغوط'&&name==='رز')name=canonical;
  if(dept==='الرز الابيض'&&canonical==='رز ابيض'&&name==='رز')name=canonical;
 }
 const baseline=broast?0.25:(base.fraction??1);
 let error=componentConflict?'حدد حجم الوجبة المركبة بشكل موحد':'';
 if(!unit.known&&clean(row.unit)!==baseUnit)error='وحدة البيع غير معروفة لهذا المعيار؛ راجع الوحدة';
 if((unit.family&&unit.family!==family)||(original.family&&original.family!==family))error='وحدة البيع لا تتوافق مع وحدة معيار الصنف';
 if(unit.fraction!==null&&original.fraction!==null&&unit.fraction!==original.fraction)error='الجزء المكتوب في اسم الصنف يختلف عن وحدة البيع';
 // A generic unit such as "وجبة" describes the count, not the fraction of a chicken.
 const soldFraction=unit.fraction??original.fraction??baseline;
 if(broast&&unit.fraction===null&&original.fraction===null&&unit.family==='chicken')error='حدد جزء البروست المباع (ربع أو نصف أو كامل)';
 return {name,product:canonical,factor:soldFraction/baseline,error};
}
