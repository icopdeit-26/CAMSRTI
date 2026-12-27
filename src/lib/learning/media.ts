import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,writeFile,readFile,unlink,realpath} from 'node:fs/promises';
import path from 'node:path';
import {isHostingerBusiness} from '@/config/hosting';
import {serviceConfig,serviceFetch,boundedBody} from './external-service';
const run=promisify(execFile);
export const MAX_MEDIA=20*1024*1024;
export function detectMedia(name:string,bytes:Buffer){
 if(!/^[A-Za-z0-9_-]{1,150}\.(pdf|png|jpg|jpeg|mp4|mp3)$/i.test(name)||!bytes.length||bytes.length>MAX_MEDIA)throw new Error('Unsupported media');
 const ext=path.extname(name).toLowerCase();
 if(ext==='.pdf'&&bytes.subarray(0,5).toString()==='%PDF-')return 'application/pdf';
 if(ext==='.png'&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
 if(['.jpg','.jpeg'].includes(ext)&&bytes.subarray(0,3).equals(Buffer.from([255,216,255])))return 'image/jpeg';
 if(ext==='.mp4'&&bytes.subarray(4,8).toString()==='ftyp')return 'video/mp4';
 if(ext==='.mp3'&&(bytes.subarray(0,3).toString()==='ID3'||(bytes[0]===255&&((bytes[1]??0)&224)===224)))return 'audio/mpeg';
 throw new Error('File signature mismatch');
}
export function mediaDigest(b:Buffer){return createHash('sha256').update(b).digest('hex');}
async function root(){
 const configured=process.env.LMS_PRIVATE_MEDIA_DIR;
 if(!configured||!path.isAbsolute(configured))throw new Error('Private storage unavailable');
 await mkdir(configured,{recursive:true,mode:0o700});const dir=await realpath(configured);
 const app=await realpath(process.cwd());if(dir===app||dir.startsWith(app+path.sep)||dir===path.parse(dir).root)throw new Error('Private storage must be outside application root');
 return dir;
}
async function location(key:string){if(!/^[a-f0-9-]{36}$/.test(key))throw new Error('Invalid storage key');return path.join(await root(),key);}
function storage(key:string){
 if(!/^[a-f0-9-]{36}$/.test(key))throw new Error('Invalid storage key');
 const config=serviceConfig(process.env.LMS_PRIVATE_STORAGE_URL,process.env.LMS_PRIVATE_STORAGE_TOKEN);
 const endpoint=new URL(config.endpoint);endpoint.pathname=endpoint.pathname.replace(/\/$/,'')+'/'+key;
 return {endpoint,token:config.token};
}
async function externalScan(bytes:Buffer){
 if(!bytes.length||bytes.length>MAX_MEDIA)throw new Error('Media size limit');
 const {endpoint,token}=serviceConfig(process.env.LMS_EXTERNAL_SCAN_URL,process.env.LMS_EXTERNAL_SCAN_TOKEN);
 const digest=mediaDigest(bytes);
 const response=await serviceFetch(endpoint,token,{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':digest},body:new Uint8Array(bytes)});
 const result=JSON.parse((await boundedBody(response,4096)).toString('utf8'));
 if(result.verdict!=='clean'||result.sha256!==digest)throw new Error('Media scan not clean or unverifiable');
}
export async function saveScannedMedia(key:string,bytes:Buffer){
 if(isHostingerBusiness()){
  const {endpoint,token}=storage(key);
  await externalScan(bytes);
  const response=await serviceFetch(endpoint,token,{method:'PUT',headers:{'Content-Type':'application/octet-stream','If-None-Match':'*','X-Content-SHA256':mediaDigest(bytes)},body:new Uint8Array(bytes)});
  if(response.status!==201)throw new Error('Private storage create failed');
  return;
 }
 const filename=await location(key);await writeFile(filename,bytes,{flag:'wx',mode:0o600});
 try{await run('clamdscan',['--no-summary',...(process.env.LMS_CLAMD_CONFIG?['--config-file='+process.env.LMS_CLAMD_CONFIG,'--stream']:['--fdpass']),filename],{timeout:60000,maxBuffer:65536});}
 catch{await unlink(filename).catch(()=>{});throw new Error('Media scan failed or file rejected');}
}
export async function readMedia(key:string,digest:string){const b=isHostingerBusiness()?await (async()=>{const {endpoint,token}=storage(key);return boundedBody(await serviceFetch(endpoint,token),MAX_MEDIA);})():await readFile(await location(key));if(b.length>MAX_MEDIA||mediaDigest(b)!==digest)throw new Error('Media integrity failure');return b;}
export async function deleteMedia(key:string){if(isHostingerBusiness()){const {endpoint,token}=storage(key);const response=await serviceFetch(endpoint,token,{method:'DELETE'});if(![204,404].includes(response.status))throw new Error('Private storage delete failed');return;}await unlink(await location(key));}
