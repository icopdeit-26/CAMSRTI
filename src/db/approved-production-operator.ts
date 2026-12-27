// Human-operated only. No passwords, OTPs, connection URLs or raw errors in logs.
import {open,realpath,readdir,readFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {sql} from 'drizzle-orm';
import {assertHostingerEnvironment,assertProductionDatabaseBinding,isHostingerBusiness} from '../config/hosting';
import {createOperatorDatabase,operatorDatabaseUrl} from './operator';
import type {AppDatabase} from './client';
export function assertMasterOperatorIdentity(rows: {role:string;db:string;tls:boolean;bypassrls:boolean;superuser:boolean}[]){
 if(rows.length!==1||rows[0]?.role!=='cams_migrator'||rows[0]?.db!=='camsrti'||rows[0]?.tls!==true||rows[0]?.bypassrls!==true||rows[0]?.superuser!==false)throw new Error('Database identity mismatch');
}
export async function runApprovedOperator<T>(config:{confirmationVariable:string;confirmationValue:string;inputVariable:string},apply:(db:AppDatabase,input:unknown)=>Promise<T>){
 if(!process.stdin.isTTY||!process.stdout.isTTY||process.env.CI||process.env.NODE_ENV!=='production'||!isHostingerBusiness()||process.env.CAMS_DEPLOYMENT_STAGE!=='production'||process.env[config.confirmationVariable]!==config.confirmationValue)throw new Error('Protected production operator required');
 assertHostingerEnvironment();
 assertProductionDatabaseBinding();
 const sha=process.env.CAMS_EXPECTED_RELEASE_SHA;
 const git=(args:string[])=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 if(!/^[a-f0-9]{40}$/.test(sha??'')||git(['rev-parse','HEAD'])!==sha||git(['status','--porcelain','--untracked-files=normal']))throw new Error('Exact clean approved checkout required');
 const target=new URL(operatorDatabaseUrl()??''),runtime=new URL(process.env.DATABASE_URL??'');
 if(target.username!=='cams_migrator'||target.pathname!=='/camsrti'||target.hostname!=='ep-shiny-star-bi436oxo.c-5.ap-southeast-1.aws.neon.tech'||runtime.hostname.replace(/-pooler(?=\.)/,'')!==target.hostname||runtime.pathname!==target.pathname||process.env.CAMS_BOOTSTRAP_EXPECTED_HOST!==target.hostname||process.env.CAMS_BOOTSTRAP_EXPECTED_DATABASE!=='camsrti')throw new Error('Verified direct operator endpoint required');
 const file=process.env[config.inputVariable];
 if(!file||!path.isAbsolute(file))throw new Error('Private input path required');
 const checkout=await realpath(process.cwd()),location=await realpath(file);
 if(location===checkout||location.startsWith(checkout+path.sep))throw new Error('Input outside checkout required');
 const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
 let input:unknown;
 try{const stat=await handle.stat();if(!stat.isFile()||stat.size>65536||(stat.mode&0o077)!==0)throw new Error('Private regular file required');input=JSON.parse(await handle.readFile('utf8'));}finally{await handle.close();}
 const container=createOperatorDatabase();
 try{
  if(container.dialect!=='postgres')throw new Error('Native PostgreSQL required');
  const result=await container.db.execute(sql`SELECT current_user AS role,current_database() AS db,(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls,rolbypassrls AS bypassrls,rolsuper AS superuser FROM pg_roles WHERE rolname=current_user`);
  const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as {role:string;db:string;tls:boolean;bypassrls:boolean;superuser:boolean}[];
  assertMasterOperatorIdentity(rows);
  const ledger=await container.db.execute(sql`SELECT filename,checksum FROM public._rti_schema_migrations`);
  const entries=(Array.isArray(ledger)?ledger:(ledger as {rows?:unknown[]}).rows??[]) as {filename:string;checksum:string|null}[];
  const files=(await readdir('drizzle')).filter(f=>f.endsWith('.sql'));
  if(!files.length||entries.length!==files.length)throw new Error('Migration inventory mismatch');
  for(const f of files){const hash=createHash('sha256').update(await readFile(path.join('drizzle',f))).digest('hex');if(entries.find(e=>e.filename===f)?.checksum!==hash)throw new Error('Migration checksum mismatch');}
  const response=await fetch('https://cams.rtiinstitute.id/api/ready',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error('Public release readiness failed');
  const ready=await response.json();if(ready.ready!==true||ready.commit!==sha)throw new Error('Deployed release mismatch');
  return await apply(container.db,input);
 }finally{await container.close();}
}
