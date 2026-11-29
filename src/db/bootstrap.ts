import { readFile } from 'node:fs/promises';
import { createOperatorDatabase } from './operator';
import { bootstrapProduction } from './production-bootstrap';
async function main(){
 if(process.env.NODE_ENV!=='production'||process.env.CAMS_BOOTSTRAP_CONFIRM!=='INITIAL_EMPTY_DATABASE')throw new Error('Explicit production bootstrap confirmation required');
 const file=process.env.CAMS_BOOTSTRAP_INPUT_FILE;
 if(!file)throw new Error('Mount a protected bootstrap input file');
 const db=createOperatorDatabase();
 try{if(db.dialect!=='postgres')throw new Error('PostgreSQL required');await bootstrapProduction(db.db,JSON.parse(await readFile(file,'utf8')));console.log('Initial administrator provisioned. Remove the bootstrap input file securely.');}finally{await db.close();}
}
main().catch(()=>{console.error('Bootstrap failed; no credentials printed. Check configuration and clean database requirement.');process.exitCode=1;});
