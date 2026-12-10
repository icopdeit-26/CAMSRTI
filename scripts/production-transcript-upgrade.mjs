// Restricted human-operated 0014 upgrade. Never run automatically at deploy time.
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import {validateInputs} from './production-activation-preflight.mjs';
import {assertActivationCheckout} from './production-activate.mjs';

export const MIGRATION='0014_transcript_public_proof.sql';
export const NEXT_MIGRATION='0015_accounting_period_uniqueness.sql';
function scopedUpgradeFiles(files){
 if(files.size===18&&files.has(MIGRATION)&&!files.has(NEXT_MIGRATION))return files;
 if(files.size===19&&files.has(MIGRATION)&&files.has(NEXT_MIGRATION)){
  const scoped=new Map(files);
  scoped.delete(NEXT_MIGRATION);
  return scoped;
 }
 throw new Error('Exact 18 or 19 migration inventory required');
}
export function validateUpgradeTarget(env,version=process.versions.node){
 const {runtime}=validateInputs(env,version);
 if(runtime.username!=='cams_runtime')throw new Error('Production transcript grants require cams_runtime');
 const target=new URL(env.CAMS_MIGRATION_DATABASE_URL??'');
 const host=runtime.hostname.replace(/-pooler(?=\.)/,'');
 if(!['postgresql:','postgres:'].includes(target.protocol)||target.username!=='cams_migrator'||!target.password||target.hostname!==host||target.pathname!=='/camsrti'||target.hash||(target.port&&target.port!=='5432')||target.searchParams.getAll('sslmode').length!==1||target.searchParams.get('sslmode')!=='verify-full'||[...target.searchParams.keys()].some(k=>!['sslmode','channel_binding'].includes(k))||target.searchParams.getAll('channel_binding').length>1||target.searchParams.getAll('channel_binding').some(v=>!['require','prefer'].includes(v)))throw new Error('Direct verified migration identity required');
 if(env.CAMS_UPGRADE_CONFIRM!=='TRANSCRIPT_PROOF_0014'||env.CAMS_BOOTSTRAP_EXPECTED_HOST!==host||env.CAMS_BOOTSTRAP_EXPECTED_DATABASE!=='camsrti'||!env.CAMS_RECOVERY_REFERENCE?.trim()||!env.CAMS_CHANGE_APPROVAL_REFERENCE?.trim())throw new Error('Approved upgrade and recovery references required');
 return target;
}
export function verifyLedger(entries,files){
 const scoped=scopedUpgradeFiles(files);
 if(entries.length!==17||new Set(entries.map(x=>x.filename)).size!==17||entries.some(x=>x.filename===MIGRATION||x.filename===NEXT_MIGRATION||!scoped.has(x.filename)||!x.checksum||scoped.get(x.filename)!==x.checksum))throw new Error('Exact 17 migration baseline required');
}
export function verifyAppliedLedger(entries,files){
 const scoped=scopedUpgradeFiles(files);
 if(entries.length!==18||new Set(entries.map(x=>x.filename)).size!==18||entries.some(x=>x.filename===NEXT_MIGRATION||!scoped.has(x.filename)||!x.checksum||scoped.get(x.filename)!==x.checksum))throw new Error('Exact 18 migration postflight required');
}
function readManifest(){
 const manifest=JSON.parse(readFileSync('drizzle/migration-manifest.json','utf8'));
 const names=readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort();
 const validInventory=(names.length===18&&names.at(-1)===MIGRATION)||(names.length===19&&names.at(-2)===MIGRATION&&names.at(-1)===NEXT_MIGRATION);
 if(!validInventory||JSON.stringify(names)!==JSON.stringify(manifest.migrations.map(r=>r.filename).sort()))throw new Error('Exact 18 or 19 migration inventory required');
 const files=new Map();let migration='';
 for(const row of manifest.migrations){const bytes=readFileSync(join('drizzle',row.filename));if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==row.gitBlob)throw new Error('Manifest mismatch');files.set(row.filename,createHash('sha256').update(bytes).digest('hex'));if(row.filename===MIGRATION)migration=bytes.toString('utf8');}
 return {files,migration};
}
export function upgradeMode(args){
 if(args.length===0)return 'apply';
 if(args.length===1&&args[0]==='--preflight-only')return 'preflight';
 if(args.length===1&&args[0]==='--postflight-only')return 'postflight';
 throw new Error('Unexpected arguments');
}
async function verifyOperatorIdentity(c){
  const {rows:[identity]}=await c.query("SELECT current_user='cams_migrator' AND current_database()='camsrti' AND (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AND rolbypassrls AND NOT rolsuper AS safe FROM pg_roles WHERE rolname=current_user");
  if(identity?.safe!==true)throw new Error('Operator identity mismatch');
}
async function verifyBaseline(c,files){
  const {rows:ledger}=await c.query('SELECT filename,checksum FROM public._rti_schema_migrations');verifyLedger(ledger,files);
  const {rows:[baseline]}=await c.query("SELECT NOT EXISTS(SELECT 1 FROM public.lms_transcripts WHERE issued_at IS NOT NULL) AND to_regclass('public.lms_transcript_public_proofs') IS NULL AND to_regprocedure('public.cams_sync_transcript_proof()') IS NULL AND EXISTS(SELECT 1 FROM pg_roles WHERE rolname='cams_runtime' AND rolcanlogin AND NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication) AND NOT has_schema_privilege('cams_runtime','public','CREATE')) AS safe");
  if(baseline?.safe!==true)throw new Error('Unexpected schema or historical issuance');
}
async function verifyProofControls(c){
  const {rows:[post]}=await c.query("SELECT c.relrowsecurity AND c.relforcerowsecurity AND NOT pg_has_role('cams_runtime',c.relowner,'MEMBER') AND has_table_privilege('cams_runtime',c.oid,'SELECT') AND has_table_privilege('cams_runtime',c.oid,'INSERT') AND has_table_privilege('cams_runtime',c.oid,'UPDATE') AND NOT has_table_privilege('cams_runtime',c.oid,'DELETE,TRUNCATE,TRIGGER') AND (SELECT count(*) FROM pg_policy p WHERE p.polrelid=c.oid)=2 AND EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgrelid='public.lms_transcripts'::regclass AND t.tgname='cams_transcript_proof_sync' AND t.tgenabled='O' AND t.tgtype=29) AS safe FROM pg_class c WHERE c.oid='public.lms_transcript_public_proofs'::regclass");
  if(post?.safe!==true)throw new Error('Proof control mismatch');
}
async function main(){
 if(!process.stdin.isTTY||!process.stdout.isTTY||process.env.CI)throw new Error('Trusted interactive terminal required');
 const mode=upgradeMode(process.argv.slice(2));
 const env=process.env,target=validateUpgradeTarget(env);
 const git=args=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 assertActivationCheckout(env.CAMS_EXPECTED_RELEASE_SHA,git(['rev-parse','HEAD']),git(['status','--porcelain','--untracked-files=normal']));
 const {files,migration}=readManifest();
 const {default:pg}=await import('pg');
 const c=new pg.Client({connectionString:target.toString(),connectionTimeoutMillis:10000,statement_timeout:60000});
 try{
  await c.connect();
  await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await c.query("SET LOCAL lock_timeout='5s'; SET LOCAL row_security=off");
  await verifyOperatorIdentity(c);
  if(mode==='postflight'){
    const {rows:ledger}=await c.query('SELECT filename,checksum FROM public._rti_schema_migrations');
    verifyAppliedLedger(ledger,files);
    await verifyProofControls(c);
    await c.query('ROLLBACK');
    console.log('PASS 0014 read-only postflight; exact ledger and proof controls verified. Runtime and business acceptance remain required.');
    return;
  }
  await verifyBaseline(c,files);
  await c.query('ROLLBACK');
  console.log('PASS 0014 read-only baseline; no schema or data changed. External recovery and deployment approvals still required.');
  if(mode==='preflight')return;
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try{if(await rl.question('Confirm verified recovery checkpoint, approved change and paused traffic. Type APPLY CAMSRTI 0014: ')!=='APPLY CAMSRTI 0014')throw new Error('Declined');}finally{rl.close();}
  await c.query('BEGIN');
  await c.query("SET LOCAL lock_timeout='5s'; SET LOCAL row_security=off");
  await verifyOperatorIdentity(c);
  await c.query('SELECT pg_advisory_xact_lock(79132601)');
  await c.query('LOCK TABLE public.lms_transcripts IN ACCESS EXCLUSIVE MODE NOWAIT');
  await verifyBaseline(c,files);
  for(const statement of migration.split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await c.query(statement);
  await c.query('REVOKE ALL ON TABLE public.lms_transcript_public_proofs FROM cams_runtime');
  await c.query('GRANT SELECT,INSERT,UPDATE ON TABLE public.lms_transcript_public_proofs TO cams_runtime');
  await verifyProofControls(c);
  await c.query('INSERT INTO public._rti_schema_migrations(filename,checksum) VALUES($1,$2)',[MIGRATION,files.get(MIGRATION)]);
  await c.query('COMMIT');console.log('PASS 0014 migration and scoped runtime grants committed; verify runtime acceptance and deployment separately.');
 }catch(e){await c.query('ROLLBACK').catch(()=>undefined);throw e;}finally{await c.end();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(()=>{console.error('Upgrade stopped or commit outcome uncertain. Inspect protected ledger and controls before retry; never blindly rerun. No credentials printed.');process.exitCode=1;});
