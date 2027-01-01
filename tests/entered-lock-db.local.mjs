import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {enteredLocked,documentEnteredLocked} from '../src/entered-lock.js';
const db=new PGlite();
await db.exec(`
create schema auth; create schema romansiah_private;
create role anon; create role authenticated;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table profiles(id uuid primary key,role text,is_active boolean);
create table invoices(id uuid primary key,entered boolean default false,entered_at timestamptz,entered_by uuid,total numeric,updated_at timestamptz,issue_date date);
create table invoice_items(id uuid primary key,invoice_id uuid references invoices on delete cascade,entered boolean default false,entered_at timestamptz,entered_by uuid,line_total numeric);
create table financial_vouchers(id uuid primary key,amount numeric,voucher_date date);
create table financial_voucher_lines(id uuid primary key,voucher_id uuid references financial_vouchers on delete cascade,entered boolean default false,entered_at timestamptz,entered_by uuid,amount numeric);
create table stock_daily_receipts(id uuid primary key,receipt_date date);
create table stock_daily_receipt_items(id uuid primary key,receipt_id uuid references stock_daily_receipts on delete cascade,entered boolean default false,entered_at timestamptz,entered_by uuid,quantity numeric);
grant select,insert,update,delete on all tables in schema public to authenticated;
insert into profiles values ('00000000-0000-0000-0000-000000000001','employee',true),('00000000-0000-0000-0000-000000000002','manager',true),('00000000-0000-0000-0000-000000000003','owner',true);
`);
await db.exec(await fs.readFile(new URL('../supabase/migrations/20270101010700_entered_record_lock.sql',import.meta.url),'utf8'));
const uid=n=>"'00000000-0000-0000-0000-"+String(n).padStart(12,'0')+"'";
const as=async n=>{await db.exec('reset role; set role authenticated');await db.exec("select set_config('request.jwt.claim.sub',"+uid(n)+",false)")};
await as(1);
await db.exec(`insert into invoices(id,total) values (${uid(11)},10),(${uid(12)},20);
insert into invoice_items(id,invoice_id,line_total) values (${uid(21)},${uid(11)},10),(${uid(22)},${uid(12)},10),(${uid(23)},${uid(12)},10);
insert into financial_vouchers values (${uid(13)},20,current_date);
insert into financial_voucher_lines(id,voucher_id,amount) values (${uid(24)},${uid(13)},10),(${uid(25)},${uid(13)},10);
insert into stock_daily_receipts values (${uid(14)},current_date);
insert into stock_daily_receipt_items(id,receipt_id,quantity) values (${uid(26)},${uid(14)},1),(${uid(27)},${uid(14)},1);`);
await assert.rejects(db.exec('update invoices set entered=true where id='+uid(11)),/للمدير فقط/);
await as(2);
for(const [table,id] of [['invoices',11],['invoice_items',22],['financial_voucher_lines',24],['stock_daily_receipt_items',26]])await db.exec('update '+table+' set entered=true,entered_at=now(),entered_by='+uid(2)+' where id='+uid(id));
for(const actor of [1,2]){
 await as(actor);
 for(const [table,id,update] of [['invoices',11,'total=99'],['invoice_items',22,'line_total=99'],['financial_voucher_lines',24,'amount=99'],['stock_daily_receipt_items',26,'quantity=99']]){
  for(const sql of ['update '+table+' set '+update+' where id='+uid(id),'update '+table+' set entered=false where id='+uid(id),'delete from '+table+' where id='+uid(id)])await assert.rejects(db.exec(sql),/مدير العام فقط/);
 }
 for(const [table,id] of [['invoices',12],['financial_vouchers',13],['stock_daily_receipts',14]])await assert.rejects(db.exec('delete from '+table+' where id='+uid(id)),/مدير العام فقط/);
 await assert.rejects(db.exec('delete from invoice_items where id='+uid(21)),/مدير العام فقط/);
 await assert.rejects(db.exec('insert into invoice_items(id,invoice_id,line_total) values ('+uid(28)+','+uid(11)+',2)'),/مدير العام فقط/);
 await assert.rejects(db.exec('update financial_vouchers set voucher_date=current_date+1 where id='+uid(13)),/مدير العام فقط/);
 await assert.rejects(db.exec("update profiles set role='owner' where id="+uid(actor)),/مدير العام فقط/);
}
await as(1);
await db.exec('update invoice_items set line_total=30 where id='+uid(23)+'; update invoices set total=40 where id='+uid(12));
await db.exec('update financial_voucher_lines set amount=30 where id='+uid(25)+'; update financial_vouchers set amount=40 where id='+uid(13));
await db.exec('update stock_daily_receipt_items set quantity=2 where id='+uid(27));
await assert.rejects(db.exec('update financial_vouchers set amount=999 where id='+uid(13)),/إجمالي السند/);
await db.exec('begin; update financial_vouchers set amount=45 where id='+uid(13)+'; insert into financial_voucher_lines(id,voucher_id,amount) values ('+uid(29)+','+uid(13)+',5); commit');
await as(3);
await db.exec('update invoices set total=99 where id='+uid(11)+'; update invoice_items set entered=false where id='+uid(22)+'; delete from financial_voucher_lines where id='+uid(24)+'; delete from stock_daily_receipt_items where id='+uid(26));
assert.equal(enteredLocked('manager',{entered:true}),true);
assert.equal(enteredLocked('owner',{entered:true}),false);
assert.equal(documentEnteredLocked('employee',{invoice_items:[{entered:true}]}),true);
console.log('Entered record lock: employee/manager edits, deletes, reversal, parent cascade, whole invoice insertion, forged marks and escalation blocked; unentered lines and owner remain editable.');
await db.close();
