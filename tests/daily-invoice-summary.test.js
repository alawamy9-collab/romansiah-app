import test from 'node:test';
import assert from 'node:assert/strict';
import {selectDailyInvoices,summarizeDailyInvoices} from '../src/daily-invoice-summary.js';
const line=(quantity,unit_price=1000,unit='ربع',name='بروست مع التوابع',line_total=quantity*unit_price)=>({item_name:name,quantity,unit,unit_price,line_total});
const invoice=(id,lines,entered=false,date='2026-12-31',status='printed')=>({id,invoice_items:lines,entered,issue_date:date,status,total:lines.reduce((n,l)=>n+l.line_total,0)});
test('four invoices with five broast merge to one row with total 5000',()=>{
 const invoices=[1,1,1,2].map((q,i)=>invoice(String(i),[line(q)]));
 const r=summarizeDailyInvoices(selectDailyInvoices(invoices,'2026-12-31'));
 assert.equal(r.invoiceCount,4);assert.equal(r.rows.length,1);assert.equal(r.rows[0].quantity,5);assert.equal(r.rows[0].unitPrice,1000);assert.equal(r.rows[0].total,5000);assert.equal(r.total,5000);
});
test('day scope omits entered, cancelled, draft, and other dates; all includes entered',()=>{
 const invoices=[invoice('1',[line(1)]),invoice('2',[line(2)],true),invoice('3',[line(5)],false,'2026-12-30'),invoice('4',[line(7)],false,'2026-12-31','cancelled'),invoice('5',[line(10)],false,'2026-12-31','draft')];
 assert.equal(summarizeDailyInvoices(selectDailyInvoices(invoices,'2026-12-31')).total,1000);
 assert.equal(summarizeDailyInvoices(selectDailyInvoices(invoices,'2026-12-31','all')).total,3000);
 assert.equal(summarizeDailyInvoices(selectDailyInvoices(invoices,'2026-12-31','entered')).total,2000);
});
test('distinct units and prices, exact source total and fractional quantities, duplicate invoice protection',()=>{
 const i=invoice('1',[line(.1,12.5),line(.2,12.5),line(1,1000),line(1,1000,'حبة'),line(1,1000,'ربع','بروست مع التوابع',900)]);
 const r=summarizeDailyInvoices([i,i]);
 assert.equal(r.invoiceCount,1);assert.equal(r.rows.length,3);assert.equal(r.rows.find(x=>x.unitPrice===12.5).quantity,.3);assert.equal(r.rows.find(x=>x.unitPrice===1000&&x.unit==='ربع').total,1900);assert.equal(r.total,2903.75);
});
