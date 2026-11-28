import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const execute=promisify(execFile);
export function verificationUrl(code:string,appUrl=process.env.APP_URL){
 if(!appUrl||!/^[a-f0-9]{64}$/.test(code))throw new Error('Verification configuration invalid');
 const origin=new URL(appUrl);
 if(origin.protocol!=='https:'||origin.username||origin.password)throw new Error('HTTPS application origin required');
 const target=new URL('/api/v1/learning/transcripts',origin.origin);target.searchParams.set('verify',code);return target.toString();
}
export async function renderTranscriptPdf(record:{id:string;issuedAt:string;snapshot:Record<string,unknown>;digest:string;verificationCode:string}){
 const dir=await mkdtemp(path.join(tmpdir(),'rti-transcript-'));
 try{
 const input=path.join(dir,'input.json'),output=path.join(dir,'output.pdf');
 await writeFile(input,JSON.stringify({...record,verificationUrl:verificationUrl(record.verificationCode)}),{mode:0o600});
 await execute(process.env.LMS_PDF_PYTHON??'/opt/lms-pdf/bin/python',['ops/render-transcript.py',input,output],{timeout:30000,maxBuffer:65536});
 const bytes=await readFile(output);if(bytes.length>10*1024*1024||bytes.subarray(0,5).toString()!=='%PDF-')throw new Error('Invalid PDF output');return bytes;
 }finally{await rm(dir,{recursive:true,force:true});}
}
