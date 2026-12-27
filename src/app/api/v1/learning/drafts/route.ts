import { z } from 'zod';
import { desc, eq, and, sql } from 'drizzle-orm';
import { withAtomicDatabaseMutation } from '@/db/atomic';
import {withTenantTransaction,setTenantContext} from '@/db/tenant-context';
import {assertApprovedCohortProgram} from '@/engines/cohort-catalog-policy';
import { recordAuditEvent } from '@/lib/security/audit';
import { getDb } from '@/db/client';
import { learningContentDrafts, programs, cohorts } from '@/db/schema';
import { apiError, apiSuccess, enforceRateLimit, getCorrelationId, getRequestSession, DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated, assertPermission, assertMfaIfPrivileged } from '@/lib/security/rbac';

async function author(request: Request) {
  enforceRateLimit(request);
  const session = await getRequestSession(request);
  assertAuthenticated(session);
  assertMfaIfPrivileged(session);
  assertPermission(session, 'academic:configure');
  if (!session.isHeadquarters || !session.mfaVerified || !['national_academic_manager','academy_director','super_admin'].includes(session.roleCode)) throw new DomainValidationError('Verified HQ academic administrator required.', 'AUTHOR_DENIED', 403);
  return session;
}
const input = z.object({ programId: z.string().uuid(), title: z.string().trim().min(3).max(220), contentType: z.enum(['lesson','reading','video']), contentBody: z.string().trim().min(1).max(50000) });
export async function GET(request: Request) {
  const id = getCorrelationId(request);
  try {
    const session=await author(request);
    return await withTenantTransaction(getDb(),session.tenantId,async db=>{
    const drafts = await db.select().from(learningContentDrafts).orderBy(desc(learningContentDrafts.createdAt)).limit(100);
    const availableCohorts = await db.select({id:cohorts.id,name:cohorts.name,programId:cohorts.programId}).from(cohorts).where(and(eq(cohorts.tenantId,session.tenantId),eq(cohorts.status,'open')));
    return apiSuccess({ drafts, availableCohorts }, 200, id);
    });
  } catch (err) { return apiError(err, id); }
}
export async function POST(request: Request) {
  const id = getCorrelationId(request);
  try {
    const session = await author(request);
    const parsed = input.safeParse(await request.json());
    if (!parsed.success) throw new DomainValidationError('Invalid draft.', 'INVALID_DRAFT');
    return await withAtomicDatabaseMutation(getDb(),async db => {
    await setTenantContext(db,session.tenantId);
    const [program] = await db.select({ id: programs.id }).from(programs).where(eq(programs.id, parsed.data.programId));
    if (!program) throw new DomainValidationError('Program not found.', 'PROGRAM_NOT_FOUND', 404);
    const [draft] = await db.insert(learningContentDrafts).values({ ...parsed.data, createdBy: session.sub }).returning();
    await recordAuditEvent(db,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'learning.draft.created',entityType:'learning_content_draft',entityId:draft?.id,payload:{programId:parsed.data.programId}});
    return apiSuccess(draft, 201, id);
    });
  } catch (err) { return apiError(err, id); }
}

const releaseInput = z.object({draftId:z.string().uuid(),cohortId:z.string().uuid(),estimatedMinutes:z.number().int().min(1).max(600)});
export async function PATCH(request: Request) {
  const id = getCorrelationId(request);
  try {
    const session = await author(request);
    const parsed = releaseInput.safeParse(await request.json());
    if (!parsed.success) throw new DomainValidationError('Invalid release.', 'INVALID_RELEASE');
    return await withAtomicDatabaseMutation(getDb(),async db => {
    await setTenantContext(db,session.tenantId);
    const [draft] = await db.select().from(learningContentDrafts).where(eq(learningContentDrafts.id,parsed.data.draftId));
    if (!draft || draft.publishedAt) throw new DomainValidationError('Unpublished draft required.', 'DRAFT_UNAVAILABLE',409);
    if (draft.createdBy === session.sub) throw new DomainValidationError('Independent publisher required.', 'SELF_APPROVAL_PROHIBITED',403);
    const [cohort] = await db.select().from(cohorts).where(and(eq(cohorts.id,parsed.data.cohortId),eq(cohorts.tenantId,session.tenantId),eq(cohorts.programId,draft.programId),eq(cohorts.status,'open')));
    if (!cohort) throw new DomainValidationError('Matching open cohort required.', 'COHORT_NOT_FOUND',404);
    await assertApprovedCohortProgram(db,cohort.programId,cohort.curriculumVersion,cohort.deliveryMethod);
    // Single SQL statement: claim draft, insert immutable module and bind release atomically.
    const result = await db.execute(sql`WITH claimed AS (
      UPDATE learning_content_drafts SET published_by = ${session.sub}::uuid, published_at = now()
      WHERE id = ${draft.id}::uuid AND published_at IS NULL AND created_by <> ${session.sub}::uuid
      RETURNING id,program_id,title,content_type,content_body
    ), module AS (
      INSERT INTO learning_modules (program_id,module_code,title,sequence_order,content_type,estimated_minutes,content_body,curriculum_version,publication_status,published_by,published_at)
      SELECT program_id, 'REL-' || id::text, title, 100000, content_type, ${parsed.data.estimatedMinutes}, content_body,${cohort.curriculumVersion},'published',${session.sub}::uuid,now() FROM claimed RETURNING id
    ) INSERT INTO learning_releases (draft_id,cohort_id,module_id,published_by)
      SELECT claimed.id,${cohort.id}::uuid,module.id,${session.sub}::uuid FROM claimed CROSS JOIN module RETURNING id`);
    const rows = Array.isArray(result) ? result : (result as {rows?:unknown[]}).rows ?? [];
    if (!rows.length) throw new DomainValidationError('Draft already released.', 'DRAFT_UNAVAILABLE',409);
    await recordAuditEvent(db,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'learning.draft.published',entityType:'learning_content_draft',entityId:draft.id,payload:{cohortId:cohort.id,curriculumVersion:cohort.curriculumVersion}});
    return apiSuccess({published:true},200,id);
    });
  } catch(err) { return apiError(err,id); }
}
