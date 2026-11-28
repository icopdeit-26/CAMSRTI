import { and,eq,inArray } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { enrollments,learningProgress,learningModules,learningReleases,lmsActivities,lmsSubmissions,students,competencyPassports,programs } from '@/db/schema';
import { apiError,apiSuccess,getCorrelationId,DomainValidationError } from '@/lib/http/api';
import { learningSession,learningScope } from '@/lib/learning/scope';
import { summarizeLearning } from '@/lib/learning/analytics';
export async function GET(request:Request){
 const id=getCorrelationId(request);
 try{
  const s=await learningSession(request),scope=await learningScope(s,true),db=getDb();const ids=scope.classes.map(c=>c.id);
  const enrollment=ids.length?await db.select().from(enrollments).where(and(eq(enrollments.tenantId,s.tenantId),inArray(enrollments.cohortId,ids),scope.studentId?eq(enrollments.studentId,scope.studentId):undefined,inArray(enrollments.status,['active','completed']))):[];
  const studentIds=[...new Set(enrollment.map(e=>e.studentId))],programIds=[...new Set(enrollment.map(e=>e.programId))];
  const [modules,releases,progress,activities,studentRows,programRows,competencies]=await Promise.all([
   programIds.length?db.select().from(learningModules).where(inArray(learningModules.programId,programIds)):[],
   db.select().from(learningReleases),
   studentIds.length?db.select().from(learningProgress).where(and(eq(learningProgress.tenantId,s.tenantId),inArray(learningProgress.studentId,studentIds))):[],
   ids.length?db.select().from(lmsActivities).where(and(eq(lmsActivities.tenantId,s.tenantId),inArray(lmsActivities.cohortId,ids))):[],
   studentIds.length?db.select({id:students.id,fullName:students.fullName,studentNumber:students.studentNumber}).from(students).where(and(eq(students.tenantId,s.tenantId),inArray(students.id,studentIds))):[],
   programIds.length?db.select({id:programs.id,name:programs.name}).from(programs).where(inArray(programs.id,programIds)):[],
   scope.studentId?db.select({competencyCode:competencyPassports.competencyCode,competencyName:competencyPassports.competencyName,verifiedAt:competencyPassports.verifiedAt}).from(competencyPassports).where(and(eq(competencyPassports.tenantId,s.tenantId),eq(competencyPassports.studentId,scope.studentId))):[]
  ]);
  const published=activities.filter(a=>a.publishedBy),activityIds=published.map(a=>a.id);
  const results=activityIds.length&&studentIds.length?await db.select().from(lmsSubmissions).where(and(eq(lmsSubmissions.tenantId,s.tenantId),inArray(lmsSubmissions.activityId,activityIds),inArray(lmsSubmissions.studentId,studentIds))):[];
  const rows=enrollment.map(e=>{
   const eligible=modules.filter(m=>m.programId===e.programId&&(!releases.some(r=>r.moduleId===m.id)||releases.some(r=>r.moduleId===m.id&&r.cohortId===e.cohortId)));
   const completed=eligible.filter(m=>progress.some(p=>p.studentId===e.studentId&&p.moduleId===m.id&&p.status==='completed'));
   const exams=published.filter(a=>a.cohortId===e.cohortId);
   const grades=exams.map(a=>({title:a.title,kind:a.kind,score:results.find(r=>r.activityId===a.id&&r.studentId===e.studentId)?.score??null}));
   return {enrollmentId:e.id,status:e.status,studentNumber:studentRows.find(x=>x.id===e.studentId)?.studentNumber??'',name:studentRows.find(x=>x.id===e.studentId)?.fullName??'',program:programRows.find(x=>x.id===e.programId)?.name??'',cohort:scope.classes.find(c=>c.id===e.cohortId)?.name??'',modules:eligible.map(m=>({title:m.title,completed:completed.some(c=>c.id===m.id)})),grades,...summarizeLearning(eligible.length,completed.length,grades.map(g=>g.score))};
  });
  if(new URL(request.url).searchParams.get('format')==='csv'){
   if(scope.staff)throw new DomainValidationError('Personal transcript export only.','EXPORT_DENIED',403);
   const csvCell=(x:unknown)=>'"'+String(x??'').replace(/^[\s]*[=+\-@]/,"'$&").replaceAll('"','""')+'"';
   const csv=[['Student number','Name','Program','Cohort','Module completion','Activity','Score'],...rows.flatMap(r=>r.grades.length?r.grades.map(g=>[r.studentNumber,r.name,r.program,r.cohort,r.completionPct,g.title,g.score]):[[r.studentNumber,r.name,r.program,r.cohort,r.completionPct,'','']])].map(r=>r.map(csvCell).join(',')).join('\r\n');
   return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="academic-record.csv"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  return apiSuccess({staff:scope.staff,rows,competencies,official:false},200,id);
 }catch(e){return apiError(e,id);}
}
