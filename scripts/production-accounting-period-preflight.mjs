// Read-only human-operated preflight for the proposed 0015 release. No DDL or DML.
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateInputs} from './production-activation-preflight.mjs';
import {assertActivationCheckout} from './production-activate.mjs';

export const PREVIOUS='0014_transcript_public_proof.sql';
export const MIGRATION='0015_accounting_period_uniqueness.sql';
export function validateFinanceTarget(env,version=process.versions.node){
 const {runtime}=validateInputs(env,version);
 const target=new URL(env.CAMS_MIGRATION_DATABASE_URL??'');
 const host=runtime.hostname.replace(/-pooler(?=\.)/,'');
 if(!['postgresql:','postgres:'].includes(target.protocol)||target.username!=='cams_migrator'||!target.password||target.hostname!==host||target.pathname!=='/camsrti'||target.hash||(target.port&&target.port!=='5432')||target.searchParams.getAll('sslmode').length!==1||target.searchParams.get('sslmode')!=='verify-full'||[...target.searchParams.keys()].some(k=>!['sslmode','channel_binding'].includes(k))||target.searchParams.getAll('channel_binding').length>1||target.searchParams.getAll('channel_binding').some(v=>!['require','prefer'].includes(v)))throw new Error('Direct verified migration identity required');
 if(env.CAMS_FINANCE_PREFLIGHT_CONFIRM!=='ACCOUNTING_PERIOD_0015_READ_ONLY'||env.CAMS_BOOTSTRAP_EXPECTED_HOST!==host||env.CAMS_BOOTSTRAP_EXPECTED_DATABASE!=='camsrti')throw new Error('Explicit finance preflight target required');
 return target;
}
export function verifyFinanceBaseline(entries,files){
 if(files.size!==19||!files.has(PREVIOUS)||!files.has(MIGRATION)||entries.length!==18||new Set(entries.map(x=>x.filename)).size!==18||entries.some(x=>x.filename===MIGRATION||!files.has(x.filename)||!x.checksum||files.get(x.filename)!==x.checksum))throw new Error('Exact 18 migration baseline required');
}
export function assertFinanceState(state){
 if(state?.duplicate_free!==true||state?.index_absent!==true||state?.proof_enforced!==true||state?.period_rls!==true)throw new Error('Accounting migration baseline controls not satisfied');
}
export function readManifest(){
 const manifest=JSON.parse(readFileSync('drizzle/migration-manifest.json','utf8')).migrations;
 const names=readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort();
 if(names.length!==19||names.at(-2)!==PREVIOUS||names.at(-1)!==MIGRATION||JSON.stringify(names)!==JSON.stringify(manifest.map(r=>r.filename).sort()))throw new Error('Exact 19 migration inventory required');
 const files=new Map();
 for(const row of manifest){
  const bytes=readFileSync(join('drizzle',row.filename));
  if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==row.gitBlob)throw new Error('Manifest mismatch');
  files.set(row.filename,createHash('sha256').update(bytes).digest('hex'));
 }
 return files;
}
export async function verifyFinanceIdentity(c){
  const {rows:[identity]}=await c.query("SELECT current_user='cams_migrator' AND current_database()='camsrti' AND (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AND rolbypassrls AND NOT rolsuper AS safe FROM pg_roles WHERE rolname=current_user");
  if(identity?.safe!==true)throw new Error('Operator identity mismatch');
}
export async function verifyFinanceDatabaseBaseline(c,files){
  const {rows:ledger}=await c.query('SELECT filename,checksum FROM public._rti_schema_migrations');
  verifyFinanceBaseline(ledger,files);
  const {rows:[state]}=await c.query(`SELECT NOT EXISTS(SELECT 1 FROM public.accounting_periods GROUP BY tenant_id,period_code HAVING count(*)>1) AS duplicate_free,
   to_regclass('public.cams_accounting_period_tenant_code_uq') IS NULL AS index_absent,
   COALESCE((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid=to_regclass('public.lms_transcript_public_proofs')),false) AS proof_enforced,
   COALESCE((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid=to_regclass('public.accounting_periods')),false) AS period_rls`);
  assertFinanceState(state);
}
async function main(){
 if(!process.stdin.isTTY||!process.stdout.isTTY||process.env.CI||process.argv.length!==2)throw new Error('Trusted read-only interactive terminal required');
 const env=process.env,target=validateFinanceTarget(env);
 const git=args=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 assertActivationCheckout(env.CAMS_EXPECTED_RELEASE_SHA,git(['rev-parse','HEAD']),git(['status','--porcelain','--untracked-files=normal']));
 const files=readManifest();
 const {default:pg}=await import('pg');
 const c=new pg.Client({connectionString:target.toString(),connectionTimeoutMillis:10000,statement_timeout:60000});
 try{
  await c.connect();
  await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await c.query("SET LOCAL lock_timeout='5s'; SET LOCAL row_security=off");
  await verifyFinanceIdentity(c);
  await verifyFinanceDatabaseBaseline(c,files);
  await c.query('ROLLBACK');
  console.log('PASS read-only 0015 baseline: exact 18 migration checksums, no duplicate period groups, no pre-existing index, transcript proof and period RLS enabled. Separate approved apply procedure required.');
 }finally{await c.query('ROLLBACK').catch(()=>undefined);await c.end();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(()=>{console.error('FAIL 0015 read-only preflight. Inspect protected evidence; no credentials printed.');process.exitCode=1;});
