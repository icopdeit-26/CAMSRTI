// CP-04G: operator-only production preflight. No DDL or data mutation.
import assert from 'node:assert/strict';
import {Client} from 'pg';
import {TLSSocket} from 'node:tls';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {assertStagingDatabasePrivileges} from './staging-database-privileges.mjs';

const directHost='ep-shiny-star-bi436oxo.c-5.ap-southeast-1.aws.neon.tech';
const pooledHost='ep-shiny-star-bi436oxo-pooler.c-5.ap-southeast-1.aws.neon.tech';
let step='release configuration';
const check=(ok,message)=>assert.ok(ok,message);
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
function target(raw,roles,hosts){
 const u=new URL(raw??'');
 check(['postgres:','postgresql:'].includes(u.protocol)&&hosts.includes(u.hostname)&&roles.includes(u.username)&&!!u.password&&u.pathname==='/camsrti'&&(!u.port||u.port==='5432')&&!u.hash,'target identity');
 check(u.searchParams.getAll('sslmode').length===1&&u.searchParams.get('sslmode')==='verify-full','TLS mode');
 check([...u.searchParams.keys()].every(k=>k==='sslmode'||k==='channel_binding')&&u.searchParams.getAll('channel_binding').length<=1&&(!u.searchParams.has('channel_binding')||['require','prefer'].includes(u.searchParams.get('channel_binding'))),'TLS options');
 return u;
}
async function withVerifiedClient(url,purpose,work){
 const client=new Client({connectionString:url.toString(),connectionTimeoutMillis:10000,query_timeout:15000});
 try{
  await client.connect();
  const socket=client.connection.stream;
  check(socket instanceof TLSSocket&&socket.encrypted&&socket.authorized,'verified TLS socket required');
  const {rows}=await client.query('SELECT current_database() AS db,current_user AS role');
  check(rows.length===1&&rows[0].db==='camsrti'&&rows[0].role===url.username,'server identity mismatch');
  if(purpose!=='operator')await assertStagingDatabasePrivileges(client,purpose);
  return await work(client);
 }finally{await client.end();}
}
async function main(){
 check(process.argv.length===2,'preflight is read-only; no apply argument');
 check(process.env.NODE_ENV==='production'&&process.env.CAMS_HOSTING_PROFILE==='hostinger-business'&&process.env.CAMS_DEPLOYMENT_STAGE==='production'&&process.env.APP_URL==='https://cams.rtiinstitute.id'&&process.env.APP_DOMAIN==='cams.rtiinstitute.id'&&process.env.NODE_TLS_REJECT_UNAUTHORIZED!=='0','production profile required');
 const expected=process.env.CAMS_EXPECTED_RELEASE_SHA??'';
 check(/^[0-9a-f]{40}$/.test(expected)&&git('rev-parse','HEAD')===expected&&git('status','--porcelain','--untracked-files=all')==='','clean approved release checkout required');
 const operator=target(process.env.CAMS_MIGRATION_DATABASE_URL,['cams_migrator'],[directHost]);
 const runtime=target(process.env.DATABASE_URL,['cams_staging_app','cams_runtime'],[directHost,pooledHost]);
 const reader=target(process.env.CAMS_AUDIT_READER_DATABASE_URL,['cams_audit_reader'],[directHost,pooledHost]);
 step='migration manifest';
 const manifest=JSON.parse(await readFile('drizzle/migration-manifest.json','utf8')).migrations;
 const names=(await readdir('drizzle')).filter(n=>n.endsWith('.sql')).sort();
 check(names.length===17&&JSON.stringify(names)===JSON.stringify(manifest.map(m=>m.filename).sort()),'migration inventory mismatch');
 const checksums=new Map();
 for(const row of manifest){
  const bytes=await readFile('drizzle/'+row.filename);
  check(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')===row.gitBlob,'manifest blob mismatch');
  checksums.set(row.filename,createHash('sha256').update(bytes).digest('hex'));
 }
 const native=await readFile('drizzle/0013_tenant_reference_integrity.sql','utf8');
 const constraints=[...native.matchAll(/ADD CONSTRAINT ([a-z_0-9]+)/g)].map(m=>m[1]);
 check(constraints.length===84&&new Set(constraints).size===84,'reference integrity inventory mismatch');
 step='runtime TLS and least privilege';
 await withVerifiedClient(runtime,'runtime',async()=>{});
 step='audit reader TLS and least privilege';
 await withVerifiedClient(reader,'reader',async()=>{});
 step='operator database read-only inventory';
 const evidence=await withVerifiedClient(operator,'operator',async client=>{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try{
   const {rows:ledger}=await client.query('SELECT filename,checksum FROM public._rti_schema_migrations ORDER BY filename');
   check([16,17].includes(ledger.length)&&ledger.every(r=>checksums.get(r.filename)===r.checksum),'ledger mismatch');
   const missing=names.filter(n=>!ledger.some(r=>r.filename===n));
   check(missing.length===0||(missing.length===1&&missing[0]==='0013_tenant_reference_integrity.sql'),'unexpected missing migrations');
   const {rows:keys}=await client.query("SELECT conname,convalidated FROM pg_constraint WHERE connamespace='public'::regnamespace AND conname=ANY($1::text[])",[constraints]);
   check(keys.length===(ledger.length===17?84:0)&&keys.every(k=>k.convalidated),'constraint and ledger mismatch');
   const {rows:[inventory]}=await client.query("SELECT (SELECT count(*)::int FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r') AS tables,(SELECT count(*)::int FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND relrowsecurity AND relforcerowsecurity) AS rls,(SELECT count(*)::int FROM pg_policies WHERE schemaname='public') AS policies,(SELECT count(*)::int FROM public.users) AS users,(SELECT count(*)::int FROM public.tenants) AS tenants,(SELECT count(*)::int FROM public.programs) AS programs,(SELECT count(*)::int FROM public.organizations) AS orgs");
   check(inventory.tables===75,'unexpected schema inventory');
   check((inventory.rls===11&&inventory.policies===16)||(ledger.length===17&&inventory.rls===56&&inventory.policies===63),'unexpected RLS baseline');
   check(inventory.users===0&&inventory.tenants===0&&inventory.programs===0&&inventory.orgs===0,'not an empty activation database');
   const {rows:protectedTables}=await client.query("SELECT DISTINCT c.relname FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname='tenant_id' AND NOT a.attisdropped WHERE c.relnamespace='public'::regnamespace AND c.relkind='r' ORDER BY c.relname");
   check(protectedTables.length===54,'tenant table inventory mismatch');
   for(const {relname} of [...protectedTables,{relname:'journal_lines'},{relname:'learning_releases'}]){
    check(/^[a-z_]+$/.test(relname),'unexpected table identifier');
    if(relname==='audit_events')continue;
    const {rows:[r]}=await client.query('SELECT EXISTS(SELECT 1 FROM public."'+relname+'") AS occupied');
    check(!r.occupied,'nonempty business table');
   }
   const {rows:[sessions]}=await client.query("SELECT count(*)::int AS connections FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND usename IN ('cams_staging_app','cams_runtime','cams_audit_reader')");
   return {...inventory,ledger:ledger.length,constraints:keys.length,otherRuntimeConnections:sessions.connections,missing};
  }finally{await client.query('ROLLBACK');}
 });
 console.log(JSON.stringify({preflight:'PASS',mode:'READ_ONLY',release:expected,runtimeRole:runtime.username,readerRole:reader.username,...evidence,maintenanceAndRecoveryApproval:'OPERATOR_REQUIRED'}));
}
main().catch(()=>{console.error('Production preflight failed at '+step+'; no credentials printed. No migration was attempted.');process.exitCode=1;});
