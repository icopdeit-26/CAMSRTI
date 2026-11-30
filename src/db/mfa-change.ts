import {open,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {sql} from 'drizzle-orm';
import {createOperatorDatabase} from './operator';
import {isHostingerBusiness} from '../config/hosting';
import {changeMfaWithIndependentApproval} from './mfa-lifecycle';

async function main(){
 if(process.env.NODE_ENV!=='production'||process.env.CAMS_MFA_CONFIRM!=='INDEPENDENT_IDENTITY_REVIEW'||
   process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0')throw new Error('Explicit production operator confirmation and verified TLS required');
 const file=process.env.CAMS_MFA_INPUT_FILE,expected=process.env.CAMS_MFA_EXPECTED_DATABASE;
 if(!file||!path.isAbsolute(file)||!expected)throw new Error('Absolute protected input and expected database required');
 const checkout=await realpath(process.cwd()),location=await realpath(file);
 if(location===checkout||location.startsWith(checkout+path.sep))throw new Error('MFA input must be outside repository');
 const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
 let input;
 try{
  const metadata=await handle.stat();
  if(!metadata.isFile()||metadata.size>16384||(metadata.mode&0o077)!==0)throw new Error('Private regular input file required');
  input=JSON.parse(await handle.readFile('utf8'));
 }finally{await handle.close();}
 // A runtime role must never be repurposed as the central identity operator.
 const container=createOperatorDatabase();
 try{
  if(container.dialect!=='postgres')throw new Error('Native PostgreSQL required');
  const result=await container.db.execute(sql`SELECT current_database() AS name,(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls`);
  const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as {name:string;tls:boolean}[];
  if(rows.length!==1||rows[0]?.name!==expected||(isHostingerBusiness()&&rows[0]?.tls!==true))throw new Error('MFA operator database identity or TLS mismatch');
  await changeMfaWithIndependentApproval(container.db,input);
  console.log('MFA change committed; sessions revoked. Remove protected input file.');
 }finally{await container.close();}
}
main().catch(()=>{console.error('MFA change rejected. Review authorization, database identity and protected input.');process.exitCode=1;});
