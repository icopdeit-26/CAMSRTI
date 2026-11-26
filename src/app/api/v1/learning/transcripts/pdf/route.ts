import {and,eq,isNotNull,isNull} from 'drizzle-orm';
import {getDb} from '@/db/client';
import {lmsTranscripts} from '@/db/schema';
import {learningSession,learningScope,requireCohort} from '@/lib/learning/scope';
import {apiError,getCorrelationId,DomainValidationError} from '@/lib/http/api';
import {transcriptDigest} from '@/lib/learning/transcript';
import {z} from 'zod';
import {renderTranscriptPdf} from '@/lib/learning/pdf';
export const runtime='nodejs';
export async function GET(request:Request){const corr=getCorrelationId(request);try{
 const s=await learningSession(request),scope=await learningScope(s,true),id=new URL(request.url).searchParams.get('id');
 if(!z.string().uuid().safeParse(id).success)throw new DomainValidationError('Invalid transcript.','INVALID_ID');
 const [t]=await getDb().select().from(lmsTranscripts).where(and(eq(lmsTranscripts.id,id!),eq(lmsTranscripts.tenantId,s.tenantId),isNotNull(lmsTranscripts.issuedAt),isNull(lmsTranscripts.revokedAt)));
 if(!t||(!scope.manager&&scope.studentId!==t.studentId)||transcriptDigest(t.snapshot)!==t.digest)throw new DomainValidationError('Transcript unavailable.','NOT_FOUND',404);
 requireCohort(scope,t.cohortId);
 const bytes=await renderTranscriptPdf({id:t.id,issuedAt:t.issuedAt!.toISOString(),snapshot:t.snapshot,digest:t.digest,verificationCode:t.verificationCode});
 return new Response(new Uint8Array(bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="transcript-'+t.id+'.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){return apiError(e,corr);}}
