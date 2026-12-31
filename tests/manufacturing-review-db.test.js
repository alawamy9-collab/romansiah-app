import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const sql=await fs.readFile(new URL('../supabase/migrations/20261231133653_manufacturing_form_review_workflow.sql',import.meta.url),'utf8');
test('review database enforces branch/manager access, draft isolation, approval validation and revision',async()=>{
 const db=new PGlite();
 const branch='10000000-0000-0000-0000-000000000001',other='10000000-0000-0000-0000-000000000002',manager='20000000-0000-0000-0000-000000000001',staff='20000000-0000-0000-0000-000000000002',outsider='20000000-0000-0000-0000-000000000003';
 const f={file:'test.pdf',department:'ق',product_name:'اختبار',output_quantity:1,output_unit:'حبة',rows:[['م',2,'جرام','','م',2,'جرام','ق','1','','raw']]};
 try{
  await db.exec(`create role authenticated; create role anon; create schema auth; create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon; create table public.branches(id uuid primary key); create table public.profiles(id uuid primary key,branch_id uuid references branches(id),is_active boolean,role text);grant select on public.profiles to authenticated;insert into branches values('${branch}'),('${other}');insert into profiles values('${manager}','${branch}',true,'manager'),('${staff}','${branch}',true,'employee'),('${outsider}','${other}',true,'manager');`);
  await db.exec(sql);
  const auth=async id=>{await db.exec('reset role; set role authenticated;');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
  await auth(manager);
  await db.query("insert into manufacturing_form_reviews(branch_id,form_key,draft,updated_by) values($1,$2,$3::jsonb,$4)",[branch,f.file,JSON.stringify(f),manager]);
  let r=(await db.query('select version,approved,updated_by from manufacturing_form_reviews')).rows[0];assert.equal(r.version,1);assert.equal(r.approved,null);assert.equal(r.updated_by,manager);
  const bad=structuredClone(f);bad.rows[0][9]='needs review';
  await assert.rejects(db.query('update manufacturing_form_reviews set draft=$1::jsonb,approved=$1::jsonb where version=1',[JSON.stringify(bad)]),/Unresolved/);
  await db.query('update manufacturing_form_reviews set approved=draft where version=1');
  r=(await db.query('select version,approved,approved_by from manufacturing_form_reviews')).rows[0];assert.equal(r.version,2);assert.equal(r.approved.rows[0][5],2);assert.equal(r.approved_by,manager);
  const newer=structuredClone(f);newer.rows[0][5]=3;
  assert.equal((await db.query('update manufacturing_form_reviews set draft=$1::jsonb where version=1 returning version',[JSON.stringify(newer)])).rows.length,0);
  await db.query('update manufacturing_form_reviews set draft=$1::jsonb where version=2',[JSON.stringify(newer)]);
  r=(await db.query('select version,draft,approved from manufacturing_form_reviews')).rows[0];assert.equal(r.version,3);assert.equal(r.draft.rows[0][5],3);assert.equal(r.approved.rows[0][5],2);
  await auth(staff);assert.equal((await db.query('select * from manufacturing_form_reviews')).rows.length,1);
  assert.equal((await db.query('update manufacturing_form_reviews set draft=$1::jsonb returning version',[JSON.stringify(newer)])).rows.length,0);
  await assert.rejects(db.query("insert into manufacturing_form_reviews(branch_id,form_key,draft,updated_by) values($1,$2,$3::jsonb,$4)",[branch,'other.pdf',JSON.stringify({...f,file:'other.pdf'}),staff]),/row-level security/);
  await auth(outsider);assert.equal((await db.query('select * from manufacturing_form_reviews')).rows.length,0);
  await db.exec('reset role;set role anon;');await assert.rejects(db.query('select * from manufacturing_form_reviews'),/permission denied/);
 }finally{await db.close()}
});
