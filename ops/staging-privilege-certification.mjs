// Disposable PostgreSQL CI only. No external endpoints or persistent role changes.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {assertStagingDatabasePrivileges} from '../scripts/staging-database-privileges.mjs';

async function main(){
 const raw=process.env.CAMS_PG_TEST_URL;
 assert.equal(process.env.CI,'true');
 const target=new URL(raw??'');
 assert.ok(['postgres:','postgresql:'].includes(target.protocol)&&
   ['localhost','127.0.0.1'].includes(target.hostname)&&target.pathname==='/cams_ci',
   'Dedicated disposable CI database required');
 const pool=new Pool({connectionString:raw,max:1});
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  assert.equal((await client.query('SELECT current_database() AS db')).rows[0].db,'cams_ci');
  await client.query("SELECT set_config('cams.audit_runtime','cams_hostinger_ci',true)");
  await client.query(await readFile('ops/audit-append-gateway-candidate.sql','utf8'));
  await client.query(await readFile('ops/audit-reader-candidate.sql','utf8'));
  await client.query('CREATE ROLE cams_ci_fixture_owner NOLOGIN NOSUPERUSER NOBYPASSRLS');
  await client.query('CREATE TABLE public.cams_ci_privilege_probe(id integer)');
  await client.query('ALTER TABLE public.cams_ci_privilege_probe OWNER TO cams_ci_fixture_owner');
  for(const [role,purpose] of [['cams_hostinger_ci','runtime'],['cams_audit_reader','reader']]){
   await client.query('SET LOCAL ROLE '+role);
   await assertStagingDatabasePrivileges(client,purpose);
   await client.query('RESET ROLE');
  }
  const cases=[
   ['runtime','cams_hostinger_ci','GRANT CREATE ON SCHEMA public TO cams_hostinger_ci'],
   ['runtime','cams_hostinger_ci','GRANT UPDATE ON public.roles TO cams_hostinger_ci'],
   ['runtime','cams_hostinger_ci','GRANT INSERT ON public.feature_flags TO cams_hostinger_ci'],
   ['runtime','cams_hostinger_ci','GRANT UPDATE ON public._rti_schema_migrations TO cams_hostinger_ci'],
   ['runtime','cams_hostinger_ci','GRANT INSERT ON public.audit_events TO cams_hostinger_ci'],
   ['runtime','cams_hostinger_ci','GRANT cams_audit_gateway TO cams_hostinger_ci'],
   ['runtime','cams_hostinger_ci','GRANT cams_ci_fixture_owner TO cams_hostinger_ci'],
   ['runtime','cams_hostinger_ci','ALTER ROLE cams_hostinger_ci CREATEROLE'],
   ['reader','cams_audit_reader','GRANT SELECT ON public.programs TO cams_audit_reader'],
   ['reader','cams_audit_reader','GRANT cams_audit_gateway TO cams_audit_reader'],
   ['reader','cams_audit_reader','GRANT cams_ci_fixture_owner TO cams_audit_reader'],
   ['reader','cams_audit_reader','DROP POLICY cams_audit_reader_global ON public.audit_events'],
  ];
  for(const [purpose,role,mutation] of cases){
   await client.query('SAVEPOINT privilege_probe');
   await client.query(mutation);
   await client.query('SET LOCAL ROLE '+role);
   await assert.rejects(assertStagingDatabasePrivileges(client,purpose),/effective privilege separation/);
   await client.query('RESET ROLE');
   await client.query('ROLLBACK TO SAVEPOINT privilege_probe');
   await client.query('RELEASE SAVEPOINT privilege_probe');
  }
  await assert.rejects(assertStagingDatabasePrivileges(client,'unknown'),/Unknown database/);
  await client.query('ROLLBACK');
  console.log('PASS staging privilege separation: two valid roles and twelve negative grant, ownership, membership, flag and policy cases; all database changes rolled back');
 }finally{
  await client.query('ROLLBACK').catch(()=>undefined);
  client.release();
  await pool.end();
 }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
