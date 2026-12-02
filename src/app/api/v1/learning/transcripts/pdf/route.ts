import {learningSession} from '@/lib/learning/scope';
import {readIssuedTranscript} from '@/lib/learning/transcript-access';
import {apiError,getCorrelationId,DomainValidationError} from '@/lib/http/api';
import {z} from 'zod';
import {renderTranscriptPdf} from '@/lib/learning/pdf';
export const runtime='nodejs';
export async function GET(request:Request){const corr=getCorrelationId(request);try{
 const s=await learningSession(request),id=new URL(request.url).searchParams.get('id');
 if(!z.string().uuid().safeParse(id).success)throw new DomainValidationError('Invalid transcript.','INVALID_ID');
 const t=await readIssuedTranscript(s,id!);
 const bytes=await renderTranscriptPdf({id:t.id,issuedAt:t.issuedAt!.toISOString(),snapshot:t.snapshot,digest:t.digest,verificationCode:t.verificationCode});
 return new Response(new Uint8Array(bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="transcript-'+t.id+'.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){return apiError(e,corr);}}
