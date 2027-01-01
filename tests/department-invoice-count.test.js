import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSystemInvoiceNumbers,countInvoiceResult} from '../src/department-invoice-core.js';
test('system import counts distinct IDs, normalizes Arabic digits and preserves leading zeros',()=>{
 const rows=parseSystemInvoiceNumbers('رقم الفاتورة\tالصنف\n٠٠١\tبروست\n001\tمشروب\n002\n۰۰۳');
 assert.deepEqual(rows.map(x=>x.number),['001','002','003']);
 assert.throws(()=>parseSystemInvoiceNumbers('غير معروف'),/غير صالح/);
});
test('equal physical count requires no fabricated checked invoices',()=>{
 const expected=parseSystemInvoiceNumbers('1\n2\n3');
 const r=countInvoiceResult(expected,[],3);assert.equal(r.mode,'count');assert.equal(r.complete,true);assert.equal(r.checkedCount,0);
});
test('shortage only complete after checking every physical invoice; extra invoice supported',()=>{
 const expected=parseSystemInvoiceNumbers('1\n2\n3\n4');
 let r=countInvoiceResult(expected,parseSystemInvoiceNumbers('2'),3);
 assert.equal(r.complete,false);assert.equal(r.difference,-1);assert.deepEqual(r.missing,['1','3','4']);
 r=countInvoiceResult(expected,parseSystemInvoiceNumbers('1\n2\n9'),3);
 assert.equal(r.complete,true);assert.deepEqual(r.missing,['3','4']);assert.deepEqual(r.extra,['9']);
 assert.equal(countInvoiceResult(expected,[],0).complete,true);
 assert.equal(countInvoiceResult(expected,[],null).complete,false);
});

import {canonicalTicketDepartment,manualSystemRows,appSystemRows,mergeSystemInvoiceSources,systemSourceKey} from '../src/department-invoice-core.js';
test('app tickets merge into each real printing department without duplicate numbers',()=>{
 const feed=[{department:'البروست',number:'151'},{department:'الشاورما',number:'151'},{department:'البروست',number:'152'},{department:'البروست',number:'152'}];
 const broast=mergeSystemInvoiceSources(parseSystemInvoiceNumbers('١٥١\n900'),appSystemRows(feed,'البروست'));
 assert.deepEqual(broast.map(r=>[r.number,r.source]),[['151','both'],['900','manual'],['152','app']]);
 assert.equal(countInvoiceResult(broast,[],3).complete,true);
 assert.equal(mergeSystemInvoiceSources([],appSystemRows(feed,'الشاورما')).length,1);
 assert.deepEqual(mergeSystemInvoiceSources(manualSystemRows(broast),[]).map(r=>r.number),['151','900']);
 assert.equal(canonicalTicketDepartment('المشويات'),'الشوايه');
 assert.equal(canonicalTicketDepartment('العصائر الرئيسية'),'المشروبات البارده');
 assert.equal(systemSourceKey(appSystemRows(feed,'البروست')),'151\n152');
});
