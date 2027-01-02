import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSalesPaste,matchSalesPaste} from '../src/sales-paste.js';
import {buildPosImport,summarizePos,posSalesStatus} from '../src/pos-sales.js';
test('service sales retain prices and quantities without a manufacturing standard or stock usage',()=>{
 const raw='خدمة العصر للزبون\tعصر 200\tحبة\t1\t0\t1\t200\t200\nطباخه\tطباخه 2\tطباخة\t4\t0\t4\t400\t1600';
 const matched=matchSalesPaste(parseSalesPaste(raw),[],'',{}, {allowNew:true});
 assert(matched.every(r=>r.isService&&!r.error&&r.newItem));
 const sales=buildPosImport(matched,[],'','2027-01-01');
 assert(sales.every(r=>!r.has_standard&&r.mapped_department===null&&r.mapped_quantity===null));
 assert.equal(summarizePos(sales).serviceCount,2);assert.equal(summarizePos(sales).missingStandard,0);assert.equal(summarizePos(sales).revenue,1800);
 assert.match(posSalesStatus(sales[0]),/خدمية/);
 assert.equal(matchSalesPaste(parseSalesPaste(raw),[],'الفلافل',{}, {allowNew:true})[0].error,'المجموعة خارج القسم المختار؛ اختر كل الأقسام');
});
