import test from 'node:test';
import assert from 'node:assert/strict';
import {operationalInvoiceSales,isRecordedSale} from '../src/operational-invoice-sales.js';
import {physicalServingCount} from '../src/sales-packaging.js';
test('invoice lines stay distinct from POS, convert bread units, and deduplicate by line ID',()=>{
 const a={id:'a',invoice_id:'i1',invoice_type:'nutrition',sale_date:'2027-01-01',product_name:'خبز عيش',quantity:3,unit:'حبه',category:'الخبز'};
 const b={...a,id:'b',invoice_id:'i2',invoice_type:'delivery',quantity:2,unit:'كيس'};
 const rows=operationalInvoiceSales([a,a,b],[]);
 assert.equal(rows.length,2);assert.ok(Math.abs(rows[0].quantity-.6)<1e-9);assert.equal(rows[1].quantity,2);
 assert.equal(rows[0].source_kind,'invoice');assert.equal(rows[0].invoice_type,'nutrition');assert.ok(rows.every(isRecordedSale));
 assert.equal(physicalServingCount(rows[0]),3);
});
test('unrecognized invoice products remain visible without inventing a manufacturing recipe',()=>{
 const rows=operationalInvoiceSales([{id:'x',quantity:1,unit:'قلص',product_name:'عصير مجهول',category:'العصائر الرئيسية'}],[]);
 assert.equal(rows[0].department,'العصائر');assert.equal(rows[0].invoice_unmatched,true);
});
