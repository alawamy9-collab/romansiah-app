import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cashboxCounterNet,cashboxCounterEntry} from '../src/cashbox-counter-movements.js';
const rows=[
 {line_id:'a',cash_box_id:'salman',source_cash_box_name:'أيهم',voucher_date:'2026-12-29',voucher_type:'receipt',amount:100000,description:'نقدا',voucher_number:'PAY-63'},
 {line_id:'b',cash_box_id:'other',voucher_date:'2026-12-29',voucher_type:'receipt',amount:196100},
 {line_id:'c',cash_box_id:'salman',voucher_date:'2026-12-30',voucher_type:'payment',amount:500}
];
test('counterparty gets only their line amount and proper polarity',()=>{
 assert.equal(cashboxCounterNet(rows,'salman',null,'2026-12-29'),100000);
 assert.equal(cashboxCounterNet(rows,'salman'),99500);
 assert.equal(cashboxCounterNet(rows,'salman','2026-12-30'),-500);
 const e=cashboxCounterEntry(rows[0]);
 assert.equal(e.credit,100000);assert.equal(e.debit,0);
 assert.equal(e.details,'أيهم — نقدا');assert.equal(e.number,'PAY-63');
 assert.equal(cashboxCounterEntry(rows[2]).debit,500);
});
