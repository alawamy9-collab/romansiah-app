import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseSalesPaste,matchSalesPaste,buildPasteCatalog} from '../src/sales-paste.js';
import {buildPosImport,summarizePos} from '../src/pos-sales.js';
const date='2026-12-30',catalog=buildPasteCatalog(['الشاورما'],[{department:'الشاورما',product_name:'شاورما',output_unit:'صحن',output_quantity:1,is_active:true,manufacturing_recipe_materials:[{material_name:'صدور دجاج',standard_quantity:100}]}]);
const header='الإجمالي\tسعر التجزئة\tالكمية الفعلية\tكمية المردود\tكمية البيع\tالوحدة\tالصنف\tمجموعة الصنف\n';
test('unknown item and group are approved commercially, never invent a consumption standard',()=>{
 const rows=matchSalesPaste(parseSalesPaste(header+'9500\t500\t19\t2\t21\tصحن\tشاورما\tالشاورما\n1200\t300\t4\t1\t5\tحبة\tوجبة جديدة\tمجموعة جديدة\n10700\t\t\t\t\t\tالإجمالي\t'),catalog,'',{}, {allowNew:true});
 assert.equal(rows.length,2);assert.ok(rows.every(r=>!r.error));assert.equal(rows[1].newItem,true);
 const data=buildPosImport(rows,[],'',date);
 assert.equal(data[0].line_total,9500);assert.equal(data[0].gross_quantity,21);assert.equal(data[0].returned_quantity,2);assert.equal(data[0].mapped_quantity,19);assert.equal(data[0].has_standard,true);
 assert.equal(data[1].group_name,'مجموعة جديدة');assert.equal(data[1].line_total,1200);assert.equal(data[1].mapped_quantity,null);assert.equal(data[1].has_standard,false);
 assert.equal(summarizePos(data).revenue,10700);
});
test('multiple prices preserve source breakdown; missing prices are not invented',()=>{
 const rows=matchSalesPaste(parseSalesPaste(header+'600\t300\t2\t0\t2\tصحن\tشاورما\tالشاورما\n400\t400\t1\t0\t1\tصحن\tشاورما\tالشاورما\n\t\t1\t0\t1\tصحن\tشاورما\tالشاورما'),catalog,'',{}, {allowNew:true});
 const data=buildPosImport(rows,[],'',date);
 assert.equal(data.length,1);assert.equal(data[0].actual_quantity,4);assert.equal(data[0].unit_price,null);assert.equal(data[0].line_total,null);assert.equal(data[0].details.length,3);assert.equal(summarizePos(data).revenue,1000);assert.equal(summarizePos(data).unknownPrice,1);
});
test('new group requires group or selected scope, and scope does not route other groups wrongly',()=>{
 assert.ok(matchSalesPaste(parseSalesPaste('وجبة جديدة\t3'),catalog,'',{}, {allowNew:true})[0].error);
 assert.equal(matchSalesPaste(parseSalesPaste('وجبة جديدة\t3'),catalog,'الشاورما',{}, {allowNew:true})[0].newItem,true);
 assert.ok(matchSalesPaste(parseSalesPaste('مجموعة جديدة\tوجبة جديدة\t3'),catalog,'الشاورما',{}, {allowNew:true})[0].error);
});
