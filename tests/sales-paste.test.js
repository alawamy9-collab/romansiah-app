import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildPasteCatalog,parseSalesPaste,matchSalesPaste,salesPastePayload} from '../src/sales-paste.js';
const recipe=(department,product_name,output_unit='حبة')=>({department,product_name,output_unit,is_active:true});
const departments=['الشاورما','المشروبات الساخنه','الفلافل','المقبلات','الخبز','الشوايه','الإضافات والنكهات','المشروبات البارده','المحروقات'];
const catalog=buildPasteCatalog(departments,[recipe('الشاورما','شاورما'),recipe('المحروقات','بيض (حبة)')]);
const date='2026-12-30',profile={id:'user',branch_id:'branch'};
test('Excel header, Arabic numbers, decimal and department routing',()=>{
 const rows=matchSalesPaste(parseSalesPaste('الصنف\tالكمية\nشاورما\t١٢\nشاي احمر\t٣٫٥\nسحاوق جبن نفر\t2\nدجاج شواية\t4\nخبز عيش\t2'),catalog);
 assert.ok(rows.every(x=>!x.error));
 assert.deepEqual(rows.map(x=>x.selected.department),['الشاورما','المشروبات الساخنه','المقبلات','الشوايه','الخبز']);
 assert.equal(rows[0].selected.unit,'صحن');assert.equal(rows[1].quantity,3.5);
});
test('scope and ambiguous products are never guessed',()=>{
 let rows=matchSalesPaste(parseSalesPaste('بيض (حبة)\t3\nمجهول\t5'),catalog);
 assert.equal(rows[0].candidates.length,2);assert.ok(rows[0].error&&rows[1].error);
 assert.throws(()=>salesPastePayload(rows,[],profile,date));
 rows=matchSalesPaste(parseSalesPaste('بيض (حبة)\t3'),catalog,'المحروقات');
 assert.equal(rows[0].selected.department,'المحروقات');
 assert.ok(matchSalesPaste(parseSalesPaste('شاورما\t3'),catalog,'الفلافل')[0].error);
});
test('duplicates combine, previous alias retained, unrelated data untouched',()=>{
 const rows=matchSalesPaste(parseSalesPaste('نفر ثوم\t2\nنفر ثوم\t3\nشاورما 12'),catalog);
 const old=[{department:'الإضافات والنكهات',product_name:'نفر ثوم',quantity:10,source_kind:'manual',sale_date:date}];
 const payload=salesPastePayload(rows,old,profile,date);
 assert.equal(payload.length,2);assert.equal(payload[0].quantity,5);assert.equal(payload[0].department,old[0].department);assert.equal(payload[1].unit,'صحن');
});
test('explicit department column and invalid amounts',()=>{
 const rows=matchSalesPaste(parseSalesPaste('القسم\tالصنف\tكمية المبيعات\nالمحروقات\tبيض (حبة)\t2\nالشاورما\tشاورما\t-5'),catalog);
 assert.equal(rows[0].selected.department,'المحروقات');assert.ok(rows[1].error);
});
test('full reversed POS export picks actual quantity and ignores total row',()=>{
 const text='الإجمالي\tسعر التجزئة\tالكمية الفعلية\tكمية المردود\tكمية البيع\tالوحدة\tالصنف\tمجموعة الصنف\n9,500\t500\t19\t2\t21\tسندوتش\tشاورما\tالشاورما\n600\t300\t2\t1\t3\tقلص\tشاي حليب\tالمشروبات الساخنة\n10,100\t\t\t\t\t\tالإجمالي\t';
 const rows=matchSalesPaste(parseSalesPaste(text),catalog);
 assert.equal(rows.length,2);assert.ok(rows.every(r=>!r.error));
 assert.deepEqual(rows.map(r=>r.quantity),[19,2]);
 assert.deepEqual(rows.map(r=>r.selected.department),['الشاورما','المشروبات الساخنه']);
 assert.deepEqual(salesPastePayload(rows,[],profile,date).map(p=>p.quantity),[19,2]);
});
test('eight-column headerless reports read both directions',()=>{
 const reverse='9,500\t500\t19\t2\t21\tصحن\tشاورما\tالشاورما';
 const forward='الشاورما\tشاورما\tصحن\t21\t2\t19\t500\t9,500';
 for(const data of [reverse,forward]){
  const rows=matchSalesPaste(parseSalesPaste(data),catalog);
  assert.equal(rows[0].quantity,19);assert.equal(rows[0].selected.department,'الشاورما');assert.equal(rows[0].error,'');
 }
});
test('fully returned rows have zero actual, never write gross or invalid zero',()=>{
 const rows=matchSalesPaste(parseSalesPaste('0\t500\t0\t2\t2\tصحن\tشاورما\tالشاورما'),catalog);
 assert.equal(rows[0].quantity,0);assert.equal(rows[0].error,'');assert.deepEqual(salesPastePayload(rows,[],profile,date),[]);
 assert.throws(()=>salesPastePayload(rows,[{department:'الشاورما',product_name:'شاورما',quantity:2,sale_date:date,source_kind:'manual'}],profile,date),/صفر/);
});

test('minor spelling and spaces match catalog automatically while saving canonical names',()=>{
 const c=buildPasteCatalog(['الشاورما','المشروبات الساخنه'],[recipe('الشاورما','شاورما عربي أبو 500','سندوتش'),recipe('الشاورما','شاورما صاروخ أبو 700','سندوتش')]);
 const rows=matchSalesPaste(parseSalesPaste('شاورما  عربي ابو٥٠٠\t2\nشورما صاروخ أبو 700\t3\nشاهي أحمر\t4'),c);
 assert.deepEqual(rows.map(r=>r.selected?.product_name),['شاورما عربي أبو 500','شاورما صاروخ أبو 700','شاي أحمر']);
 assert.deepEqual(rows.map(r=>r.matchType),['format','approximate','approximate']);
 assert.ok(rows.every(r=>!r.error));
 assert.deepEqual(salesPastePayload(rows,[],profile,date).map(p=>p.product_name),['شاورما عربي أبو 500','شاورما صاروخ أبو 700','شاي أحمر']);
});
test('different numeric variants, sizes, ingredients and unrelated names are not guessed',()=>{
 const c=buildPasteCatalog(['الشاورما','المحروقات'],[recipe('الشاورما','شاورما عربي أبو 500'),recipe('المحروقات','تونه كبير'),recipe('المحروقات','فلافل مع الجبن')]);
 for(const input of ['شاورما عربي أبو 450','تونه صغير','فلافل مع البيض','شاورما صاروخ أبو 500','أرز حضرمي']){
  const result=matchSalesPaste(parseSalesPaste(input+'\t3'),c)[0];
  assert.ok(result.error,input);assert.equal(result.selected,undefined);
 }
});
test('exact name wins, ambiguous minor typos require a choice, department filter respected',()=>{
 const c=[{department:'المحروقات',product_name:'فاصوليا',unit:'علبة'},{department:'المحروقات',product_name:'فاصوليه',unit:'علبة'},{department:'الشاورما',product_name:'شاورما عربي أبو 500',unit:'سندوتش'}];
 const exact=matchSalesPaste(parseSalesPaste('فاصوليا\t5'),c)[0];assert.equal(exact.matchType,'exact');
 const ambiguous=matchSalesPaste(parseSalesPaste('فاصولي\t5'),c)[0];assert.equal(ambiguous.candidates.length,2);assert.ok(ambiguous.error);
 const chosen=matchSalesPaste(parseSalesPaste('فاصولي\t5'),c,'',{1:'المحروقات\0فاصوليا'})[0];assert.equal(chosen.selected.product_name,'فاصوليا');
 assert.ok(matchSalesPaste(parseSalesPaste('شورما عربي أبو 500\t3'),c,'المحروقات')[0].error);
});

const portionCatalog=buildPasteCatalog(['البروست','الشوايه','الرز الأبيض','المضغوط','المشكلات والملوخية'],[
 recipe('البروست','ربع بروست مع التوابع','وجبة'),
 recipe('الشواية','دجاج شوايه','وحدة بيع'),
 {...recipe('الرز الأبيض','رز أبيض','نفر'),output_quantity:5.5},
 {...recipe('المضغوط','رز مضغوط','نفر'),output_quantity:5.5},
 recipe('المضغوط','دجاج مضغوط','حبة'),
 {...recipe('المشكلات والملوخية','مشكل','نفر'),output_quantity:3.5},
 {...recipe('المشكلات والملوخية','ملوخية','نفر'),output_quantity:2},
]);
function portionRows(lines){return matchSalesPaste(parseSalesPaste('مجموعة الصنف\tالصنف\tالوحدة\tالكمية الفعلية\n'+lines.join('\n')),portionCatalog);}
test('broast quarter plate is the standard, half and whole are multiples of it',()=>{
 const rows=portionRows(['البروست\tربع بروست مع التوابع\tوجبة\t10','البروست\tبروست\tربع\t4','البروست\tنص بروست مع التوابع\tوجبة\t3','البروست\tبروست مع التوابع\tكامل\t2']);
 assert.ok(rows.every(r=>!r.error),JSON.stringify(rows));
 assert.deepEqual(rows.map(r=>r.standardQuantity),[10,4,6,8]);
 const payload=salesPastePayload(rows,[],profile,date);assert.equal(payload.length,1);assert.equal(payload[0].quantity,28);assert.equal(payload[0].unit,'وجبة');
});
test('grill quarter is a quarter of the whole and rice half serving is half a serving',()=>{
 const rows=portionRows(['الشوايه\tدجاج شوايه\tربع\t20','الشوايه\tنصف دجاج شوايه\tوحدة بيع\t3','الرز الأبيض\tرز أبيض\tنص نفر\t11','المضغوط\tنص نفر رز مضغوط\tنفر\t8','المشكلات والملوخية\tملوخية\tنصف نفر\t5']);
 assert.ok(rows.every(r=>!r.error),JSON.stringify(rows));
 assert.deepEqual(rows.map(r=>r.standardQuantity),[5,1.5,5.5,4,2.5]);
 const payload=salesPastePayload(rows,[],profile,date);assert.equal(payload[0].quantity,6.5);
});
test('fractional names and units do not silently disagree or change a recipe variant',()=>{
 const rows=portionRows(['البروست\tربع بروست مع التوابع\tنص\t2','البروست\tربع بروست بدون التوابع\tربع\t2','المضغوط\tدجاج مضغوط\tنص نفر\t2','الرز الأبيض\tرز أبيض\tكرتون\t2','المشكلات والملوخية\tمشكل فرن بدون ملوخية\tنص نفر\t2']);
 assert.ok(rows.every(r=>r.error),JSON.stringify(rows));
});
test('no conversion of unrelated sections or explicit half-serving recipes',()=>{
 const rows=matchSalesPaste(parseSalesPaste('الصنف\tالوحدة\tالكمية الفعلية\nنص نفر ثوم\tنص نفر\t4'),catalog,'الإضافات والنكهات');
 assert.equal(rows[0].standardQuantity,4);assert.equal(rows[0].portionFactor,1);
});

const fuelCatalog=buildPasteCatalog(['المحروقات'],[
 recipe('المحروقات','نفر فاصوليا مع البيض','نفر'),
 recipe('المحروقات','نص نفر فاصوليا مع البيض','نص نفر'),
 recipe('المحروقات','علبة فاصوليا مع البيض','علبة'),
 recipe('المحروقات','نصف علبة فاصوليا مع البيض','نصف علبة'),
 recipe('المحروقات','نفر الكبده','نفر'),
 recipe('المحروقات','سداسي','نفر'),
]);
test('fuel POS item name distinguishes four independently standardized units',()=>{
 const rows=matchSalesPaste(parseSalesPaste('الصنف\tالوحدة\tالكمية الفعلية\nنصف نفر فاصوليا مع البيض\tنفر\t10\nنص علبه فاصوليا مع البيض\tعلبة\t8\nعلبة فاصوليا مع البيض\tعلبة\t4\nنفر فاصوليا مع البيض\tنفر\t3'),fuelCatalog,'المحروقات');
 assert.ok(rows.every(r=>!r.error),JSON.stringify(rows));
 assert.deepEqual(rows.map(r=>r.selected.product_name),['نص نفر فاصوليا مع البيض','نصف علبة فاصوليا مع البيض','علبة فاصوليا مع البيض','نفر فاصوليا مع البيض']);
 assert.deepEqual(rows.map(r=>r.standardQuantity),[10,8,4,3]);
 assert.equal(rows[1].sourceUnit,'نصف علبة');
 assert.deepEqual(salesPastePayload(rows,[],profile,date).map(p=>p.quantity),[10,8,4,3]);
});
test('fuel unit column disambiguates generic name, derives halves only from approved full standards',()=>{
 const rows=matchSalesPaste(parseSalesPaste('الصنف\tالوحدة\tالكمية الفعلية\nفاصوليا مع البيض\tنص علبه\t12\nفاصوليا مع البيض\tنفر\t2\nكبده\tنص نفر\t3\nسداسي\tنص نفر\t4'),fuelCatalog,'المحروقات');
 assert.equal(rows[0].selected.product_name,'نصف علبة فاصوليا مع البيض');
 assert.equal(rows[1].selected.product_name,'نفر فاصوليا مع البيض');
 assert.ok(rows[2].error);
 assert.equal(rows[3].selected.product_name,'نص نفر سداسي');assert.equal(rows[3].standardQuantity,4);
 const unsupported=matchSalesPaste(parseSalesPaste('كبده\tنص علبه\t3'),fuelCatalog,'المحروقات')[0];assert.ok(unsupported.error);
 const ambiguous=matchSalesPaste(parseSalesPaste('فاصوليا مع البيض\t5'),fuelCatalog,'المحروقات')[0];
 assert.equal(ambiguous.candidates.length,4);assert.ok(ambiguous.error);
});
test('fuel word order and half-label spelling do not change the approved material quantity',()=>{
 const rows=matchSalesPaste(parseSalesPaste('فاصوليا مع البيض نصف علبة\t12'),fuelCatalog,'المحروقات');
 assert.equal(rows[0].selected.product_name,'نصف علبة فاصوليا مع البيض');
 const saved=salesPastePayload(rows,[],profile,date)[0];assert.equal(saved.quantity,12);
 // Approved half-can recipe: 1 whole egg + 0.5 can for each sale.
 assert.equal(saved.quantity*1,12);assert.equal(saved.quantity*0.5,6);
});

