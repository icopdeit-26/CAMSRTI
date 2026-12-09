// Governed human-only 0015 upgrade. Never invoked by startup, build or CI.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import {assertActivationCheckout} from './production-activate.mjs';
import {MIGRATION,PREVIOUS,readManifest,validateFinanceTarget,verifyFinanceIdentity,verifyFinanceDatabaseBaseline} from './production-accounting-period-preflight.mjs';

export function upgradeMode(args){
 if(args.length===0)return 'apply';
 if(args.length===1&&args[0]==='--postflight-only')return 'postflight';
 throw new Error('Unexpected upgrade arguments');
}
export function validateUpgradeApproval(env){
 if(env.CAMS_FINANCE_UPGRADE_CONFIRM!=='ACCOUNTING_PERIOD_0015'||!env.CAMS_RECOVERY_REFERENCE?.trim()||!env.CAMS_CHANGE_APPROVAL_REFERENCE?.trim())throw new Error('Explicit finance change and recovery approvals required');
}
export function verifyAppliedFinanceLedger(entries,files){
 if(files.size!==19||!files.has(PREVIOUS)||!files.has(MIGRATION)||entries.length!==19||new Set(entries.map(x=>x.filename)).size!==19||entries.some(x=>!files.has(x.filename)||!x.checksum||files.get(x.filename)!==x.checksum))throw new Error('Exact 19 migration postflight required');
}
export function assertAppliedFinanceState(state){
 if(state?.index_exact!==true||state?.duplicate_free!==true||state?.period_rls!==true||state?.proof_rls!==true)throw new Error('Finance postflight controls not satisfied');
}
async function verifyPostflight(c,files){
 const {rows:ledger}=await c.query('SELECT filename,checksum FROM public._rti_schema_migrations');
 verifyAppliedFinanceLedger(ledger,files);
 const {rows:[state]}=await c.query(`SELECT COALESCE((
 SELECT i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
 AND i.indrelid=to_regclass('public.accounting_periods')
 AND i.indnkeyatts=2 AND i.indnatts=2 AND i.indpred IS NULL AND i.indexprs IS NULL
 AND pg_get_indexdef(i.indexrelid,1,true)='tenant_id'
 AND pg_get_indexdef(i.indexrelid,2,true)='period_code'
 FROM pg_index i WHERE i.indexrelid=to_regclass('public.cams_accounting_period_tenant_code_uq')),false) AS index_exact,
 NOT EXISTS(SELECT 1 FROM public.accounting_periods GROUP BY tenant_id,period_code HAVING count(*)>1) AS duplicate_free,
 COALESCE((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid=to_regclass('public.accounting_periods')),false) AS period_rls,
 COALESCE((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid=to_regclass('public.lms_transcript_public_proofs')),false) AS proof_rls`);
 assertAppliedFinanceState(state);
}
async function main(){
 if(!process.stdin.isTTY||!process.stdout.isTTY||process.env.CI)throw new Error('Trusted interactive terminal required');
 const mode=upgradeMode(process.argv.slice(2)),env=process.env,target=validateFinanceTarget(env);
 validateUpgradeApproval(env);
 const git=args=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 assertActivationCheckout(env.CAMS_EXPECTED_RELEASE_SHA,git(['rev-parse','HEAD']),git(['status','--porcelain','--untracked-files=normal']));
 const files=readManifest(),migration=readFileSync('drizzle/'+MIGRATION);
 if(createHash('sha256').update(migration).digest('hex')!==files.get(MIGRATION))throw new Error('Migration bytes changed');
 const {default:pg}=await import('pg');
 const c=new pg.Client({connectionString:target.toString(),connectionTimeoutMillis:10000,statement_timeout:60000});
 try{
  await c.connect();
  await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await c.query("SET LOCAL lock_timeout='5s'; SET LOCAL row_security=off");
  await verifyFinanceIdentity(c);
  if(mode==='postflight'){
   await verifyPostflight(c,files);await c.query('ROLLBACK');
   console.log('PASS 0015 read-only postflight; business and runtime acceptance remain required.');return;
  }
  await verifyFinanceDatabaseBaseline(c,files);
  await c.query('ROLLBACK');
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try{if(await rl.question('Confirm approved change, verified recovery and paused traffic. Type APPLY CAMSRTI 0015: ')!=='APPLY CAMSRTI 0015')throw new Error('Declined');}finally{rl.close();}
  await c.query('BEGIN');
  await c.query("SET LOCAL lock_timeout='5s'; SET LOCAL row_security=off");
  await verifyFinanceIdentity(c);
  await c.query('SELECT pg_advisory_xact_lock(79132601)');
  await c.query('LOCK TABLE public.accounting_periods IN ACCESS EXCLUSIVE MODE NOWAIT');
  await verifyFinanceDatabaseBaseline(c,files);
  await c.query(migration.toString('utf8'));
  await c.query('INSERT INTO public._rti_schema_migrations(filename,checksum) VALUES($1,$2)',[MIGRATION,files.get(MIGRATION)]);
  await verifyPostflight(c,files);
  await c.query('COMMIT');
  console.log('PASS 0015 migration committed; run independent postflight before enabling traffic.');
 }finally{await c.query('ROLLBACK').catch(()=>undefined);await c.end();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(()=>{console.error('0015 stopped or commit outcome uncertain. Inspect protected ledger and index before retry. No credentials printed.');process.exitCode=1;});
