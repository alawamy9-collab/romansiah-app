import test from 'node:test';
import assert from 'node:assert/strict';
import {departmentMatchAllowed,isProtectedMatch} from '../src/department-match-access.js';
const employee={id:'a',role:'employee',is_active:true},manager={id:'b',role:'manager',is_active:true},owner={id:'c',role:'owner',is_active:true};
const scopes={edit:{own:true,others:false},delete:{own:false,others:true}};
test('draft edit/delete respects own and other permissions',()=>{
 const draft={status:'draft',created_by:'a'};
 assert.equal(departmentMatchAllowed(employee,draft,'edit',scopes),true);
 assert.equal(departmentMatchAllowed(employee,draft,'delete',scopes),false);
 assert.equal(departmentMatchAllowed(manager,draft,'edit',scopes),false);
 assert.equal(departmentMatchAllowed(manager,draft,'delete',scopes),true);
});
test('approved, cancelled, and previously approved drafts can only be modified by general manager',()=>{
 for(const row of [{status:'approved'},{status:'cancelled'},{status:'draft',approved_at:'2027-01-01'}]){
  assert.equal(isProtectedMatch(row),true);
  for(const action of ['edit','delete']){assert.equal(departmentMatchAllowed(employee,row,action,scopes),false);assert.equal(departmentMatchAllowed(manager,row,action,scopes),false);assert.equal(departmentMatchAllowed(owner,row,action,scopes),true)}
 }
 assert.equal(departmentMatchAllowed({...owner,is_active:false},{status:'approved'},'edit',scopes),false);
});
