// Disposable CI browser acceptance only. No production credentials or endpoints.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,cp,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {Pool} from 'pg';
import {createDatabase} from '../src/db/client.ts';
import {bootstrapProduction} from '../src/db/production-bootstrap.ts';
import {generateTotpSecret,generateCurrentTotpCode,verifyTotpCode,hashPassword} from '../src/lib/security/auth.ts';

const dbUrl=new URL(process.env.DATABASE_URL??'');
if(process.env.CI!=='true'||dbUrl.hostname!=='127.0.0.1'||dbUrl.pathname!=='/ci_build')throw new Error('Disposable CI database required');
const base='http://127.0.0.1:3100',email='browser-ci@example.invalid';
const password=randomBytes(24).toString('hex'), runtimePassword=randomBytes(24).toString('hex');
const {secret}=generateTotpSecret(email);
const sessionSecret=randomBytes(32).toString('hex');
const dir=await mkdtemp(join(tmpdir(),'cams-browser-'));
const pool=new Pool({connectionString:dbUrl.toString(),max:1});
const db=createDatabase(dbUrl.toString());
let app,chrome,ws;
async function until(fn,label,ms=45000){
 const end=Date.now()+ms;
 while(Date.now()<end){try{const value=await fn();if(value)return value;}catch{/* retry transient startup */}await sleep(250);}
 throw new Error(label);
}
try{
 const manifest=JSON.parse(await readFile('drizzle/migration-manifest.json','utf8')).migrations;
 const ledger=(await pool.query('SELECT filename,checksum FROM public._rti_schema_migrations ORDER BY filename')).rows;
 assert.equal(manifest.length,19);assert.equal(manifest.at(-2).filename,'0014_transcript_public_proof.sql');assert.equal(manifest.at(-1).filename,'0015_accounting_period_uniqueness.sql');assert.equal(ledger.length,manifest.length);assert.equal(new Set(manifest.map(entry=>entry.filename)).size,19);
 const ledgerMap=new Map(ledger.map(row=>[row.filename,row.checksum]));
 for(const entry of manifest){assert.equal(ledgerMap.get(entry.filename),createHash('sha256').update(await readFile('drizzle/'+entry.filename)).digest('hex'));}
 const nativeMigration=await readFile('drizzle/0013_tenant_reference_integrity.sql','utf8');
 const names=[...nativeMigration.matchAll(/ADD CONSTRAINT ([a-z_0-9]+)/g)].map(match=>match[1]);
 assert.equal(names.length,84);assert.equal(new Set(names).size,84);
 const constraints=(await pool.query('SELECT conname,convalidated FROM pg_constraint WHERE connamespace=\'public\'::regnamespace AND conname=ANY($1::text[])',[names])).rows;
 assert.equal(constraints.length,84);assert.ok(constraints.every(row=>row.convalidated));
 console.log('PASS native runner ledger 19/19 exact checksums and 84 validated migration constraints');
 await bootstrapProduction(db.db,{email,fullName:'CI Browser Administrator',legalName:'CI Academy',password,mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)});
 await pool.query("CREATE ROLE cams_browser_ci LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD '"+runtimePassword+"'");
 const grant=(await readFile('ops/hostinger-runtime-grants.sql','utf8')).replace(":'runtime_role'","'cams_browser_ci'");
 await pool.query(grant);

 // Rehearse the actual browser runtime role's COA grants, not a stand-alone test role.
 const coaClient=await pool.connect();
 try{
  await coaClient.query('BEGIN');
  const code='CI-COA-BROWSER-'+randomBytes(4).toString('hex');
  const {rows:[account]}=await coaClient.query("INSERT INTO public.chart_of_accounts(account_code,account_name,account_type,normal_balance) VALUES ($1,'Synthetic browser COA','asset','debit') RETURNING id",[code]);
  await coaClient.query('SET LOCAL ROLE cams_browser_ci');
  const {rows:[priv]}=await coaClient.query("SELECT has_table_privilege(current_user,'public.chart_of_accounts','SELECT') AS readable,has_table_privilege(current_user,'public.chart_of_accounts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(current_user,'public.chart_of_accounts','INSERT,UPDATE,REFERENCES') AS writable");
  assert.deepEqual(priv,{readable:true,writable:false});
  assert.deepEqual((await coaClient.query('SELECT id FROM public.chart_of_accounts WHERE account_code=$1',[code])).rows,[{id:account.id}]);
  for(const [statement,params] of [
   ["INSERT INTO public.chart_of_accounts(account_code,account_name,account_type,normal_balance) VALUES ($1,'Denied','asset','debit')",[code+'-D']],
   ["UPDATE public.chart_of_accounts SET account_name='Denied' WHERE id=$1",[account.id]],
   ['DELETE FROM public.chart_of_accounts WHERE id=$1',[account.id]]
  ]){
   await coaClient.query('SAVEPOINT denied_coa');
   await assert.rejects(coaClient.query(statement,params),{code:'42501'});
   await coaClient.query('ROLLBACK TO SAVEPOINT denied_coa');
   await coaClient.query('RELEASE SAVEPOINT denied_coa');
  }
  await coaClient.query('RESET ROLE');
  assert.deepEqual((await coaClient.query('SELECT account_name FROM public.chart_of_accounts WHERE id=$1',[account.id])).rows,[{account_name:'Synthetic browser COA'}]);
  await coaClient.query('ROLLBACK');
  assert.equal((await coaClient.query('SELECT count(*)::int AS n FROM public.chart_of_accounts WHERE account_code=$1',[code])).rows[0].n,0);
 }finally{await coaClient.query('ROLLBACK').catch(()=>{});coaClient.release();}
 console.log('PASS actual browser runtime COA SELECT-only grants; owner provisioning preserved, runtime writes denied, fixture rolled back');

 // Two tenants, one MFA-authorized HQ reviewer and one MFA-authenticated local reviewer.
 const hq=(await pool.query("SELECT id,organization_id FROM tenants WHERE slug='rti-hq'")).rows[0];
 const regional=(await pool.query("INSERT INTO tenants(organization_id,slug,name) VALUES ($1,'ci-region','CI region') RETURNING id",[hq.organization_id])).rows[0];
 const role=(await pool.query("SELECT id FROM roles WHERE code='national_finance_manager'")).rows[0];
 const credential=[];
 for(const [name,tenant] of [['national',hq.id],['local',regional.id]]){
  const mail=name+'@example.invalid',pw=randomBytes(24).toString('hex'),mfa=generateTotpSecret(mail).secret;
  const user=(await pool.query("INSERT INTO users(email,full_name,password_hash,mfa_enabled,mfa_secret,default_tenant_id) VALUES ($1,$2,$3,true,$4,$5) RETURNING id",[mail,name,await hashPassword(pw),mfa,tenant])).rows[0];
  await pool.query("INSERT INTO tenant_memberships(user_id,tenant_id,role_id) VALUES ($1,$2,$3)",[user.id,tenant,role.id]);
  const journal=(await pool.query("INSERT INTO journal_entries(tenant_id,journal_number,period_code,source_type,description,total_debit,total_credit,created_by,approved_by) VALUES ($1,$2,'2026-11','ci_fixture','Synthetic',1,1,$3,$3) RETURNING id",[tenant,'CI-'+name,user.id])).rows[0];
  await pool.query("INSERT INTO journal_lines(journal_entry_id,account_code,debit_amount,credit_amount) VALUES ($1,'CI',1,0),($1,'CI',0,1)",[journal.id]);
  credential.push({mail,pw,mfa,tenant,journal:journal.id});
 }
 // Synthetic academic reviewers and alumni, with active tenant policies on graduation tables.
 const academicRole=(await pool.query("SELECT id FROM roles WHERE code='national_academic_manager'")).rows[0];
 const academicCredentials=[];
 const specialization=(await pool.query("INSERT INTO specializations(code,name,description) VALUES ('CI','CI','Synthetic') RETURNING id")).rows[0];
 const level=(await pool.query("INSERT INTO competency_levels(code,name,rank_order) VALUES ('CI','CI',1) RETURNING id")).rows[0];
 const program=(await pool.query("INSERT INTO programs(code,name,specialization_id,competency_level_id,summary,duration_weeks,academic_credits,theory_hours,practical_hours,assessment_hours,tuition_fee) VALUES ('CI','Synthetic program',$1,$2,'CI',1,1,1,1,1,0) RETURNING id",[specialization.id,level.id])).rows[0];
 for(const [name,tenant] of [['hq-academic',hq.id],['local-academic',regional.id]]){
  const mail=name+'@example.invalid',pw=randomBytes(24).toString('hex'),mfa=generateTotpSecret(mail).secret;
  const user=(await pool.query("INSERT INTO users(email,full_name,password_hash,mfa_enabled,mfa_secret,default_tenant_id) VALUES ($1,$2,$3,true,$4,$5) RETURNING id",[mail,name,await hashPassword(pw),mfa,tenant])).rows[0];
  await pool.query("INSERT INTO tenant_memberships(user_id,tenant_id,role_id) VALUES ($1,$2,$3)",[user.id,tenant,academicRole.id]);
  const student=(await pool.query("INSERT INTO students(tenant_id,student_number,full_name,email) VALUES ($1,$2,$3,$4) RETURNING id",[tenant,'CI-'+name,name,'student-'+mail])).rows[0];
  await pool.query("INSERT INTO alumni_profiles(tenant_id,student_id,graduation_year) VALUES ($1,$2,'2026')",[tenant,student.id]);
  await pool.query("INSERT INTO certificates(tenant_id,certificate_number,verification_code,student_id,program_id,recipient_name,program_title,issued_by,revocation_reason) VALUES ($1,$2,$3,$4,$5,'Synthetic recipient','Synthetic program',$6,'Internal fixture detail')",[tenant,'CERT-'+name,'VERIFY-'+name,student.id,program.id,user.id]);
  academicCredentials.push({mail,pw,mfa,tenant,student:student.id});
 }
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conname IN ('cams_certificate_student_tenant_fk','cams_alumni_student_tenant_fk','cams_graduation_student_tenant_fk','cams_enrollment_student_tenant_fk') AND convalidated")).rows[0].n,4);
 await assert.rejects(pool.query("UPDATE certificates SET student_id=$1 WHERE verification_code='VERIFY-hq-academic'",[academicCredentials[1].student]),/foreign key constraint/i);
 for(const table of ['students','graduation_records','certificates','alumni_profiles','competency_passports','enrollments']){
  await pool.query("ALTER TABLE "+table+" ENABLE ROW LEVEL SECURITY; ALTER TABLE "+table+" FORCE ROW LEVEL SECURITY; CREATE POLICY cams_academic_scope ON "+table+" USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)");
 }
 await pool.query("ALTER TABLE tenant_memberships ENABLE ROW LEVEL SECURITY; ALTER TABLE tenant_memberships FORCE ROW LEVEL SECURITY; CREATE POLICY cams_membership_scope ON tenant_memberships USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)");
 await pool.query(await readFile('ops/rls-preauth-certificate-candidate.sql','utf8'));
 await pool.query(await readFile('ops/rls-journal-child-candidate.sql','utf8'));
 await pool.query("ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY; ALTER TABLE user_sessions FORCE ROW LEVEL SECURITY; CREATE POLICY cams_session_scope ON user_sessions USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)");
 const child=await pool.connect();
 try{
  await child.query('BEGIN');await child.query('SET LOCAL ROLE cams_browser_ci');
  await child.query("SELECT set_config('app.tenant_id',$1,true)",[credential[1].tenant]);
  assert.equal((await child.query('SELECT id FROM journal_lines')).rowCount,2);
  assert.equal((await child.query('SELECT id FROM journal_lines WHERE journal_entry_id=$1',[credential[0].journal])).rowCount,0);
  await child.query('SAVEPOINT denied_child');
  await assert.rejects(child.query("INSERT INTO journal_lines(journal_entry_id,account_code) VALUES ($1,'CI')",[credential[0].journal]),/row-level security/i);
  await child.query('ROLLBACK TO SAVEPOINT denied_child');
  await child.query("SELECT set_config('app.tenant_id','',true)");
  assert.equal((await child.query('SELECT id FROM journal_lines')).rowCount,0);
  await child.query('ROLLBACK');
 }finally{await child.query('ROLLBACK').catch(()=>{});child.release();}
 console.log('PASS parent-scoped journal child RLS: own reads, cross-tenant insert denied, missing context empty');
 await pool.query("ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY; ALTER TABLE audit_events FORCE ROW LEVEL SECURITY; CREATE POLICY cams_audit_tenant_scope ON audit_events USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)");
 await pool.query("BEGIN; SELECT set_config('cams.audit_runtime','cams_browser_ci',true); "+await readFile('ops/audit-append-gateway-candidate.sql','utf8')+" COMMIT;");
 await pool.query(await readFile('ops/audit-reader-candidate.sql','utf8'));
 // Apply the reviewed 45-policy rehearsal only to the disposable CI database.
 // Deliberately retain all 11 existing baseline policies and audit/pre-auth gateways.
 const expanded=(await readFile('ops/cp04-expanded-rls-rehearsal.sql','utf8'))
   .split('\n').filter(line=>!line.trim().startsWith('--')).join('\n')
   .split(';').map(statement=>statement.trim()).filter(Boolean);
 assert.equal(expanded[0],'BEGIN');assert.equal(expanded.at(-1),'ROLLBACK');
 assert.equal(expanded.filter(statement=>statement.startsWith('CREATE POLICY ')).length,45);
 const expansion=await pool.connect();
 try{
  await expansion.query('BEGIN');
  const before=await expansion.query("SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relforcerowsecurity");
  assert.equal(before.rows[0].n,12);
  for(const statement of expanded.slice(1,-3)){
   assert.match(statement,/^(SET LOCAL |ALTER TABLE public\.|CREATE POLICY )/);
   await expansion.query(statement);
  }
  const after=await expansion.query("SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relforcerowsecurity");
  assert.equal(after.rows[0].n,57);
  // Reuse the two reviewed restrictive child policies verbatim from PC-03.
  // Its isolated Neon operator guards are NOT run against this CI database.
  const pc03=await readFile('ops/pc03-rls-activation-candidate.sql','utf8');
  const restrictions=pc03.split('\n').filter(line=>/^CREATE POLICY (cams_release_program_scope|cams_journal_line_cost_center_scope) ON public\./.test(line));
  assert.equal(restrictions.length,2);
  assert.ok(restrictions.every(line=>line.includes('AS RESTRICTIVE FOR ALL TO PUBLIC')&&line.includes('WITH CHECK')));
  const prior=(await expansion.query("SELECT count(*)::int AS n FROM pg_policies WHERE schemaname='public'")).rows[0].n;
  assert.equal(prior,63);
  for(const statement of restrictions)await expansion.query(statement);
  const policyCount=(await expansion.query("SELECT count(*)::int AS n FROM pg_policies WHERE schemaname='public'")).rows[0].n;
  assert.equal(policyCount,65);
  const proofPolicies=(await expansion.query("SELECT policyname,cmd FROM pg_policies WHERE schemaname='public' AND tablename='lms_transcript_public_proofs' ORDER BY policyname")).rows;
  assert.deepEqual(proofPolicies,[{policyname:'cams_transcript_proof_exact_lookup',cmd:'SELECT'},{policyname:'cams_transcript_proof_tenant',cmd:'ALL'}]);
  const childPolicies=(await expansion.query("SELECT tablename,policyname,permissive FROM pg_policies WHERE schemaname='public' AND policyname IN ('cams_release_program_scope','cams_journal_line_cost_center_scope')")).rows;
  assert.equal(childPolicies.length,2);assert.ok(childPolicies.every(row=>row.permissive==='RESTRICTIVE'));
  await expansion.query('COMMIT');
 }finally{await expansion.query('ROLLBACK').catch(()=>{});expansion.release();}
 console.log('PASS disposable browser database expanded to 57 FORCE RLS tables and 65 policies before application startup');
 const readerPassword=randomBytes(24).toString('hex');
 await pool.query("ALTER ROLE cams_audit_reader PASSWORD '"+readerPassword+"'");
 const readerUrl=new URL(dbUrl);readerUrl.username='cams_audit_reader';readerUrl.password=readerPassword;
 const runtime=new URL(dbUrl);runtime.username='cams_browser_ci';runtime.password=runtimePassword;
 await mkdir('.next/standalone/.next',{recursive:true});
 await cp('.next/static','.next/standalone/.next/static',{recursive:true});
 await cp('public','.next/standalone/public',{recursive:true});
 await cp('drizzle','.next/standalone/drizzle',{recursive:true});
 app=spawn(process.execPath,['.next/standalone/server.js'],{env:{...process.env,NODE_ENV:'production',DATABASE_URL:runtime.toString(),CAMS_AUDIT_READER_DATABASE_URL:readerUrl.toString(),SESSION_SECRET:sessionSecret,SESSION_TTL_HOURS:'1',HOSTNAME:'127.0.0.1',PORT:'3100'},stdio:'ignore'});
 await until(async()=>{const r=await fetch(base+'/api/ready');return r.ok;},'Standalone readiness failed');
 chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
 const port=await until(async()=>Number((await readFile(join(dir,'DevToolsActivePort'),'utf8')).split('\n')[0]),'Browser failed to start');
 const target=await until(async()=>{const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();return pages.find(p=>p.type==='page');},'No browser target');
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let seq=0;const pending=new Map();
 ws.addEventListener('message',event=>{const m=JSON.parse(String(event.data));if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);if(m.error){p.reject(new Error('CDP command failed'));}else{p.resolve(m.result);}}});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error('Browser evaluation failed');return r.result.value;};
 const fill=async(selector,value)=>{await evaluate('document.querySelector('+JSON.stringify(selector)+').focus()');await call('Input.insertText',{text:value});};
 const submit=()=>evaluate("document.querySelector('button[type=submit]').click()");
 await call('Page.enable');await call('Network.enable');
 // Read-only responsive public UI acceptance against the disposable CI app.
 for(const width of [375,768,1440]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:base+'/'});
  await until(()=>evaluate("location.pathname==='/' && !!document.querySelector('img[src*=\"academy-learning.webp\"]') && document.querySelector('img[src*=\"academy-learning.webp\"]').naturalWidth>0"),'Editorial hero image did not load');
  assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"),true,'Homepage horizontal overflow at '+width);
  assert.equal(await evaluate("!!document.querySelector('a[href=\"/next-academy/register\"]')"),true,'NeXT CTA missing');
  await call('Page.navigate',{url:base+'/next-academy/register'});
  await until(()=>evaluate("location.pathname==='/next-academy/register' && !!document.querySelector('form input[name=pdpConsent]')"),'NeXT form unavailable');
  assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"),true,'NeXT page horizontal overflow at '+width);
  assert.equal(await evaluate("document.querySelector('input[name=adult]').required && document.querySelector('input[name=pdpConsent]').required"),true,'Required consent not present');
 }
 await call('Emulation.clearDeviceMetricsOverride');
 await call('Page.navigate',{url:base+'/login'});
 await until(()=>evaluate("!!document.querySelector('input[type=email]')"),'Login form unavailable');
 // Wait for hydration before interacting with controlled inputs.
 await sleep(1000);
 await fill('input[type=email]',email);await fill('input[type=password]',password);
 await submit();
 await until(()=>evaluate("!!document.querySelector('input[placeholder=\"6-digit authenticator code\"]')"),'MFA challenge not shown');
 assert.equal(await evaluate("fetch('/api/v1/auth/session').then(r=>r.status)"),401);
 let wrong='000000';if(verifyTotpCode(secret,wrong))wrong='111111';
 await fill('input[placeholder="6-digit authenticator code"]',wrong);await submit();
 await until(()=>evaluate("document.body.innerText.includes('Invalid MFA verification code')"),'Invalid MFA not rejected');
 await evaluate("(()=>{const e=document.querySelector('input[placeholder=\"6-digit authenticator code\"]');e.focus();e.select();})()");
 await call('Input.insertText',{text:generateCurrentTotpCode(secret)});await submit();
 await until(()=>evaluate("location.pathname.startsWith('/portal')"),'Authenticated portal navigation failed');
 const session=await evaluate("fetch('/api/v1/auth/session').then(async r=>({status:r.status,body:await r.json()}))");
 assert.equal(session.status,200);assert.equal(session.body.data.session.roleCode,'super_admin');assert.equal(session.body.data.session.mfaVerified,true);
 assert.equal(await fetch(base+'/api/v1/business-readiness').then(r=>r.status),401);
 const readiness=await evaluate("fetch('/api/v1/business-readiness').then(async r=>({status:r.status,body:await r.json()}))");
 assert.equal(readiness.status,200,'authenticated readiness');
 assert.equal(readiness.body.data.administratorReady,true);
 assert.equal(readiness.body.data.authenticatedMfa,true);
 assert.equal(readiness.body.data.productionCertification,'NOT_CERTIFIED');
 assert.equal(readiness.body.data.businessPrerequisitesReady,false,'missing cohort must not claim business ready');
 const governance=await evaluate("fetch('/api/v1/governance').then(async r=>({status:r.status,body:await r.json()}))");
 assert.equal(governance.status,200,'dedicated audit reader governance route');
 assert.equal(governance.body.data.auditChainIntegrity.valid,true);
 assert.ok(governance.body.data.auditChainIntegrity.totalChecked>=2);
 const publicCert=await fetch(base+'/api/v1/graduation?verify=VERIFY-hq-academic');
 assert.equal(publicCert.status,200);
 const projected=(await publicCert.json()).data;
 assert.equal(projected.verificationCode,'VERIFY-hq-academic');
 assert.ok(!('revocationReason' in projected)&&!('tenantId' in projected)&&!('studentId' in projected));
 assert.equal((await fetch(base+'/api/v1/graduation?verify=unknown')).status,404);
 console.log('PASS isolated audit gateway login, independent read-only governance identity, public certificate projection and composite FK denial');
 const cookies=await call('Network.getCookies',{urls:[base]});
 const cookie=cookies.cookies.find(c=>c.name==='rti_cams_session');assert.ok(cookie?.httpOnly&&cookie?.secure);
 const revoked=await evaluate("fetch('/api/v1/auth/logout',{method:'POST'}).then(r=>r.status)");assert.equal(revoked,200);
 assert.equal(await evaluate("fetch('/api/v1/auth/session').then(r=>r.status)"),401);
 // Actual authenticated HTTP route coverage under active session and journal RLS.
 for(const [i,c] of credential.entries()){
  const response=await fetch(base+'/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:c.mail,password:c.pw,totpCode:generateCurrentTotpCode(c.mfa)})});
  assert.equal(response.status,200,'finance fixture login');
  const token=(await response.json()).data.token;
  const finance=await fetch(base+'/api/v1/finance',{headers:{Authorization:'Bearer '+token}});
  assert.equal(finance.status,200,'authenticated finance route');
  const data=(await finance.json()).data;
  assert.equal(data.journals.length,i===0?2:1);
  assert.equal(data.journalLines.length,i===0?4:2);
  if(i===1){assert.ok(data.journals.every(j=>j.tenantId===c.tenant));assert.ok(data.journalLines.every(l=>l.journalEntryId===c.journal));}
 }
 console.log('PASS authenticated HQ and regional finance route with journal child and session RLS enabled');
 // Create scoped, nonempty academic fixtures after the empty-master readiness assertion.
 for(const [i,c] of academicCredentials.entries()){
  await pool.query("INSERT INTO cohorts(tenant_id,cohort_code,name,program_id,curriculum_version,start_date,end_date) VALUES($1,$2,'Synthetic cohort',$3,'1.0.0',now(),now()+interval '1 day')",[c.tenant,'CI-RLS-COHORT-'+i,program.id]);
 }
 const publicPrograms=await fetch(base+'/api/v1/programs');
 assert.equal(publicPrograms.status,200);
 const publicCatalog=(await publicPrograms.json()).data;
 assert.equal(publicCatalog.programs.length,0,'unapproved catalog item not public');
 assert.equal(publicCatalog.cohorts.length,0,'no public cohort disclosure');
 assert.equal(publicCatalog.sessions.length,0,'no public session disclosure');
 const inquiry={fullName:'Synthetic CI Inquiry',email:'rls-inquiry@example.invalid',phone:'000000000',publicInquiry:true};
 for(let i=0;i<2;i++){
  const response=await fetch(base+'/api/v1/leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(inquiry)});
  assert.equal(response.status,202,'public CRM inquiry or duplicate accepted without disclosure');
  assert.deepEqual((await response.json()).data,{received:true});
 }
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM leads WHERE email=$1 AND tenant_id=$2",[inquiry.email,hq.id])).rows[0].n,1);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM leads WHERE email=$1",[inquiry.email])).rows[0].n,1);
 console.log('PASS public catalog projection and HQ inquiry deduplication under expanded RLS');
 for(const [i,c] of academicCredentials.entries()){
  const response=await fetch(base+'/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:c.mail,password:c.pw,totpCode:generateCurrentTotpCode(c.mfa)})});
  assert.equal(response.status,200,'academic fixture login');
  const token=(await response.json()).data.token;
  const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
  const academic=await fetch(base+'/api/v1/programs',{headers});
  assert.equal(academic.status,200,'authenticated academic catalog');
  const scopedCatalog=(await academic.json()).data;
  assert.equal(scopedCatalog.cohorts.length,i===0?2:1);
  if(i===1)assert.ok(scopedCatalog.cohorts.every(row=>row.tenantId===c.tenant));
  const admission=await fetch(base+'/api/v1/admissions',{headers});
  assert.equal(admission.status,200,'authenticated admissions');
  const scopedAdmission=(await admission.json()).data;
  assert.equal(scopedAdmission.cohorts.length,i===0?2:1);
  assert.equal(scopedAdmission.students.length,i===0?2:1);
  if(i===1){assert.ok(scopedAdmission.cohorts.every(row=>row.tenantId===c.tenant));assert.ok(scopedAdmission.students.every(row=>row.tenantId===c.tenant));}
  const result=await fetch(base+'/api/v1/graduation',{headers});
  assert.equal(result.status,200,'authenticated graduation route');
  const data=(await result.json()).data;
  assert.equal(data.alumni.length,i===0?2:1,'HQ consolidation or regional isolation');
  if(i===1)assert.ok(data.alumni.every(a=>a.tenantId===c.tenant));
  const missing=await fetch(base+'/api/v1/graduation',{method:'POST',headers,body:JSON.stringify({enrollmentId:'00000000-0000-4000-8000-000000000001'})});
  assert.equal(missing.status,404,'unknown enrollment must not be issued');
 }
 console.log('PASS authenticated HQ and regional graduation, academic catalog and admissions under expanded RLS, missing enrollment denial');
 const persisted=await pool.query("SELECT count(*)::int AS n FROM user_sessions WHERE revoked_at IS NOT NULL");assert.equal(persisted.rows[0].n,1);
 console.log('PASS isolated Chromium login form, MFA required, invalid MFA denial, valid TOTP, authorized portal, secure cookie, logout and persisted revocation');
}finally{
 ws?.close();chrome?.kill();app?.kill();await pool.end();await db.close();await sleep(500);await rm(dir,{recursive:true,force:true});
}
