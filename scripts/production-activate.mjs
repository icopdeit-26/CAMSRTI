// Human-operated production bootstrap. Never run in CI, on an unattended host, or with shared terminal logs.
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtemp, chmod, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { validateInputs, withReadOnly, run as technicalPreflight } from './production-activation-preflight.mjs';

export function assertActivationCheckout(expected, actual, status) {
  if (!/^[a-f0-9]{40}$/.test(expected??'') || actual!==expected || status.trim()!=='') throw new Error('Exact clean approved checkout required');
}
export function activationMode(args) {
  if(args.length===0)return 'apply';
  if(args.length===1&&args[0]==='--preflight-only')return 'preflight';
  throw new Error('Unexpected arguments');
}
export function assertEmptyOperatorTarget(identity, empty) {
  if(identity?.role!=='cams_migrator'||identity?.db!=='camsrti'||identity?.tls!==true||identity?.bypassrls!==true||identity?.superuser!==false||empty!==true) throw new Error('Verified empty production operator database required');
}
async function preflightOperator(env){
  const {default:pg}=await import('pg');
  await withReadOnly(pg.Client,new URL(env.CAMS_MIGRATION_DATABASE_URL),async db=>{
    const {rows:[identity]}=await db.query("SELECT current_user AS role,current_database() AS db,(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls,rolbypassrls AS bypassrls,rolsuper AS superuser FROM pg_roles WHERE rolname=current_user");
    const {rows:[state]}=await db.query(`SELECT NOT (EXISTS(SELECT 1 FROM public.organizations) OR EXISTS(SELECT 1 FROM public.tenants) OR EXISTS(SELECT 1 FROM public.users) OR EXISTS(SELECT 1 FROM public.roles) OR EXISTS(SELECT 1 FROM public.permissions) OR EXISTS(SELECT 1 FROM public.feature_flags) OR EXISTS(SELECT 1 FROM public.role_permissions) OR EXISTS(SELECT 1 FROM public.tenant_memberships) OR EXISTS(SELECT 1 FROM public.user_sessions)) AS empty`);
    assertEmptyOperatorTarget(identity,state?.empty);
  });
  console.log('PASS EMPTY_OPERATOR_TARGET');
}

export function validateActivation(env, version=process.versions.node) {
  const {runtime}=validateInputs(env,version);
  if(env.CAMS_BOOTSTRAP_CONFIRM!=='INITIAL_EMPTY_DATABASE') throw new Error('Explicit empty database confirmation required');
  const target=new URL(env.CAMS_MIGRATION_DATABASE_URL??'');
  const host=runtime.hostname.replace(/-pooler(?=\.)/,'');
  if(!['postgresql:','postgres:'].includes(target.protocol)||target.username!=='cams_migrator'||!target.password||
    target.hostname!==host||target.pathname!=='/camsrti'||target.hash||(target.port&&target.port!=='5432')||
    target.searchParams.getAll('sslmode').length!==1||target.searchParams.get('sslmode')!=='verify-full'||
    [...target.searchParams.keys()].some(k=>!['sslmode','channel_binding'].includes(k))||
    target.searchParams.getAll('channel_binding').length>1||
    target.searchParams.getAll('channel_binding').some(v=>!['require','prefer'].includes(v))) throw new Error('Direct production migrator with verified TLS required');
  if(env.CAMS_BOOTSTRAP_EXPECTED_HOST!==host||env.CAMS_BOOTSTRAP_EXPECTED_DATABASE!=='camsrti') throw new Error('Explicit production database identity required');
}
function child(args, env) {
  const result=spawnSync(process.execPath,args,{env,stdio:'inherit'});
  if(result.status!==0) throw new Error('Operator subprocess failed');
}
async function main() {
  if(!process.stdin.isTTY||!process.stdout.isTTY||process.env.CI) throw new Error('Trusted interactive terminal required');
  const mode=activationMode(process.argv.slice(2));
  validateActivation(process.env);
  const git=(args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  assertActivationCheckout(process.env.CAMS_EXPECTED_RELEASE_SHA,git(['rev-parse','HEAD']),git(['status','--porcelain','--untracked-files=normal']));
  console.log('PASS APPROVED_CHECKOUT');
  await technicalPreflight(process.env);
  await preflightOperator(process.env);
  if(mode==='preflight'){
    console.log('PASS read-only activation preflight; no administrator, secrets or master data created.');
    return;
  }
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try {
    if(await rl.question('Type ACTIVATE CAMSRTI PRODUCTION to confirm the first administrator: ')!=='ACTIVATE CAMSRTI PRODUCTION') throw new Error('Operator confirmation declined');
  } finally {rl.close();}
  const dir=await mkdtemp(path.join(await realpath(tmpdir()),'cams-production-bootstrap-'));
  try {
    await chmod(dir,0o700);
    const env={...process.env,MFA_ISSUER:'RTI CyberAcademy',CAMS_BOOTSTRAP_INPUT_FILE:path.join(dir,'initial-admin.json')};
    child(['scripts/staging-prepare-admin.mjs'],env);
    child(['--import','tsx','src/db/bootstrap.ts'],env);
    console.log('Initial administrator committed. Verify production login, MFA and logout; do not rerun bootstrap.');
  } finally {await rm(dir,{recursive:true,force:true});}
}
import { fileURLToPath } from 'node:url';
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(()=>{console.error('Production activation stopped. Check approved deployment, operator environment and empty database; no credentials printed by this handler.');process.exitCode=1;});
