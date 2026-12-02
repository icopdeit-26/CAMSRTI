import {and,eq,inArray,isNotNull,isNull} from 'drizzle-orm';
import {getDb,type AppDatabase} from '@/db/client';
import {withTenantTransaction} from '@/db/tenant-context';
import {cohorts,enrollments,students,graduationRecords,lmsTranscripts} from '@/db/schema';
import {isManager,requireCohort} from './scope';
import {assertPermission} from '@/lib/security/rbac';
import {DomainValidationError} from '@/lib/http/api';
import type {SessionPayload} from '@/lib/security/auth';
import {transcriptDigest} from './transcript';
export async function transcriptScope(db:AppDatabase,s:SessionPayload){
 if(isManager(s)){const classes=await db.select({id:cohorts.id}).from(cohorts).where(eq(cohorts.tenantId,s.tenantId));return {manager:true,classes,studentId:null};}
 if(s.permissions.includes('assessment:grade'))return {manager:false,classes:[],studentId:null};
 assertPermission(s,'learning:view');
 const [student]=await db.select({id:students.id}).from(students).where(and(eq(students.tenantId,s.tenantId),eq(students.userId,s.sub)));
 if(!student)throw new DomainValidationError('Student required.','STUDENT_REQUIRED',403);
 const classes=await db.selectDistinct({id:cohorts.id}).from(enrollments).innerJoin(cohorts,and(eq(cohorts.id,enrollments.cohortId),eq(cohorts.tenantId,enrollments.tenantId),eq(cohorts.programId,enrollments.programId))).where(and(eq(enrollments.tenantId,s.tenantId),eq(enrollments.studentId,student.id),eq(enrollments.paymentStatus,'paid'),inArray(enrollments.status,['active','completed'])));
 return {manager:false,classes,studentId:student.id};
}
export function validGraduationEvidence(rows:ReadonlyArray<{eligibilityStatus:string;tuitionCleared:boolean;approvedBy:string|null;graduatedAt:Date|null}>,now=new Date()){
 return rows.length===1&&rows[0]?.eligibilityStatus==='graduated'&&rows[0].tuitionCleared===true&&!!rows[0].approvedBy&&!!rows[0].graduatedAt&&rows[0].graduatedAt<=now;
}
export async function assertGraduationEvidence(db:AppDatabase,e:{id:string;tenantId:string;studentId:string;cohortId:string;programId:string}){
 const rows=await db.select().from(graduationRecords).where(and(eq(graduationRecords.enrollmentId,e.id),eq(graduationRecords.tenantId,e.tenantId),eq(graduationRecords.studentId,e.studentId),eq(graduationRecords.cohortId,e.cohortId),eq(graduationRecords.programId,e.programId)));
 if(!validGraduationEvidence(rows))throw new DomainValidationError('Unique approved tuition-cleared graduation required.','GRADUATION_REQUIRED',409);return rows[0]!;
}
export async function readIssuedTranscript(s:SessionPayload,id:string){
 return withTenantTransaction(getDb(),s.tenantId,async db=>{
 const scope=await transcriptScope(db,s);
 const [t]=await db.select().from(lmsTranscripts).where(and(eq(lmsTranscripts.id,id),eq(lmsTranscripts.tenantId,s.tenantId),isNotNull(lmsTranscripts.issuedAt),isNull(lmsTranscripts.revokedAt)));
 if(!t||(!scope.manager&&scope.studentId!==t.studentId)||transcriptDigest(t.snapshot)!==t.digest)throw new DomainValidationError('Transcript unavailable.','NOT_FOUND',404);
 requireCohort(scope,t.cohortId);return t;
 });
}
