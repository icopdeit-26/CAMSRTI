// Protected operator for the dedicated synthetic staging database, never a runtime task.
import {randomBytes,createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {mkdir,realpath,writeFile,rename} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import {Client} from 'pg';
import {ROLE_DEFINITIONS,PERMISSION_DEFINITIONS,rolePermMap} from './rbac-catalog';
import {simulationRoleGrants} from './simulation-master';
import {externalIntegrationFlags} from '@/lib/security/integration-gates';
import {hashPassword,generateTotpSecret} from '@/lib/security/auth';

export const STAGING_HOST='ep-royal-grass-bi8wn738.c-5.ap-southeast-1.aws.neon.tech';
const regional=new Set(['regional_head','regional_finance_officer','partner_administrator','admission_officer','sales_executive','academic_administrator','class_coordinator','lead_trainer','trainer','lab_instructor','teaching_assistant','mentor','assessor','examination_proctor','student','alumni']);
const suffix={ 'rti-hq':'nat','rti-jakarta':'jkt','rti-surabaya':'sby' } as const;
export function personaPlan(){
 const make=(role:string,tenant:keyof typeof suffix)=>({role,tenant,email:role+'.'+suffix[tenant]+'@simulation.example.invalid'});
 return [...ROLE_DEFINITIONS.map(r=>make(r.code,regional.has(r.code)?'rti-jakarta':'rti-hq')),make('partner_administrator','rti-surabaya')];
}
export function stagingPersonaTarget(env:NodeJS.ProcessEnv){
 if(env.NODE_ENV==='production'||env.CI||env.DATABASE_URL||env.CAMS_DEPLOYMENT_STAGE!=='staging'||env.CAMS_SIMULATION_NATIVE_CONFIRM!=='STAGING_PERSONAS_ONLY'||!env.CAMS_CHANGE_APPROVAL_REFERENCE?.trim()||env.NODE_TLS_REJECT_UNAUTHORIZED==='0')throw new Error('Protected standalone staging operator required');
 const u=new URL(env.CAMS_SIMULATION_OWNER_DATABASE_URL??'');
 if(!['postgres:','postgresql:'].includes(u.protocol)||u.hostname!==STAGING_HOST||u.pathname!=='/camsrti_simulation'||u.username!=='cams_simulation_owner'||!u.password||u.hash||(u.port&&u.port!=='5432')||u.searchParams.getAll('sslmode').length!==1||u.searchParams.get('sslmode')!=='verify-full'||[...u.searchParams.keys()].some(k=>k!=='sslmode'))throw new Error('Dedicated direct staging TLS identity required');
 return u;
}
function checkoutManifest(){
 const git=(args:string[])=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const sha=git(['rev-parse','HEAD']);
 if(!/^[0-9a-f]{40}$/.test(process.env.CAMS_EXPECTED_RELEASE_SHA??'')||sha!==process.env.CAMS_EXPECTED_RELEASE_SHA||git(['status','--porcelain','--untracked-files=normal']))throw new Error('Clean exact checkout required');
 const manifest=JSON.parse(readFileSync('drizzle/migration-manifest.json','utf8')) as {migrations:{filename:string;gitBlob:string}[]};
 const names=readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort();
 if(names.length!==19||manifest.migrations.length!==19||manifest.migrations.some((m,i)=>m.filename!==names[i]||git(['hash-object','drizzle/'+m.filename])!==m.gitBlob))throw new Error('Exact migration inventory required');
 return new Map(manifest.migrations.map(m=>[m.filename,createHash('sha256').update(readFileSync('drizzle/'+m.filename)).digest('hex')]));
}
async function main(){
 if(!process.stdin.isTTY||!process.stdout.isTTY||process.argv.length!==2)throw new Error('Trusted interactive terminal required');
 const u=stagingPersonaTarget(process.env),manifest=checkoutManifest();
 const raw=process.env.CAMS_SIMULATION_PRIVATE_DIRECTORY;
 if(!raw||!path.isAbsolute(raw))throw new Error('New private directory required');
 const dir=path.join(await realpath(path.dirname(raw)),path.basename(raw)),checkout=await realpath(process.cwd());
 if(dir===checkout||dir.startsWith(checkout+path.sep))throw new Error('Directory must be outside checkout');
 const c=new Client({connectionString:u.toString(),connectionTimeoutMillis:10000,statement_timeout:60000});
 let committed=false;
 try{
  await c.connect();
  const {rows:[identity]}=await c.query("SELECT current_database() AS db,current_user AS role,session_user AS login,r.rolbypassrls,r.rolsuper,COALESCE((SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),false) AS tls FROM pg_roles r WHERE r.rolname=current_user");
  if(identity?.db!=='camsrti_simulation'||identity.role!=='cams_simulation_owner'||identity.login!==identity.role||!identity.rolbypassrls||identity.rolsuper||!identity.tls)throw new Error('Actual staging owner/TLS mismatch');
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try{if(await rl.question('Create 32 synthetic staging personas only. Type ACTIVATE CAMS SIMULATION PERSONAS: ')!=='ACTIVATE CAMS SIMULATION PERSONAS')throw new Error('Declined');}finally{rl.close();}
  await mkdir(dir,{mode:0o700});
  await c.query('BEGIN');
  await c.query("SET LOCAL lock_timeout='5s'");
  await c.query('SELECT pg_advisory_xact_lock(79132601)');
  await c.query('LOCK TABLE public.users,public.tenant_memberships,public.user_sessions IN SHARE ROW EXCLUSIVE MODE NOWAIT');
  const {rows:ledger}=await c.query('SELECT filename,checksum FROM public._rti_schema_migrations');
  if(ledger.length!==19||new Set(ledger.map(x=>x.filename)).size!==19||ledger.some(x=>manifest.get(x.filename)!==x.checksum))throw new Error('Exact migration checksum mismatch');
  const {rows:[baseline]}=await c.query("SELECT (SELECT count(*)::int FROM public.users) AS users,(SELECT count(*)::int FROM public.tenant_memberships) AS memberships,(SELECT count(*)::int FROM public.user_sessions) AS sessions,(SELECT count(*)::int FROM pg_policies WHERE schemaname='public') AS policies,(SELECT count(*)::int FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p') AND relrowsecurity AND relforcerowsecurity) AS rls,(SELECT count(*)::int FROM public.organizations WHERE code LIKE 'SIM-%') AS orgs,(SELECT count(*)::int FROM public.organizations) AS all_orgs,has_table_privilege('cams_runtime','public.chart_of_accounts','SELECT') AS coa_read,has_table_privilege('cams_runtime','public.chart_of_accounts','INSERT,UPDATE,DELETE,TRUNCATE') AS coa_write,has_table_privilege('cams_runtime','public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') AS audit_write,has_function_privilege('cams_runtime','cams_audit_private.append_event(jsonb)','EXECUTE') AS gateway");
  if(baseline.users!==0||baseline.memberships!==0||baseline.sessions!==0||baseline.policies!==65||baseline.rls!==57||baseline.orgs!==3||baseline.all_orgs!==3||!baseline.coa_read||baseline.coa_write||baseline.audit_write||!baseline.gateway)throw new Error('Reference or security baseline mismatch');
  const {rows:flags}=await c.query('SELECT flag_key,is_enabled FROM public.feature_flags');
  if(flags.length!==externalIntegrationFlags.length||flags.some(f=>f.is_enabled)||externalIntegrationFlags.some(k=>!flags.some(f=>f.flag_key===k)))throw new Error('All external integrations must remain disabled');
  const {rows:roles}=await c.query('SELECT id,code,name,portal_key,is_privileged,can_approve_finance,approval_authority_limit FROM public.roles');
  const {rows:perms}=await c.query('SELECT code FROM public.permissions');
  const {rows:maps}=await c.query('SELECT r.code AS role,p.code AS permission FROM public.role_permissions rp JOIN public.roles r ON r.id=rp.role_id JOIN public.permissions p ON p.id=rp.permission_id');
  if(roles.length!==ROLE_DEFINITIONS.length||perms.length!==PERMISSION_DEFINITIONS.length||PERMISSION_DEFINITIONS.some(p=>!perms.some(x=>x.code===p.code)))throw new Error('Catalog mismatch');
  for(const d of ROLE_DEFINITIONS){
   const r=roles.find(x=>x.code===d.code);
   const actual=maps.filter(x=>x.role===d.code).map(x=>x.permission).sort();
   const expected=[...(rolePermMap[d.code]??simulationRoleGrants[d.code]??[])].sort();
   if(!r||r.name!==d.name||r.portal_key!==d.portalKey||r.is_privileged!==d.isPrivileged||r.can_approve_finance!==d.canApproveFinance||Number(r.approval_authority_limit)!==Number(d.limit)||!expected.length||JSON.stringify(actual)!==JSON.stringify(expected))throw new Error('Role entitlement mismatch');
  }
  const {rows:tenants}=await c.query("SELECT id,slug FROM public.tenants WHERE status='active'");
  if(tenants.length!==3||Object.keys(suffix).some(s=>!tenants.some(t=>t.slug===s)))throw new Error('Tenant catalog mismatch');
  const credentials=[];
  for(const p of personaPlan()){
   const role=roles.find(r=>r.code===p.role),tenant=tenants.find(t=>t.slug===p.tenant);
   const password=randomBytes(24).toString('base64url'),mfa=generateTotpSecret(p.email);
   const {rows:[user]}=await c.query('INSERT INTO public.users(email,full_name,password_hash,mfa_enabled,mfa_secret,default_tenant_id,is_active) VALUES($1,$2,$3,true,$4,$5,true) RETURNING id',[p.email,'SIM '+role.name,await hashPassword(password),mfa.secret,tenant.id]);
   await c.query('INSERT INTO public.tenant_memberships(user_id,tenant_id,role_id,is_active) VALUES($1,$2,$3,true)',[user.id,tenant.id,role.id]);
   credentials.push({...p,password,totpUri:mfa.uri});
  }
  const {rows:[result]}=await c.query("SELECT (SELECT count(*)::int FROM public.users WHERE is_active AND mfa_enabled AND mfa_secret IS NOT NULL AND email LIKE '%@simulation.example.invalid') AS users,(SELECT count(*)::int FROM public.tenant_memberships WHERE is_active) AS memberships,(SELECT count(DISTINCT role_id)::int FROM public.tenant_memberships) AS roles");
  if(result.users!==32||result.memberships!==32||result.roles!==31)throw new Error('Persona acceptance failed');
  await writeFile(path.join(dir,'accounts.pending.json'),JSON.stringify(credentials,null,2),{flag:'wx',mode:0o600});
  await c.query('COMMIT');committed=true;
  await rename(path.join(dir,'accounts.pending.json'),path.join(dir,'private-accounts.json'));
  console.log('PASS 32 synthetic accounts / 31 roles; private local credential file created. HTTPS and business acceptance still required.');
 }finally{if(!committed)await c.query('ROLLBACK').catch(()=>{});await c.end();}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(()=>{console.error('Staging persona operator stopped. Commit outcome may be uncertain; inspect counts and private pending file before retry. No credentials printed.');process.exitCode=1;});
