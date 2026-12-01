import { open, realpath, readdir, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {operatorDatabaseUrl} from './operator';
import {assertHostingerEnvironment,isHostingerBusiness} from '../config/hosting';
import {sql} from 'drizzle-orm';
import { createOperatorDatabase } from './operator';
import { bootstrapProduction } from './production-bootstrap';
async function main(){
 if(process.env.NODE_ENV!=='production'||process.env.CAMS_BOOTSTRAP_CONFIRM!=='INITIAL_EMPTY_DATABASE')throw new Error('Explicit production bootstrap confirmation required');
 const file=process.env.CAMS_BOOTSTRAP_INPUT_FILE;
 if(!file)throw new Error('Mount a protected bootstrap input file');
 const expected=process.env.CAMS_BOOTSTRAP_EXPECTED_DATABASE;
 if(!expected||!path.isAbsolute(file))throw new Error('Explicit database identity and absolute protected input path required');
 const app=await realpath(process.cwd()), location=await realpath(file);
 if(location===app||location.startsWith(app+path.sep))throw new Error('Bootstrap input must be outside repository');
 const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
 let input;
 try{
  const stat=await handle.stat();
  if(!stat.isFile()||stat.size>16384||(stat.mode&0o077)!==0)throw new Error('Bootstrap file must be private (0600)');
  input=JSON.parse(await handle.readFile('utf8'));
 }finally{await handle.close();}
 const stage=process.env.CAMS_DEPLOYMENT_STAGE;
 const managed=isHostingerBusiness();
 if(stage!==undefined&&stage!=='staging'&&stage!=='production')throw new Error('Invalid deployment stage');
 if(stage!==undefined&&!managed)throw new Error('Explicit managed hosting profile required');
 if(managed){
  assertHostingerEnvironment();
  if(expected!=='camsrti')throw new Error('Expected managed CAMSRTI database required');
  if(process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0')throw new Error('TLS verification required');
  const target=new URL(operatorDatabaseUrl()??'');
  const expectedHost=process.env.CAMS_BOOTSTRAP_EXPECTED_HOST;
  if(!expectedHost||target.hostname!==expectedHost||target.pathname!=='/camsrti'||target.username!=='cams_migrator'||target.hostname.includes('-pooler')||target.searchParams.getAll('sslmode').length!==1||target.searchParams.get('sslmode')!=='verify-full'||[...target.searchParams.keys()].some(key=>key!=='sslmode'&&key!=='channel_binding'))throw new Error('Explicit direct managed migrator identity and TLS required');
  const runtime=new URL(process.env.DATABASE_URL??'');
  if(runtime.pathname!==target.pathname||runtime.hostname.replace(/-pooler(?=\.)/,'')!==target.hostname)throw new Error('Runtime and operator must target the same managed database');
 }
 const db=createOperatorDatabase();
 try{
  if(db.dialect!=='postgres')throw new Error('PostgreSQL required');
  const result=await db.db.execute(sql`SELECT current_database() AS name,current_user AS role,(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls`);
  const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as {name:string;role:string;tls:boolean}[];
  if(rows.length!==1||rows[0]?.name!==expected||(managed&&(rows[0]?.role!=='cams_migrator'||rows[0]?.tls!==true)))throw new Error('Bootstrap database identity mismatch');
  const ledger=await db.db.execute(sql`SELECT filename,checksum FROM public._rti_schema_migrations`);
  const entries=(Array.isArray(ledger)?ledger:(ledger as {rows?:unknown[]}).rows??[]) as {filename:string;checksum:string|null}[];
  const files=(await readdir(path.resolve(process.cwd(),'drizzle'))).filter(f=>f.endsWith('.sql'));
  if(!files.length||entries.length!==files.length)throw new Error('Migration inventory mismatch');
  for(const name of files){
   const checksum=createHash('sha256').update(await readFile(path.resolve(process.cwd(),'drizzle',name))).digest('hex');
   if(entries.find(e=>e.filename===name)?.checksum!==checksum)throw new Error('Migration checksum mismatch');
  }
  await bootstrapProduction(db.db,input);
  console.log('Initial administrator provisioned. Remove the bootstrap input file securely.');
 }finally{await db.close();}
}
main().catch(()=>{console.error('Bootstrap failed; no credentials printed. Check configuration and clean database requirement.');process.exitCode=1;});
