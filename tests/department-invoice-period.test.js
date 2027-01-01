import test from 'node:test';
import assert from 'node:assert/strict';
import {departmentPeriodBounds,departmentPeriodEntryDay,departmentPeriodRows} from '../src/department-invoice-period.js';
import {makeManufacturingPeriod} from '../src/manufacturing-period.js';
const today='2027-01-01';
const p=makeManufacturingPeriod(today);
test('all four filters use inclusive bounds and do not include future days',()=>{
 assert.deepEqual(departmentPeriodBounds(p,today),{valid:true,from:today,to:today});
 assert.deepEqual(departmentPeriodBounds({...p,mode:'all'},today),{valid:true,from:null,to:today});
 assert.deepEqual(departmentPeriodBounds({...p,mode:'month',month:'2026-12'},today),{valid:true,from:'2026-12-01',to:'2026-12-31'});
 assert.deepEqual(departmentPeriodBounds({...p,mode:'month',month:'2027-01'},today),{valid:true,from:today,to:today});
 assert.deepEqual(departmentPeriodBounds({...p,mode:'range',from:'2026-12-28',to:'2026-12-31'},today),{valid:true,from:'2026-12-28',to:'2026-12-31'});
 assert.equal(departmentPeriodBounds({...p,mode:'range',from:'2026-12-31',to:'2026-12-28'},today).valid,false);
 assert.equal(departmentPeriodBounds({...p,day:'2027-01-02'},today).valid,false);
 assert.equal(departmentPeriodEntryDay({...p,mode:'month',month:'2026-12'},today,today),'2026-12-31');
});
test('period records are separated by day and physical department, and final snapshots stay unchanged',()=>{
 const rows=departmentPeriodRows([
 {id:'a',match_date:'2026-12-30',department:'البروست',expected:[{number:'101',source:'manual'},{number:'102',source:'app'}],status:'draft',physical_count:2},
 {id:'b',match_date:'2026-12-31',department:'البروست',expected:[{number:'101',source:'app'}],status:'approved',physical_count:1},
 ],[
 {match_date:'2026-12-30',department:'البروست',numbers:['101','103']},
 {match_date:'2026-12-30',department:'الشاورما',numbers:['103']},
 {match_date:'2026-12-31',department:'البروست',numbers:['101','105']},
 {match_date:'2027-01-01',department:'البروست',numbers:['101']},
 ]);
 assert.equal(rows.length,4);
 assert.equal(rows.find(r=>r.key==='a').systemCount,2);
 assert.equal(rows.find(r=>r.key==='b').systemCount,1);
 assert.equal(rows[0].match_date,'2027-01-01');
 assert.equal(rows[0].status,'pending');
 assert.equal(rows[0].systemCount,1);
 assert.equal(rows.find(r=>r.department==='الشاورما').systemCount,1);
});
