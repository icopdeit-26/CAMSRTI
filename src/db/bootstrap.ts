import { open, realpath } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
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
 const db=createOperatorDatabase();
 try{
  if(db.dialect!=='postgres')throw new Error('PostgreSQL required');
  const result=await db.db.execute(sql`SELECT current_database() AS name`);
  const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as {name:string}[];
  if(rows[0]?.name!==expected)throw new Error('Bootstrap database identity mismatch');
  await bootstrapProduction(db.db,input);
  console.log('Initial administrator provisioned. Remove the bootstrap input file securely.');
 }finally{await db.close();}
}
main().catch(()=>{console.error('Bootstrap failed; no credentials printed. Check configuration and clean database requirement.');process.exitCode=1;});
