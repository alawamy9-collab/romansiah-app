import test from 'node:test';
import assert from 'node:assert/strict';
import {parseInvoiceLines,compareInvoices} from '../src/department-invoice-core.js';
import {cashierSmsText} from '../src/cashier-sms.js';
test('invoice reconciliation identifies missing, extra, changed and duplicate bills',()=>{
 const e=parseInvoiceLines('1 | بروست | 2\n2 | دجاج | 1\n3 | خبز | 3\n4 | رز | 1');
 const a=parseInvoiceLines('1 | بروست | 2\n3 | خبز | 1\n4 | رز | 1\n4 | رز | 1\n5 | شاي | 1');
 const r=compareInvoices(e,a);assert.deepEqual(r.rows.map(x=>x.status),['مطابقة','ناقصة','اختلاف الأصناف أو الكميات','مكررة','زيادة']);assert.equal(r.expected,4);assert.equal(r.actual,4);
});
test('cashier SMS includes each wallet, extras and difference but omits sales total',()=>{
 const r=cashierSmsText({cashier_name:'يعقوب',id:'internal-uuid',reconciliation_number:1,reconciliation_date:'2026-12-31',sales:12345678,amounts:{cash:123,jeeb:456,jawali:789,returns:10},extras:[{description:'بند آخر',amount:20}],total_credits:1398,difference:-12});
 assert.ok(r.includes('رقم المطابقة: 1'));assert.ok(!r.includes('internal-uuid'));assert.ok(r.includes('جيب'));assert.ok(r.includes('العجز: 12'));assert.ok(r.includes('بند آخر'));assert.ok(!r.includes('12,345,678'));assert.ok(!r.includes('إجمالي المبيعات'));
});
