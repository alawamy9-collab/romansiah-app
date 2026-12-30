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
