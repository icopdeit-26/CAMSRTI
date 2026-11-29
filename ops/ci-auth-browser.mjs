// Disposable CI browser acceptance only. No production credentials or endpoints.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdtemp,readFile,rm,cp,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {Pool} from 'pg';
import {createDatabase} from '../src/db/client.ts';
import {bootstrapProduction} from '../src/db/production-bootstrap.ts';
import {generateTotpSecret,generateCurrentTotpCode,verifyTotpCode} from '../src/lib/security/auth.ts';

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
 await bootstrapProduction(db.db,{email,fullName:'CI Browser Administrator',legalName:'CI Academy',password,mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)});
 await pool.query("CREATE ROLE cams_browser_ci LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD '"+runtimePassword+"'");
 const grant=(await readFile('ops/hostinger-runtime-grants.sql','utf8')).replace(":'runtime_role'","'cams_browser_ci'");
 await pool.query(grant);
 const runtime=new URL(dbUrl);runtime.username='cams_browser_ci';runtime.password=runtimePassword;
 await mkdir('.next/standalone/.next',{recursive:true});
 await cp('.next/static','.next/standalone/.next/static',{recursive:true});
 await cp('drizzle','.next/standalone/drizzle',{recursive:true});
 app=spawn(process.execPath,['.next/standalone/server.js'],{env:{...process.env,NODE_ENV:'production',DATABASE_URL:runtime.toString(),SESSION_SECRET:sessionSecret,SESSION_TTL_HOURS:'1',HOSTNAME:'127.0.0.1',PORT:'3100'},stdio:'ignore'});
 await until(async()=>{const r=await fetch(base+'/api/ready');return r.ok;},'Standalone readiness failed');
 chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
 const port=await until(async()=>Number((await readFile(join(dir,'DevToolsActivePort'),'utf8')).split('\n')[0]),'Browser failed to start');
 const target=await until(async()=>{const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();return pages.find(p=>p.type==='page');},'No browser target');
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let seq=0;const pending=new Map();
 ws.addEventListener('message',event=>{const m=JSON.parse(String(event.data));if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(new Error('CDP command failed')):p.resolve(m.result);}});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error('Browser evaluation failed');return r.result.value;};
 const fill=async(selector,value)=>{await evaluate('document.querySelector('+JSON.stringify(selector)+').focus()');await call('Input.insertText',{text:value});};
 const submit=()=>evaluate("document.querySelector('button[type=submit]').click()");
 await call('Page.enable');await call('Network.enable');await call('Page.navigate',{url:base+'/login'});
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
 const cookies=await call('Network.getCookies',{urls:[base]});
 const cookie=cookies.cookies.find(c=>c.name==='rti_cams_session');assert.ok(cookie?.httpOnly&&cookie?.secure);
 const revoked=await evaluate("fetch('/api/v1/auth/logout',{method:'POST'}).then(r=>r.status)");assert.equal(revoked,200);
 assert.equal(await evaluate("fetch('/api/v1/auth/session').then(r=>r.status)"),401);
 const persisted=await pool.query("SELECT count(*)::int AS n FROM user_sessions WHERE revoked_at IS NOT NULL");assert.equal(persisted.rows[0].n,1);
 console.log('PASS isolated Chromium login form, MFA required, invalid MFA denial, valid TOTP, authorized portal, secure cookie, logout and persisted revocation');
}finally{
 ws?.close();chrome?.kill();app?.kill();await pool.end();await db.close();await sleep(500);await rm(dir,{recursive:true,force:true});
}
