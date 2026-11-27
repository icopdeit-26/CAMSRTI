import { z } from 'zod';
import { and, eq, asc, or, isNull } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { withAtomicMutation } from '@/db/atomic';
import { learningModules, curriculumVersions, programs } from '@/db/schema';
import { apiError, apiSuccess, enforceRateLimit, getCorrelationId, getRequestSession, DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated, assertMfaIfPrivileged, assertPermission } from '@/lib/security/rbac';
import { recordAuditEvent } from '@/lib/security/audit';
import { assertIndependentPublication } from '@/engines/learning-publication-policy';

async function authorize(request:Request){
  enforceRateLimit(request);const session=await getRequestSession(request);
  assertAuthenticated(session);assertMfaIfPrivileged(session);assertPermission(session,'academic:configure');
  if(!session.isHeadquarters||!['academy_director','national_academic_manager'].includes(session.roleCode))throw new DomainValidationError('National academic authority required for shared curriculum.','CATALOG_AUTHORITY_REQUIRED',403);
  return session;
}
const input=z.discriminatedUnion('action',[
  z.object({action:z.literal('create_draft'),programId:z.string().uuid(),curriculumVersion:z.string().trim().min(1).max(32),moduleCode:z.string().trim().min(2).max(50),title:z.string().trim().min(2).max(220),sequenceOrder:z.number().int().min(1).max(1000),estimatedMinutes:z.number().int().min(1).max(1440),contentType:z.enum(['lesson','reading','video']),contentBody:z.string().trim().min(5).max(30000),prerequisiteModuleId:z.string().uuid().optional()}),
  z.object({action:z.literal('publish'),moduleId:z.string().uuid()}),
]);
export async function GET(request:Request){
 const corr=getCorrelationId(request);
 try{await authorize(request);const db=getDb();const [modules,versions,programList]=await Promise.all([db.select().from(learningModules).orderBy(asc(learningModules.sequenceOrder)),db.select().from(curriculumVersions),db.select({id:programs.id,code:programs.code,name:programs.name}).from(programs)]);return apiSuccess({modules,versions,programs:programList},200,corr);}catch(e){return apiError(e,corr);}
}
export async function POST(request:Request){
 const corr=getCorrelationId(request);
 try{const session=await authorize(request);const parsed=input.safeParse(await request.json());if(!parsed.success)throw new DomainValidationError('Invalid content action.','INVALID_CONTENT_ACTION');
 return await withAtomicMutation(async db=>{
  const data=parsed.data;
  if(data.action==='create_draft'){
   const [version]=await db.select().from(curriculumVersions).where(and(eq(curriculumVersions.programId,data.programId),eq(curriculumVersions.version,data.curriculumVersion),eq(curriculumVersions.status,'approved')));
   if(!version)throw new DomainValidationError('Approved curriculum version required.','CURRICULUM_REQUIRED',409);
   const prior=await db.select().from(learningModules).where(and(eq(learningModules.programId,data.programId),or(isNull(learningModules.curriculumVersion),eq(learningModules.curriculumVersion,data.curriculumVersion))));
   if(prior.some(m=>m.moduleCode===data.moduleCode||m.sequenceOrder===data.sequenceOrder))throw new DomainValidationError('Module code or sequence already occupied.','DUPLICATE_MODULE',409);
   if(data.prerequisiteModuleId&&!prior.some(m=>m.id===data.prerequisiteModuleId&&m.publicationStatus==='published'&&m.sequenceOrder<data.sequenceOrder))throw new DomainValidationError('Prerequisite must be a published earlier module in the same curriculum.','INVALID_PREREQUISITE',409);
   const {action:_action,...payload}=data;
   const [row]=await db.insert(learningModules).values({...payload,publicationStatus:'draft',authoredBy:session.sub}).returning();
   await recordAuditEvent(db,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'learning.content.draft_created',entityType:'learning_module',entityId:row?.id,payload:{programId:data.programId,curriculumVersion:data.curriculumVersion}});
   return apiSuccess(row,201,corr);
  }
  const [draft]=await db.select().from(learningModules).where(eq(learningModules.id,data.moduleId));
  if(!draft)throw new DomainValidationError('Module not found.','MODULE_NOT_FOUND',404);
  assertIndependentPublication(draft.publicationStatus,draft.authoredBy,session.sub);
  if(!draft.curriculumVersion)throw new DomainValidationError('Version required.','CURRICULUM_REQUIRED',409);
  const [version]=await db.select().from(curriculumVersions).where(and(eq(curriculumVersions.programId,draft.programId),eq(curriculumVersions.version,draft.curriculumVersion),eq(curriculumVersions.status,'approved')));
  if(!version)throw new DomainValidationError('Curriculum is no longer approved.','CURRICULUM_REQUIRED',409);
  const [row]=await db.update(learningModules).set({publicationStatus:'published',publishedBy:session.sub,publishedAt:new Date()}).where(and(eq(learningModules.id,draft.id),eq(learningModules.publicationStatus,'draft'))).returning();
  if(!row)throw new DomainValidationError('Draft changed.','PUBLICATION_CONFLICT',409);
  await recordAuditEvent(db,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'learning.content.published',entityType:'learning_module',entityId:row.id,payload:{curriculumVersion:draft.curriculumVersion}});
  return apiSuccess(row,200,corr);
 });}catch(e){return apiError(e,corr);}
}
