import {readFile,stat} from 'node:fs/promises';
import {getDbContainer} from './client';
import {changeMfaWithIndependentApproval} from './mfa-lifecycle';
async function main(){
 if(process.env.NODE_ENV!=='production'||process.env.CAMS_MFA_CONFIRM!=='INDEPENDENT_IDENTITY_REVIEW')throw new Error('Explicit production operator confirmation required');
 const file=process.env.CAMS_MFA_INPUT_FILE;if(!file)throw new Error('Protected input file required');
 const metadata=await stat(file);if(!metadata.isFile()||(metadata.mode&0o077)!==0)throw new Error('Private input file permissions required');
 const container=getDbContainer();
 try{if(container.dialect!=='postgres')throw new Error('Native PostgreSQL required');await changeMfaWithIndependentApproval(container.db,JSON.parse(await readFile(file,'utf8')));console.log('MFA change committed; sessions revoked. Remove protected input file.');}finally{await container.close();}
}
main().catch(()=>{console.error('MFA change rejected. Review authorization and protected input.');process.exitCode=1;});
