import { z } from 'zod';
import { and,eq,inArray,isNull,isNotNull } from 'drizzle-orm';
import { getDb, type AppDatabase } from '@/db/client';
import { withTenantTransaction,setTenantContext } from '@/db/tenant-context';
import { withAtomicDatabaseMutation } from '@/db/atomic';
import { recordAuditEvent } from '@/lib/security/audit';
import { cohorts,students,enrollments,trainers,trainerAssignments,lmsActivities,lmsSubmissions } from '@/db/schema';
import { apiSuccess,apiError,getRequestSession,getCorrelationId,enforceRateLimit,DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated,assertMfaIfPrivileged,assertPermission } from '@/lib/security/rbac';
import type { SessionPayload } from '@/lib/security/auth';
import { questionsSchema,publicQuestions,scoreExam,isOpen } from '@/lib/learning/activity';

async function authenticate(request:Request){enforceRateLimit(request);const s=await getRequestSession(request);assertAuthenticated(s);assertMfaIfPrivileged(s);return s;}
function manager(s:SessionPayload){return s.isHeadquarters && s.mfaVerified && ['super_admin','academy_director','national_academic_manager'].includes(s.roleCode) && (s.roleCode==='super_admin'||s.permissions.includes('academic:configure'));}
function grading(s:SessionPayload){return s.permissions.includes('assessment:grade');}
async function scopedCohorts(db:AppDatabase,s:SessionPayload){
 if(manager(s))return await db.select({id:cohorts.id,name:cohorts.name}).from(cohorts).where(eq(cohorts.tenantId,s.tenantId));
 if(!grading(s))return [];
 const [trainer]=await db.select().from(trainers).where(and(eq(trainers.tenantId,s.tenantId),eq(trainers.userId,s.sub)));
 if(!trainer)return [];
 const assignments=await db.select({cohortId:trainerAssignments.cohortId}).from(trainerAssignments).where(and(eq(trainerAssignments.tenantId,s.tenantId),eq(trainerAssignments.trainerId,trainer.id),inArray(trainerAssignments.status,['approved','confirmed','in_progress','completed'])));
 const ids=[...new Set(assignments.map(a=>a.cohortId))];
 return ids.length?await db.select({id:cohorts.id,name:cohorts.name}).from(cohorts).where(and(eq(cohorts.tenantId,s.tenantId),inArray(cohorts.id,ids))):[];
}
async function studentScope(db:AppDatabase,s:SessionPayload){
 assertPermission(s,'learning:view');const [student]=await db.select().from(students).where(and(eq(students.tenantId,s.tenantId),eq(students.userId,s.sub)));
 if(!student)throw new DomainValidationError('Student required.','STUDENT_REQUIRED',403);
 const active=await db.select({cohortId:enrollments.cohortId}).from(enrollments).where(and(eq(enrollments.studentId,student.id),eq(enrollments.tenantId,s.tenantId),eq(enrollments.status,'active'),eq(enrollments.paymentStatus,'paid')));
 return {student,ids:active.map(e=>e.cohortId)};
}
export async function GET(request:Request){
 const id=getCorrelationId(request);
 try{
  const s=await authenticate(request);
  return await withTenantTransaction(getDb(),s.tenantId,async db=>{
  if(manager(s)||grading(s)){
   const classes=await scopedCohorts(db,s);const ids=classes.map(c=>c.id);
   const activities=ids.length?await db.select().from(lmsActivities).where(and(eq(lmsActivities.tenantId,s.tenantId),inArray(lmsActivities.cohortId,ids))):[];
   const keys=activities.map(a=>a.id);
   const submissions=keys.length?await db.select().from(lmsSubmissions).where(and(eq(lmsSubmissions.tenantId,s.tenantId),inArray(lmsSubmissions.activityId,keys))):[];
   return apiSuccess({mode:'staff',canCreate:manager(s),canGrade:grading(s),classes,activities,submissions},200,id);
  }
  const {student,ids}=await studentScope(db,s);
  const activities=ids.length?await db.select().from(lmsActivities).where(and(eq(lmsActivities.tenantId,s.tenantId),inArray(lmsActivities.cohortId,ids),isNotNull(lmsActivities.publishedBy))):[];
  const keys=activities.map(a=>a.id);
  const submissions=keys.length?await db.select({id:lmsSubmissions.id,activityId:lmsSubmissions.activityId,score:lmsSubmissions.score,feedback:lmsSubmissions.feedback}).from(lmsSubmissions).where(and(eq(lmsSubmissions.tenantId,s.tenantId),eq(lmsSubmissions.studentId,student.id),inArray(lmsSubmissions.activityId,keys))):[];
  return apiSuccess({mode:'student',activities:activities.map(a=>({id:a.id,title:a.title,kind:a.kind,opensAt:a.opensAt,closesAt:a.closesAt,instructions:a.instructions,questions:isOpen(a.opensAt,a.closesAt,new Date())?publicQuestions(a.questions):[],open:isOpen(a.opensAt,a.closesAt,new Date())})),submissions},200,id);
  });
 }catch(e){return apiError(e,id);}
}
const action=z.discriminatedUnion('action',[
 z.object({action:z.literal('create'),cohortId:z.string().uuid(),title:z.string().trim().min(3).max(220),kind:z.enum(['exam','assignment']),instructions:z.string().trim().min(1).max(10000),questions:z.array(z.unknown()).max(100),opensAt:z.string().datetime(),closesAt:z.string().datetime()}),
 z.object({action:z.literal('publish'),activityId:z.string().uuid()}),
 z.object({action:z.literal('submit'),activityId:z.string().uuid(),answers:z.record(z.string(),z.number().int()).default({}),response:z.string().max(50000).default('')}),
 z.object({action:z.literal('grade'),submissionId:z.string().uuid(),score:z.number().int().min(0).max(100),feedback:z.string().trim().min(1).max(5000)})
]);
export async function POST(request:Request){
 const id=getCorrelationId(request);
 try{
  const s=await authenticate(request);const parsed=action.safeParse(await request.json());
  if(!parsed.success)throw new DomainValidationError('Invalid activity request.','INVALID_ACTIVITY');
  const d=parsed.data;
  return await withAtomicDatabaseMutation(getDb(),async db=>{
  await setTenantContext(db,s.tenantId);
  if(d.action==='create'){
   if(!manager(s))throw new DomainValidationError('Academic manager required.','ACCESS_DENIED',403);
   if(!(await scopedCohorts(db,s)).some(c=>c.id===d.cohortId))throw new DomainValidationError('Cohort not found.','COHORT_NOT_FOUND',404);
   const q=d.kind==='exam'?questionsSchema.safeParse(d.questions):null;
   if((q&&!q.success)||Date.parse(d.opensAt)>=Date.parse(d.closesAt))throw new DomainValidationError('Invalid questions or schedule.','INVALID_ACTIVITY');
   const [created]=await db.insert(lmsActivities).values({tenantId:s.tenantId,cohortId:d.cohortId,title:d.title,kind:d.kind,instructions:d.instructions,questions:q?.success?q.data:[],opensAt:new Date(d.opensAt),closesAt:new Date(d.closesAt),createdBy:s.sub}).returning();
   if(!created)throw new Error('Activity insert failed');
   await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'learning.activity.created',entityType:'lms_activity',entityId:created.id,payload:{cohortId:d.cohortId,kind:d.kind}});
   return apiSuccess({id:created.id},201,id);
  }
  if(d.action==='publish'){
   if(!manager(s))throw new DomainValidationError('Academic manager required.','ACCESS_DENIED',403);
   const [a]=await db.select().from(lmsActivities).where(and(eq(lmsActivities.id,d.activityId),eq(lmsActivities.tenantId,s.tenantId)));
   if(!a||a.createdBy===s.sub||a.publishedBy)throw new DomainValidationError('Independent publisher and draft required.','PUBLISH_DENIED',403);
   const changed=await db.update(lmsActivities).set({publishedBy:s.sub}).where(and(eq(lmsActivities.id,a.id),eq(lmsActivities.tenantId,s.tenantId),isNull(lmsActivities.publishedBy))).returning();
   if(!changed.length)throw new DomainValidationError('Already published.','CONFLICT',409);
   await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'learning.activity.published',entityType:'lms_activity',entityId:a.id,payload:{cohortId:a.cohortId}});
   return apiSuccess({published:true},200,id);
  }
  if(d.action==='submit'){
   const {student,ids}=await studentScope(db,s);
   const [a]=await db.select().from(lmsActivities).where(and(eq(lmsActivities.id,d.activityId),eq(lmsActivities.tenantId,s.tenantId),isNotNull(lmsActivities.publishedBy)));
   if(!a||!ids.includes(a.cohortId)||!isOpen(a.opensAt,a.closesAt,new Date()))throw new DomainValidationError('Activity unavailable.','ACTIVITY_DENIED',403);
   let score:number|null=null;
   if(a.kind==='exam'){try{score=scoreExam(a.questions,d.answers);}catch{throw new DomainValidationError('All valid answers required.','INVALID_ANSWERS');}}
   else if(!d.response.trim())throw new DomainValidationError('Assignment response required.','RESPONSE_REQUIRED');
   const inserted=await db.insert(lmsSubmissions).values({tenantId:s.tenantId,studentId:student.id,activityId:a.id,answers:a.kind==='exam'?d.answers:{},response:a.kind==='assignment'?d.response:'',score,gradedAt:score===null?null:new Date()}).onConflictDoNothing().returning();
   if(!inserted.length)throw new DomainValidationError('Already submitted.','DUPLICATE_SUBMISSION',409);
   await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'learning.activity.submitted',entityType:'lms_submission',entityId:inserted[0]!.id,payload:{activityId:a.id,kind:a.kind}});
   return apiSuccess({submitted:true},201,id);
  }
  if(!grading(s))throw new DomainValidationError('Grading permission required.','GRADE_DENIED',403);
  const [submission]=await db.select().from(lmsSubmissions).where(and(eq(lmsSubmissions.id,d.submissionId),eq(lmsSubmissions.tenantId,s.tenantId)));
  if(!submission)throw new DomainValidationError('Submission not found.','NOT_FOUND',404);
  const [a]=await db.select().from(lmsActivities).where(and(eq(lmsActivities.id,submission.activityId),eq(lmsActivities.tenantId,s.tenantId)));
  if(!a||a.kind!=='assignment'||!(await scopedCohorts(db,s)).some(c=>c.id===a.cohortId))throw new DomainValidationError('Assigned cohort required.','GRADE_DENIED',403);
  const changed=await db.update(lmsSubmissions).set({score:d.score,feedback:d.feedback,gradedBy:s.sub,gradedAt:new Date()}).where(and(eq(lmsSubmissions.id,submission.id),eq(lmsSubmissions.tenantId,s.tenantId),isNull(lmsSubmissions.gradedAt))).returning();
  if(!changed.length)throw new DomainValidationError('Already graded.','CONFLICT',409);
  await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'learning.activity.graded',entityType:'lms_submission',entityId:submission.id,payload:{activityId:a.id,score:d.score}});
  return apiSuccess({graded:true},200,id);
  });
 }catch(e){return apiError(e,id);}
}
