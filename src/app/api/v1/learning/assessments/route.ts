import { z } from 'zod';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, type AppDatabase } from '@/db/client';
import { withAtomicMutation } from '@/db/atomic';
import { withTenantTransaction,setTenantContext } from '@/db/tenant-context';
import { assessments, assessmentSubmissions, assessmentResults, cohorts, students, enrollments, trainers, trainerAssignments, competencyPassports } from '@/db/schema';
import { apiError, apiSuccess, enforceRateLimit, getCorrelationId, getRequestSession, DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated, assertMfaIfPrivileged, assertPermission, assertNoSelfApproval } from '@/lib/security/rbac';
import type { SessionPayload } from '@/lib/security/auth';
import { recordAuditEvent } from '@/lib/security/audit';
import { assertIndependentPublication, assertAssessmentWindow, gradeAssessmentScore } from '@/engines/learning-publication-policy';

const admin=(s:SessionPayload)=>['academy_director','national_academic_manager'].includes(s.roleCode)&&s.permissions.includes('academic:configure');
async function assignedCohorts(db:AppDatabase,s:SessionPayload){
 const rows=await db.select({id:trainerAssignments.cohortId}).from(trainerAssignments).innerJoin(trainers,eq(trainers.id,trainerAssignments.trainerId)).where(and(eq(trainers.userId,s.sub),eq(trainerAssignments.tenantId,s.tenantId),inArray(trainerAssignments.status,['approved','confirmed','in_progress','completed'])));
 return [...new Set(rows.map(r=>r.id))];
}
async function ownStudent(db:AppDatabase,s:SessionPayload){
 const [student]=await db.select().from(students).where(and(eq(students.userId,s.sub),eq(students.tenantId,s.tenantId)));
 if(!student)throw new DomainValidationError('Student profile required.','STUDENT_NOT_FOUND',404);return student;
}
async function eligible(db:AppDatabase,tenantId:string,studentId:string,cohortId:string){
 const [e]=await db.select({id:enrollments.id}).from(enrollments).where(and(eq(enrollments.tenantId,tenantId),eq(enrollments.studentId,studentId),eq(enrollments.cohortId,cohortId),eq(enrollments.paymentStatus,'paid'),eq(enrollments.status,'active')));
 if(!e)throw new DomainValidationError('Active paid enrollment required.','ENROLLMENT_REQUIRED',403);
}
const input=z.discriminatedUnion('action',[
 z.object({action:z.literal('create_draft'),cohortId:z.string().uuid(),title:z.string().trim().min(3).max(220),assessmentType:z.enum(['formative','summative','practical_exam','capstone']),prompt:z.string().trim().min(5).max(30000),maxScore:z.number().int().min(1).max(100),passingScore:z.number().int().min(0).max(100),opensAt:z.string().datetime({offset:true}),closesAt:z.string().datetime({offset:true})}),
 z.object({action:z.literal('publish'),assessmentId:z.string().uuid()}),
 z.object({action:z.literal('submit'),assessmentId:z.string().uuid(),responseText:z.string().trim().min(1).max(30000)}),
 z.object({action:z.literal('grade'),assessmentId:z.string().uuid(),submissionId:z.string().uuid(),score:z.number().min(0).max(100),feedback:z.string().trim().min(3).max(5000)}),
]);
export async function GET(request:Request){
 const corr=getCorrelationId(request);
 try{enforceRateLimit(request);const s=await getRequestSession(request);assertAuthenticated(s);assertMfaIfPrivileged(s);return await withTenantTransaction(getDb(),s.tenantId,async db=>{
 if(s.roleCode==='student'){
  assertPermission(s,'learning:view');const student=await ownStudent(db,s);
  const enrolled=await db.select({id:enrollments.cohortId}).from(enrollments).where(and(eq(enrollments.tenantId,s.tenantId),eq(enrollments.studentId,student.id),eq(enrollments.paymentStatus,'paid'),eq(enrollments.status,'active')));
  const ids=[...new Set(enrolled.map(r=>r.id))];if(!ids.length)return apiSuccess({assessments:[],submissions:[]},200,corr);
  const rows=await db.select().from(assessments).where(and(eq(assessments.tenantId,s.tenantId),eq(assessments.publicationStatus,'published'),inArray(assessments.cohortId,ids)));
  const sub=await db.select({id:assessmentSubmissions.id,assessmentId:assessmentSubmissions.assessmentId,status:assessmentSubmissions.status}).from(assessmentSubmissions).where(and(eq(assessmentSubmissions.tenantId,s.tenantId),eq(assessmentSubmissions.studentId,student.id)));
  const now=Date.now();return apiSuccess({assessments:rows.map(r=>({id:r.id,title:r.title,assessmentType:r.assessmentType,maxScore:r.maxScore,scheduledAt:r.scheduledAt,closesAt:r.closesAt,prompt:r.scheduledAt&&r.closesAt&&now>=r.scheduledAt.getTime()&&now<r.closesAt.getTime()?r.rubric.prompt:null})),submissions:sub},200,corr);
 }
 if(!admin(s))assertPermission(s,'assessment:grade');
 const scope=admin(s)?undefined:await assignedCohorts(db,s);
 if(scope&&!scope.length)return apiSuccess({assessments:[],submissions:[],cohorts:[]},200,corr);
 const rows=await db.select().from(assessments).where(and(eq(assessments.tenantId,s.tenantId),scope?inArray(assessments.cohortId,scope):undefined));
 const ids=rows.map(r=>r.id);const submissions=ids.length?await db.select().from(assessmentSubmissions).where(and(eq(assessmentSubmissions.tenantId,s.tenantId),inArray(assessmentSubmissions.assessmentId,ids))):[];
 const classes=await db.select({id:cohorts.id,name:cohorts.name}).from(cohorts).where(and(eq(cohorts.tenantId,s.tenantId),scope?inArray(cohorts.id,scope):undefined));
 return apiSuccess({assessments:rows,submissions,cohorts:classes},200,corr);
 });}catch(e){return apiError(e,corr);}
}
export async function POST(request:Request){
 const corr=getCorrelationId(request);
 try{enforceRateLimit(request);const s=await getRequestSession(request);assertAuthenticated(s);assertMfaIfPrivileged(s);
 const parsed=input.safeParse(await request.json());if(!parsed.success)throw new DomainValidationError('Invalid assessment action.','INVALID_ASSESSMENT_ACTION');
 return await withAtomicMutation(async db=>{
  await setTenantContext(db,s.tenantId);
  const d=parsed.data;
  if(d.action==='create_draft'){
   if(!admin(s))throw new DomainValidationError('Academic authority required.','ACADEMIC_AUTHORITY_REQUIRED',403);
   const [cohort]=await db.select().from(cohorts).where(and(eq(cohorts.id,d.cohortId),eq(cohorts.tenantId,s.tenantId)));
   if(!cohort||!['open','in_progress'].includes(cohort.status))throw new DomainValidationError('Open or active cohort required.','COHORT_NOT_OPEN',409);
   const opens=new Date(d.opensAt),closes=new Date(d.closesAt);if(closes<=opens||opens.getTime()<Date.now()||d.passingScore>d.maxScore)throw new DomainValidationError('Invalid assessment window or score scale.','ASSESSMENT_CONFIG_INVALID');
   const [row]=await db.insert(assessments).values({tenantId:s.tenantId,cohortId:cohort.id,title:d.title,assessmentType:d.assessmentType,maxScore:String(d.maxScore),passingScore:String(d.passingScore),rubric:{prompt:d.prompt},scheduledAt:opens,closesAt:closes,publicationStatus:'draft',authoredBy:s.sub}).returning();
   await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'assessment.draft_created',entityType:'assessment',entityId:row?.id,payload:{cohortId:cohort.id}});
   return apiSuccess(row,201,corr);
  }
  const [a]=await db.select().from(assessments).where(and(eq(assessments.id,d.assessmentId),eq(assessments.tenantId,s.tenantId)));if(!a)throw new DomainValidationError('Assessment not found.','ASSESSMENT_NOT_FOUND',404);
  if(d.action==='publish'){
   if(!admin(s))throw new DomainValidationError('Academic authority required.','ACADEMIC_AUTHORITY_REQUIRED',403);
   assertIndependentPublication(a.publicationStatus,a.authoredBy,s.sub);
   if(!a.scheduledAt||!a.closesAt||a.scheduledAt.getTime()<=Date.now())throw new DomainValidationError('Future assessment window required.','ASSESSMENT_CONFIG_INVALID',409);
   const [row]=await db.update(assessments).set({publicationStatus:'published',publishedBy:s.sub}).where(eq(assessments.id,a.id)).returning();
   await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'assessment.published',entityType:'assessment',entityId:a.id});return apiSuccess(row,200,corr);
  }
  if(d.action==='submit'){
   if(s.roleCode!=='student')throw new DomainValidationError('Student role required.','STUDENT_REQUIRED',403);
   assertPermission(s,'learning:view');const student=await ownStudent(db,s);await eligible(db,s.tenantId,student.id,a.cohortId);assertAssessmentWindow(a.publicationStatus,a.scheduledAt,a.closesAt);
   const [row]=await db.insert(assessmentSubmissions).values({tenantId:s.tenantId,assessmentId:a.id,studentId:student.id,responseText:d.responseText}).onConflictDoNothing().returning();
   if(!row)throw new DomainValidationError('Submission already exists.','SUBMISSION_EXISTS',409);
   await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'assessment.submitted',entityType:'assessment_submission',entityId:row.id,payload:{assessmentId:a.id}});return apiSuccess({id:row.id,status:row.status},201,corr);
  }
  if(!admin(s)){assertPermission(s,'assessment:grade');if(!(await assignedCohorts(db,s)).includes(a.cohortId))throw new DomainValidationError('Assigned cohort required.','COHORT_SCOPE_REQUIRED',403);}
  if(a.publicationStatus!=='published'||!a.closesAt||a.closesAt.getTime()>Date.now())throw new DomainValidationError('Assessment must be closed before grading.','ASSESSMENT_NOT_CLOSED',409);
  const [sub]=await db.select().from(assessmentSubmissions).where(and(eq(assessmentSubmissions.id,d.submissionId),eq(assessmentSubmissions.assessmentId,a.id),eq(assessmentSubmissions.tenantId,s.tenantId)));
  if(!sub||sub.status!=='submitted')throw new DomainValidationError('Ungraded submission required.','SUBMISSION_NOT_GRADEABLE',409);
  await eligible(db,s.tenantId,sub.studentId,a.cohortId);
  const [student]=await db.select().from(students).where(eq(students.id,sub.studentId));assertNoSelfApproval(s.sub,student?.userId,'assessment result');
  const [prior]=await db.select().from(assessmentResults).where(and(eq(assessmentResults.assessmentId,a.id),eq(assessmentResults.studentId,sub.studentId),eq(assessmentResults.tenantId,s.tenantId)));if(prior)throw new DomainValidationError('Result already exists.','RESULT_EXISTS',409);
  const result=gradeAssessmentScore(d.score,Number(a.maxScore),Number(a.passingScore));
  const [row]=await db.insert(assessmentResults).values({tenantId:s.tenantId,assessmentId:a.id,studentId:sub.studentId,...result,evidenceUri:'cams-submission:'+sub.id,gradedBy:s.sub,feedback:d.feedback}).returning();
  await db.update(assessmentSubmissions).set({status:'graded'}).where(eq(assessmentSubmissions.id,sub.id));
  if(a.assessmentType==='capstone'&&result.passed){
   const code='CAPSTONE-'+a.id;
   const [passport]=await db.select({id:competencyPassports.id}).from(competencyPassports).where(and(eq(competencyPassports.tenantId,s.tenantId),eq(competencyPassports.studentId,sub.studentId),eq(competencyPassports.competencyCode,code)));
   if(!passport){
    const [issued]=await db.insert(competencyPassports).values({tenantId:s.tenantId,studentId:sub.studentId,competencyCode:code,competencyName:('Capstone passed: '+a.title).slice(0,200),verifiedByAssessmentId:a.id,evidenceSummary:'Passed published capstone; assessment result '+row!.id,verifiedBy:s.sub}).returning({id:competencyPassports.id});
    await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'competency.capstone_verified',entityType:'competency_passport',entityId:issued?.id,payload:{assessmentId:a.id,resultId:row!.id}});
   }
  }
  await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'assessment.graded',entityType:'assessment_result',entityId:row?.id,payload:{assessmentId:a.id,submissionId:sub.id,passed:result.passed}});
  return apiSuccess(row,201,corr);
 });}catch(e){return apiError(e,corr);}
}
