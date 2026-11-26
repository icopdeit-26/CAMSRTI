import {and,eq,isNotNull,isNull} from 'drizzle-orm';
import {getDb} from '@/db/client';
import {lmsTranscripts} from '@/db/schema';
import {learningSession,learningScope,requireCohort} from '@/lib/learning/scope';
import {apiError,getCorrelationId,DomainValidationError} from '@/lib/http/api';
import {transcriptDigest} from '@/lib/learning/transcript';
import {z} from 'zod';
function escapeHtml(value:unknown){return String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");}
export async function GET(request:Request){const corr=getCorrelationId(request);try{
 const s=await learningSession(request),scope=await learningScope(s,true),id=new URL(request.url).searchParams.get('id');
 if(!z.string().uuid().safeParse(id).success)throw new DomainValidationError('Invalid transcript.','INVALID_ID');
 const [t]=await getDb().select().from(lmsTranscripts).where(and(eq(lmsTranscripts.id,id!),eq(lmsTranscripts.tenantId,s.tenantId),isNotNull(lmsTranscripts.issuedAt),isNull(lmsTranscripts.revokedAt)));
 if(!t||(!scope.manager&&scope.studentId!==t.studentId)||transcriptDigest(t.snapshot)!==t.digest)throw new DomainValidationError('Transcript unavailable.','NOT_FOUND',404);
 requireCohort(scope,t.cohortId);
 const v=t.snapshot;const fields=['studentNumber','name','program','cohort','curriculumVersion','finalScore','attendance'];
 const table=fields.map(k=>'<tr><th>'+escapeHtml(k)+'</th><td>'+escapeHtml(v[k])+'</td></tr>').join('');
 const groups=['grades','lmsGrades','competencies'].map(k=>'<h2>'+escapeHtml(k)+'</h2><ul>'+(Array.isArray(v[k])?v[k].map(item=>'<li>'+escapeHtml(Object.values(item as Record<string,unknown>).join(' · '))+'</li>').join(''):'')+'</ul>').join('');
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><title>RTI Academic Transcript</title><style>@page{size:A4;margin:20mm}body{font:15px system-ui;color:#2b124c;max-width:800px;margin:32px auto;padding:20px}table{border-collapse:collapse;width:100%}td,th{text-align:left;border-bottom:1px solid #ddd;padding:8px}h2{font-size:17px}p{overflow-wrap:anywhere}</style><h1>RTI CyberAcademy</h1><h2>Issued Academic Transcript</h2><p>Number: '+escapeHtml(t.id)+'<br>Issued: '+escapeHtml(t.issuedAt?.toISOString())+'</p><table>'+table+'</table>'+groups+'<h2>Verification</h2><p>Code: '+escapeHtml(t.verificationCode)+'</p><p>SHA-256: '+escapeHtml(t.digest)+'</p><p>Use the academy verification endpoint to validate current status. Print or save as PDF using the browser.</p></html>';
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox"}});
 }catch(e){return apiError(e,corr);}}
