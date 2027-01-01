import test from 'node:test';
import assert from 'node:assert/strict';
import {REPORT_CATALOG,accessibleReports,SPECIAL_REPORTS} from '../src/report-catalog.js';
import {departmentMatchReportRow,departmentReportTotals} from '../src/department-invoice-report.js';
const numbers=ids=>ids.map(number=>({number,item:'',quantity:null}));
test('report catalog includes every active operational module and existing report section',()=>{
 const ids=REPORT_CATALOG.map(x=>x.id);
 for(const id of ['all','delivery','nutrition','warehouse','finance','purchases','cashboxes','violations','customers','sales','manufacturing','warehouse_management','cashier_reconciliation','department_invoice_matches','wallets','team_messages','catalog'])assert.ok(ids.includes(id),id);
 assert.equal(new Set(ids).size,ids.length);
 for(const id of SPECIAL_REPORTS)assert.ok(ids.includes(id));
 assert.deepEqual(accessibleReports(id=>id==='department_invoice_matches').map(x=>x.id),['all','department_invoice_matches']);
});
test('count-only approval never falsely reports unchecked invoice numbers as missing',()=>{
 const row=departmentMatchReportRow({expected:numbers(['1','2','3']),actual:[],physical_count:3,verification_mode:'count',status:'approved'});
 assert.equal(row.result,'مطابقة بالعدد');assert.equal(row.systemCount,3);assert.equal(row.physicalCount,3);assert.equal(row.checked,null);assert.deepEqual(row.missing,[]);
});
test('completed discrepancy, unfinished check and cancelled rows are distinct in aggregate',()=>{
 const expected=numbers(['1','2','3']);
 const a=departmentMatchReportRow({expected,actual:numbers(['1','9']),physical_count:2,verification_mode:'numbers',status:'approved'});
 const b=departmentMatchReportRow({expected,actual:numbers(['1']),physical_count:2,verification_mode:'numbers',status:'draft'});
 const c=departmentMatchReportRow({...a,status:'cancelled'});
 assert.deepEqual(a.missing,['2','3']);assert.deepEqual(a.extra,['9']);assert.equal(a.net,-1);
 assert.deepEqual(b.missing,[]);assert.deepEqual(b.pending,['2','3']);
 assert.deepEqual(departmentReportTotals([a,b,c]),{records:3,approved:1,matched:0,differences:1,drafts:1,cancelled:1,system:3,physical:2,missing:2,extra:1});
});
test('legacy approvals preserve original line differences',()=>{
 const row=departmentMatchReportRow({expected:[{number:'1',item:'أ',quantity:2}],actual:[{number:'1',item:'أ',quantity:1}],verification_mode:'legacy',status:'approved'});
 assert.equal(row.result,'معتمدة بفروقات');assert.equal(row.method,'الطريقة السابقة');
});
