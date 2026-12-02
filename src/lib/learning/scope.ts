import { and,eq,inArray } from 'drizzle-orm';
import { getDb,type AppDatabase } from '@/db/client';
import {withTenantTransaction} from '@/db/tenant-context';
import { cohorts,students,enrollments,trainers,trainerAssignments } from '@/db/schema';
import { getRequestSession,enforceRateLimit,DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated,assertMfaIfPrivileged,assertPermission } from '@/lib/security/rbac';
import type { SessionPayload } from '@/lib/security/auth';
export function isManager(s:SessionPayload){return s.isHeadquarters&&s.mfaVerified&&['super_admin','academy_director','national_academic_manager'].includes(s.roleCode)&&(s.roleCode==='super_admin'||s.permissions.includes('academic:configure'));}
export async function learningSession(request:Request){enforceRateLimit(request);const s=await getRequestSession(request);assertAuthenticated(s);assertMfaIfPrivileged(s);return s;}
export async function learningScope(s:SessionPayload,includeCompleted=false){
 return withTenantTransaction(getDb(),s.tenantId,db=>learningScopeInTransaction(db,s,includeCompleted));
}
/** Only call with an authenticated tenant-scoped transaction. */
export async function learningScopeInTransaction(db:AppDatabase,s:SessionPayload,includeCompleted=false){const manager=isManager(s);
 if(manager){const classes=await db.select({id:cohorts.id,name:cohorts.name}).from(cohorts).where(eq(cohorts.tenantId,s.tenantId));return {classes,staff:true,manager,studentId:null};}
 if(s.permissions.includes('assessment:grade')){
 const [trainer]=await db.select().from(trainers).where(and(eq(trainers.tenantId,s.tenantId),eq(trainers.userId,s.sub)));
 const a=trainer?await db.select({cohortId:trainerAssignments.cohortId}).from(trainerAssignments).where(and(eq(trainerAssignments.tenantId,s.tenantId),eq(trainerAssignments.trainerId,trainer.id),inArray(trainerAssignments.status,['approved','confirmed','in_progress','completed']))):[];
 const ids=a.map(x=>x.cohortId);
 const classes=ids.length?await db.select({id:cohorts.id,name:cohorts.name}).from(cohorts).where(and(eq(cohorts.tenantId,s.tenantId),inArray(cohorts.id,ids))):[];
 return {classes,staff:true,manager:false,studentId:null};
 }
 assertPermission(s,'learning:view');
 const [student]=await db.select().from(students).where(and(eq(students.tenantId,s.tenantId),eq(students.userId,s.sub)));
 if(!student)throw new DomainValidationError('Student required.','STUDENT_REQUIRED',403);
 const a=await db.select({cohortId:enrollments.cohortId}).from(enrollments).where(and(eq(enrollments.tenantId,s.tenantId),eq(enrollments.studentId,student.id),eq(enrollments.paymentStatus,'paid'),inArray(enrollments.status,includeCompleted?['active','completed']:['active'])));
 const ids=a.map(x=>x.cohortId);
 const classes=ids.length?await db.select({id:cohorts.id,name:cohorts.name}).from(cohorts).where(and(eq(cohorts.tenantId,s.tenantId),inArray(cohorts.id,ids))):[];
 return {classes,staff:false,manager:false,studentId:student.id};
}
export function requireCohort(scope:{classes:Array<{id:string}>},id:string){if(!scope.classes.some(c=>c.id===id))throw new DomainValidationError('Cohort access denied.','COHORT_DENIED',403);}
