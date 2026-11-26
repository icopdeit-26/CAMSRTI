import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { learningContentDrafts, programs } from '@/db/schema';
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
    await author(request);
    const drafts = await getDb().select().from(learningContentDrafts).orderBy(desc(learningContentDrafts.createdAt)).limit(100);
    return apiSuccess({ drafts }, 200, id);
  } catch (err) { return apiError(err, id); }
}
export async function POST(request: Request) {
  const id = getCorrelationId(request);
  try {
    const session = await author(request);
    const parsed = input.safeParse(await request.json());
    if (!parsed.success) throw new DomainValidationError('Invalid draft.', 'INVALID_DRAFT');
    const db = getDb();
    const [program] = await db.select({ id: programs.id }).from(programs).where(eq(programs.id, parsed.data.programId));
    if (!program) throw new DomainValidationError('Program not found.', 'PROGRAM_NOT_FOUND', 404);
    const [draft] = await db.insert(learningContentDrafts).values({ ...parsed.data, createdBy: session.sub }).returning();
    return apiSuccess(draft, 201, id);
  } catch (err) { return apiError(err, id); }
}
