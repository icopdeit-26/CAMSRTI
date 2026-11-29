// Human-operated activation, never CI or unattended execution. No secret output to logs.
import assert from 'node:assert/strict';
import {Client} from 'pg';
import {TLSSocket} from 'node:tls';
import {createHash} from 'node:crypto';
import {mkdtemp,chmod,rm,readdir,readFile,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {activationTargets} from './staging-activation-policy.mjs';

async function inspect(target,files){
 const client=new Client({connectionString:target.url.toString(),connectionTimeoutMillis:10000,statement_timeout:10000});
 try{
  await client.connect();
  const stream=client.connection.stream;
  assert.ok(stream instanceof TLSSocket&&stream.encrypted&&stream.authorized,'verified TLS socket required');
  const {rows}=await client.query("SELECT current_user AS role,current_database() AS db, NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication) AS safe FROM pg_roles WHERE rolname=current_user");
  assert.equal(rows[0]?.role,target.role);assert.equal(rows[0]?.db,'camsrti');
  if(target.purpose!=='operator')assert.equal(rows[0]?.safe,true);
  if(target.purpose==='operator'){
   const ledger=await client.query('SELECT filename,checksum FROM public._rti_schema_migrations');
   assert.equal(ledger.rows.length,files.size);
   for(const row of ledger.rows)assert.equal(row.checksum,files.get(row.filename));
   const state=await client.query("SELECT (SELECT count(*)::int FROM public.users) users,(SELECT count(*)::int FROM public.tenants) tenants,(SELECT count(*)::int FROM public.organizations) organizations,(SELECT count(*)::int FROM public.roles) roles,(SELECT count(*)::int FROM public.permissions) permissions,(SELECT count(*)::int FROM public.feature_flags) flags,(SELECT count(*)::int FROM public.programs) programs,(SELECT count(*)::int FROM public.cohorts) cohorts");
   assert.ok(Object.values(state.rows[0]??{}).length===8&&Object.values(state.rows[0]).every(n=>n===0),'empty migrated staging required');
   const core=await client.query("SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1::text[]) AND c.relrowsecurity AND c.relforcerowsecurity AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid)",[['students','graduation_records','certificates','alumni_profiles','competency_passports','enrollments','tenant_memberships','user_sessions','audit_events','journal_entries','journal_lines']]);
   assert.equal(core.rows[0]?.n,11);
  }else if(target.purpose==='runtime'){
   const r=await client.query("SELECT has_function_privilege(current_user,'cams_audit_private.append_event(jsonb)','EXECUTE') AND NOT has_schema_privilege(current_user,'public','CREATE') AND NOT has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') AND NOT has_table_privilege(current_user,'public._rti_schema_migrations','INSERT,UPDATE,DELETE,TRUNCATE') AS safe");
   assert.equal(r.rows[0]?.safe,true);
  }else{
   const r=await client.query("SELECT has_table_privilege(current_user,'public.audit_events','SELECT') AND NOT has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') AND NOT has_table_privilege(current_user,'public.users','SELECT') AND NOT has_schema_privilege(current_user,'public','CREATE') AS safe");
   assert.equal(r.rows[0]?.safe,true);
  }
  console.log(JSON.stringify({purpose:target.purpose,tls:'VERIFIED',identity:'PASS',checks:'PASS'}));
 }finally{await client.end();}
}

function run(args,env){
 const result=spawnSync(process.execPath,args,{stdio:'inherit',env});
 assert.equal(result.status,0,'activation subprocess failed');
}
async function main(){
 assert.ok(process.stdin.isTTY&&process.stdout.isTTY,'trusted interactive terminal required');
 const args=process.argv.slice(2);
 assert.ok(args.length===0||(args.length===1&&['--preflight-only','--with-fixtures'].includes(args[0])),'invalid activation option');
 const {targets}=activationTargets(process.env);
 run(['scripts/verify-migration-manifest.mjs'],process.env);
 const files=new Map();
 for(const name of (await readdir('drizzle')).filter(f=>f.endsWith('.sql')))files.set(name,createHash('sha256').update(await readFile(path.join('drizzle',name))).digest('hex'));
 assert.ok(files.size>0);
 for(const target of targets)await inspect(target,files);
 if(args[0]==='--preflight-only'){console.log('Staging preflight passed. No records created.');return;}
 const dir=await mkdtemp(path.join(await realpath(tmpdir()),'cams-activation-'));
 try{
  await chmod(dir,0o700);
  const env={...process.env,CAMS_BOOTSTRAP_INPUT_FILE:path.join(dir,'initial-admin.json'),CAMS_BOOTSTRAP_CONFIRM:'INITIAL_EMPTY_DATABASE'};
  run(['scripts/staging-prepare-admin.mjs'],env);
  // Invoke installed tsx directly, eliminating a manual delay or registry download after current TOTP entry.
  run(['--import','tsx','src/db/bootstrap.ts'],env);
  console.log('Human administrator bootstrap committed. Verify HTTPS login and user-owned MFA separately.');
  if(args[0]==='--with-fixtures'){
   run(['--import','tsx','src/db/staging-fixtures-cli.ts'],{...env,CAMS_STAGING_FIXTURE_CONFIRM:'SYNTHETIC_AFTER_BOOTSTRAP_V1'});
   console.log('Synthetic master data provisioned. Draft program approval and business UAT remain outstanding.');
  }
 }finally{await rm(dir,{recursive:true,force:true});}
}
main().catch(()=>{console.error('Activation stopped. Check protected environment, database identity, TLS, ledger and bootstrap state. If bootstrap committed before a later failure, do not rerun it. No credentials printed by this error handler.');process.exitCode=1;});
