import {createHash} from 'node:crypto';
import {eq,sql} from 'drizzle-orm';
import type {AppDatabase} from '@/db/client';
import {lmsTranscriptPublicProofs} from '@/db/schema';
export async function verifyPublicTranscript(db:AppDatabase,code:string):Promise<boolean>{
 if(!/^[a-f0-9]{64}$/.test(code))return false;
 const hash=createHash('sha256').update(code,'utf8').digest('hex');
 return db.transaction(async tx=>{
  await tx.execute(sql`SELECT set_config('app.tenant_id','',true),set_config('app.transcript_proof_hash',${hash},true)`);
  const [row]=await tx.select({valid:lmsTranscriptPublicProofs.valid}).from(lmsTranscriptPublicProofs).where(eq(lmsTranscriptPublicProofs.codeHash,hash));
  return row?.valid===true;
 });
}
