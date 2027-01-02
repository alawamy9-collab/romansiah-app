import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const owner='11111111-1111-1111-1111-111111111111', root='22222222-2222-2222-2222-222222222222', supplier='33333333-3333-3333-3333-333333333333', debit='44444444-4444-4444-4444-444444444444', other='55555555-5555-5555-5555-555555555555';
await db.exec(`
create role anon; create role authenticated;
create schema auth; create schema romansiah_private;
create function auth.uid() returns uuid language sql stable as $$select '${owner}'::uuid$$;
create function romansiah_private.authorized_invoice_issue_date(date) returns date language sql as $$select coalesce($1,current_date)$$;
create function has_item_permission(text,text,text,uuid) returns boolean language sql as $$select true$$;
create table profiles(id uuid primary key,branch_id uuid,department_id uuid,cash_box_id uuid,is_active boolean);
insert into profiles values ('${owner}','${owner}',null,null,true);
create table chart_of_accounts(id uuid primary key,branch_id uuid,account_code text,account_name text,account_type text,is_active boolean,parent_id uuid);
insert into chart_of_accounts values
 ('${root}','${owner}','LIAB-SUPPLIERS','الموردين','liabilities',true,null),
 ('${supplier}','${owner}','SUP','مورد','liabilities',true,'${root}'),
 ('${debit}','${owner}','AST-MISC-001','مصروفات ومشتريات متنوعة','assets',true,null),
 ('${other}','${other}','OTHER','مورد آخر','liabilities',true,'${root}');
create table invoices(id uuid default gen_random_uuid() primary key,branch_id uuid not null,department_id uuid,cash_box_id uuid,created_by uuid,invoice_type text not null,purchase_kind text not null,status text,customer_name text,notes text,total numeric,invoice_number text,issue_date date,payment_method text not null,updated_at timestamptz default now());
create table invoice_items(id uuid default gen_random_uuid() primary key, invoice_id uuid references invoices(id) on delete cascade,item_name text,quantity numeric,unit text,unit_price numeric,line_total numeric generated always as (quantity*unit_price) stored);
create table journal_entries(id uuid default gen_random_uuid() primary key,entry_number bigint generated always as identity,branch_id uuid,entry_date date,description text,total_amount numeric,created_by uuid);
create table journal_entry_lines(id uuid default gen_random_uuid() primary key,journal_entry_id uuid references journal_entries(id) on delete cascade,account_id uuid references chart_of_accounts(id),entry_side text,amount numeric,unique(journal_entry_id,entry_side));
create sequence invoice_number_seq;
`);
await db.exec(await readFile(new URL('../supabase/migrations/20270102192714_credit_purchase_supplier_journal.sql',import.meta.url),'utf8'));
const q=async(sql,params=[])=>(await db.query(sql,params)).rows;
const items=JSON.stringify([{item_name:'خبز عربي',quantity:4,unit:'حبة',unit_price:100}]);
const create=(account)=>q('select create_credit_purchase_invoice(current_date,null,$1::jsonb,$2::uuid) as result',[items,account]);
await assert.rejects(create(other),/اختر حساب مورد/);
const [{result:invoice}]=await create(supplier);
const [row]=await q('select * from invoices where id=$1',[invoice.id]);assert.equal(row.cash_box_id,null);assert.equal(row.customer_name,'مورد');
const ledger=()=>q('select l.account_id,l.entry_side,l.amount::text from journal_entry_lines l join journal_entries j on j.id=l.journal_entry_id where j.source_purchase_invoice_id=$1 order by entry_side',[invoice.id]);
assert.deepEqual(await ledger(),[{account_id:supplier,entry_side:'credit',amount:'400.00'},{account_id:debit,entry_side:'debit',amount:'400.00'}]);
await q('update invoice_items set quantity=5 where invoice_id=$1',[invoice.id]);
await q('update invoices set total=500 where id=$1',[invoice.id]);
assert.equal((await ledger())[0].amount,'500.00');
await assert.rejects(q("update invoices set payment_method='cash' where id=$1",[invoice.id]),/سند صرف/);
await q("update invoices set status='cancelled' where id=$1",[invoice.id]);assert.equal((await ledger()).length,0);
await q("update invoices set status='pending' where id=$1",[invoice.id]);assert.equal((await ledger()).length,2);
await q('delete from invoices where id=$1',[invoice.id]);assert.equal((await ledger()).length,0);
assert.equal((await q('select count(*)::int as n from journal_entry_lines'))[0].n,0);
console.log('Credit purchase: supplier branch validation, no cash box, debit/credit, edit, cancellation and deletion passed');
await db.close();
