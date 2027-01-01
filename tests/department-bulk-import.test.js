import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDepartmentInvoicePaste,groupDepartmentInvoicePaste,makeDepartmentImportPlan,saveDepartmentImportPlan} from '../src/department-bulk-import.js';
const deps=['الأرز','البروست','الشاورما'];
test('both column orders, Arabic digits, headers and leading zeroes',()=>{
 const a=parseDepartmentInvoicePaste('الرقم\tمجموعة الصنف\n٣٤\tالأرز\n0045\tالأرز\n34\tالبورست');
 const b=parseDepartmentInvoicePaste('مجموعة الصنف\tالرقم\nالأرز\t٣٤\nالأرز\t0045\nالبورست\t34');
 assert.deepEqual(a,b);assert.equal(a.errors.length,0);assert.equal(a.rows[1].number,'0045');
 assert.equal(parseDepartmentInvoicePaste('34\tالأرز\nالشاورما\t35').rows.length,2);
 assert.equal(parseDepartmentInvoicePaste('الأرز\tفاسد\n99\tالأرز\tصنف').errors.length,2);
});
test('deduplicate inside department, never across departments, unmapped group requires choice',()=>{
 const {rows}=parseDepartmentInvoicePaste('الأرز\t34\nالارز\t٣٤\nالبورست\t34\nقسم جديد\t35');
 let g=groupDepartmentInvoicePaste(rows,deps);assert.equal(g.duplicates,1);assert.equal(g.groups.reduce((n,r)=>n+r.numbers.length,0),2);assert.equal(g.unknown.length,1);
 g=groupDepartmentInvoicePaste(rows,deps,{[g.unknown[0].key]:'الشاورما'});assert.equal(g.unknown.length,0);assert.deepEqual(g.groups.find(r=>r.department==='الشاورما').numbers,['35']);
});
test('append to manual source, merge app invoices, skip protected or started rows, retry duplicates safely',async()=>{
 const groups=[{department:'الأرز',numbers:['34','45']},{department:'البروست',numbers:['34']},{department:'الشاورما',numbers:['55']}];
 const record={department:'الأرز',id:'a',status:'draft',verification_mode:'numbers',expected:[{number:'12',source:'manual'},{number:'99',source:'app'}],actual:[],physical_count:null,updated_at:'t'};
 const records=[record,{department:'البروست',status:'approved'},{department:'الشاورما',status:'draft',verification_mode:'numbers',physical_count:3}];
 const plan=makeDepartmentImportPlan(groups,records,[{department:'الأرز',number:'45'},{department:'الأرز',number:'99'}]);
 assert.deepEqual(plan[0].expected.map(r=>[r.number,r.source]),[['12','manual'],['34','manual'],['45','both'],['99','app']]);assert.ok(plan[1].reason);assert.ok(plan[2].reason);
 const calls=[];const result=await saveDepartmentImportPlan({rpc:async(name,payload)=>{calls.push([name,payload]);return {data:'ok'}}},'2027-01-01',plan);
 assert.equal(calls.length,1);assert.equal(calls[0][0],'edit_department_invoice_match');assert.equal(calls[0][1].p_updated_at,'t');assert.equal(calls[0][1].p_status,'draft');assert.deepEqual(result.map(r=>r.status),['saved','skipped','skipped']);
 assert.match(makeDepartmentImportPlan(groups,[{...record,expected:plan[0].expected}],[])[0].reason,/موجودة مسبقًا/);
 const fresh=makeDepartmentImportPlan(groups,[],[]);const partial=await saveDepartmentImportPlan({rpc:async(_,p)=>p.p_department==='الأرز'?{error:{message:'conflict'}}:{data:'ok'}},'2027-01-01',fresh);assert.deepEqual(partial.map(r=>r.status),['error','saved','saved']);
});
