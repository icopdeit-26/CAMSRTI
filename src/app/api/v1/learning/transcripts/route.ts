import {randomBytes} from 'node:crypto';
import {and,eq,inArray,isNull,isNotNull} from 'drizzle-orm';
import {z} from 'zod';
import {getDb} from '@/db/client';
import {withTenantTransaction,setTenantContext} from '@/db/tenant-context';
import {withAtomicDatabaseMutation} from '@/db/atomic';
import {recordAuditEvent} from '@/lib/security/audit';
import {transcriptScope,assertGraduationEvidence} from '@/lib/learning/transcript-access';
import {lmsTranscripts,enrollments,students,cohorts,programs,assessmentResults,assessments,competencyPassports,lmsActivities,lmsSubmissions} from '@/db/schema';
import {learningSession,requireCohort,isManager} from '@/lib/learning/scope';
import {apiSuccess,apiError,getCorrelationId,DomainValidationError,enforceRateLimit} from '@/lib/http/api';
import {transcriptDigest} from '@/lib/learning/transcript';
import {verifyPublicTranscript} from '@/lib/learning/transcript-public-proof';
const action=z.discriminatedUnion('action',[z.object({action:z.literal('draft'),enrollmentId:z.string().uuid()}),z.object({action:z.literal('issue'),id:z.string().uuid()}),z.object({action:z.literal('revoke'),id:z.string().uuid()})]);
export async function GET(request:Request){const id=getCorrelationId(request);try{
 const db=getDb(),code=new URL(request.url).searchParams.get('verify');
 if(code!==null){enforceRateLimit(request);if(!/^[a-f0-9]{64}$/.test(code))throw new DomainValidationError('Invalid verification code.','INVALID_CODE');const response=apiSuccess({valid:await verifyPublicTranscript(db,code)},200,id);response.headers.set('Cache-Control','private, no-store');return response;}
 const s=await learningSession(request);
 return await withTenantTransaction(db,s.tenantId,async tx=>{
 const scope=await transcriptScope(tx,s),ids=scope.classes.map(c=>c.id);
 const rows=ids.length?await tx.select().from(lmsTranscripts).where(and(eq(lmsTranscripts.tenantId,s.tenantId),inArray(lmsTranscripts.cohortId,ids),scope.manager?undefined:scope.studentId?eq(lmsTranscripts.studentId,scope.studentId):eq(lmsTranscripts.id,'00000000-0000-0000-0000-000000000000'),scope.manager?undefined:isNotNull(lmsTranscripts.issuedAt))):[];
 return apiSuccess({manager:scope.manager,rows:rows.filter(t=>transcriptDigest(t.snapshot)===t.digest)},200,id);
 });
 }catch(e){return apiError(e,id);}}
export async function POST(request:Request){const id=getCorrelationId(request);try{
 const s=await learningSession(request);if(!isManager(s))throw new DomainValidationError('Academic manager required.','DENIED',403);
 const p=action.safeParse(await request.json());if(!p.success)throw new DomainValidationError('Invalid request.','INVALID_ACTION');const d=p.data;
 return await withAtomicDatabaseMutation(getDb(),async db=>{
 await setTenantContext(db,s.tenantId);const scope=await transcriptScope(db,s);
 if(d.action==='draft'){
 const [e]=await db.select().from(enrollments).where(and(eq(enrollments.id,d.enrollmentId),eq(enrollments.tenantId,s.tenantId),eq(enrollments.status,'completed'),eq(enrollments.paymentStatus,'paid')));
 if(!e)throw new DomainValidationError('Completed enrollment required.','NOT_FOUND',404);requireCohort(scope,e.cohortId);
 const g=await assertGraduationEvidence(db,e);
 const [student]=await db.select().from(students).where(and(eq(students.id,e.studentId),eq(students.tenantId,s.tenantId)));
 const [cohort]=await db.select().from(cohorts).where(and(eq(cohorts.id,e.cohortId),eq(cohorts.tenantId,s.tenantId),eq(cohorts.programId,e.programId)));
 const [program]=await db.select().from(programs).where(eq(programs.id,e.programId));
 if(!student||!cohort||!program)throw new DomainValidationError('Academic data incomplete.','INCOMPLETE',409);
 const grades=await db.select({title:assessments.title,score:assessmentResults.score,passed:assessmentResults.passed}).from(assessmentResults).innerJoin(assessments,eq(assessments.id,assessmentResults.assessmentId)).where(and(eq(assessmentResults.tenantId,s.tenantId),eq(assessmentResults.studentId,e.studentId),eq(assessments.tenantId,s.tenantId),eq(assessments.cohortId,e.cohortId)));
 const lmsGrades=await db.select({title:lmsActivities.title,score:lmsSubmissions.score}).from(lmsSubmissions).innerJoin(lmsActivities,eq(lmsActivities.id,lmsSubmissions.activityId)).where(and(eq(lmsSubmissions.tenantId,s.tenantId),eq(lmsSubmissions.studentId,e.studentId),eq(lmsActivities.tenantId,s.tenantId),eq(lmsActivities.cohortId,e.cohortId),isNotNull(lmsActivities.publishedBy)));
 const competencies=await db.select({code:competencyPassports.competencyCode,name:competencyPassports.competencyName}).from(competencyPassports).innerJoin(assessments,eq(assessments.id,competencyPassports.verifiedByAssessmentId)).where(and(eq(competencyPassports.tenantId,s.tenantId),eq(competencyPassports.studentId,e.studentId),eq(assessments.tenantId,s.tenantId),eq(assessments.cohortId,e.cohortId)));
 const snapshot={studentNumber:student.studentNumber,name:student.fullName,program:program.name,cohort:cohort.name,curriculumVersion:cohort.curriculumVersion,finalScore:g.finalScore,attendance:g.attendancePct,grades,lmsGrades,competencies};
 const rows=await db.insert(lmsTranscripts).values({tenantId:s.tenantId,enrollmentId:e.id,studentId:e.studentId,cohortId:e.cohortId,snapshot,digest:transcriptDigest(snapshot),verificationCode:randomBytes(32).toString('hex'),createdBy:s.sub}).onConflictDoNothing().returning();
 if(!rows.length)throw new DomainValidationError('Transcript exists.','CONFLICT',409);
 await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'learning.transcript.drafted',entityType:'lms_transcript',entityId:rows[0]!.id,payload:{enrollmentId:e.id,digest:rows[0]!.digest}});return apiSuccess({id:rows[0]!.id},201,id);
 }
 const [t]=await db.select().from(lmsTranscripts).where(and(eq(lmsTranscripts.id,d.id),eq(lmsTranscripts.tenantId,s.tenantId)));
 if(!t)throw new DomainValidationError('Not found.','NOT_FOUND',404);requireCohort(scope,t.cohortId);
 if(d.action==='issue'){
 if(t.createdBy===s.sub||transcriptDigest(t.snapshot)!==t.digest)throw new DomainValidationError('Independent approval and intact snapshot required.','DENIED',403);
 const [e]=await db.select().from(enrollments).where(and(eq(enrollments.id,t.enrollmentId),eq(enrollments.tenantId,s.tenantId),eq(enrollments.studentId,t.studentId),eq(enrollments.cohortId,t.cohortId),eq(enrollments.status,'completed'),eq(enrollments.paymentStatus,'paid')));
 if(!e)throw new DomainValidationError('Completed paid enrollment required.','GRADUATION_REQUIRED',409);await assertGraduationEvidence(db,e);
 const rows=await db.update(lmsTranscripts).set({approvedBy:s.sub,issuedAt:new Date()}).where(and(eq(lmsTranscripts.id,t.id),eq(lmsTranscripts.tenantId,s.tenantId),isNull(lmsTranscripts.issuedAt),isNull(lmsTranscripts.revokedAt))).returning();
 if(!rows.length)throw new DomainValidationError('Already issued or revoked.','CONFLICT',409);
 }else{
 const rows=await db.update(lmsTranscripts).set({revokedAt:new Date(),revokedBy:s.sub}).where(and(eq(lmsTranscripts.id,t.id),eq(lmsTranscripts.tenantId,s.tenantId),isNotNull(lmsTranscripts.issuedAt),isNull(lmsTranscripts.revokedAt))).returning();
 if(!rows.length)throw new DomainValidationError('Cannot revoke.','CONFLICT',409);
 }
 await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'learning.transcript.'+d.action,entityType:'lms_transcript',entityId:t.id,payload:{enrollmentId:t.enrollmentId,digest:t.digest}});return apiSuccess({updated:true},200,id);
 });
 }catch(e){return apiError(e,id);}}
