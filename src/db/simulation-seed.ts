import {mkdir,writeFile,realpath} from 'node:fs/promises';
import path from 'node:path';
import {assertLocalSimulation,createSimulationMaster} from './simulation-master';

async function main(){
 const raw=process.env.CAMS_SIMULATION_DIRECTORY;
 if(!raw||!path.isAbsolute(raw))throw new Error('Absolute new simulation directory required');
 const parent=await realpath(path.dirname(raw)),dir=path.join(parent,path.basename(raw));
 const checkout=await realpath(process.cwd());
 if(dir===checkout||dir.startsWith(checkout+path.sep))throw new Error('Private directory outside checkout required');
 const url='pglite://'+path.join(dir,'database');
 assertLocalSimulation(process.env,url);
 await mkdir(dir,{mode:0o700}); // Fails if already exists; never overwrite or reset.
 const result=await createSimulationMaster(url);
 await writeFile(path.join(dir,'private-accounts.json'),JSON.stringify(result.credentials,null,2),{flag:'wx',mode:0o600});
 await writeFile(path.join(dir,'summary.json'),JSON.stringify(result.summary,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify(result.summary));
 console.log('Simulation created. Use the private account file locally; bind dev server to loopback only.');
}
main().catch(()=>{console.error('Simulation creation stopped. Check local-only configuration and use a fresh private directory; no credentials printed.');process.exitCode=1;});
