import { withAtomicMutation } from '@/db/atomic';
import { assertApprovedCohortProgram, validateCohortSchedule } from '@/engines/cohort-catalog-policy';
import { z } from 'zod';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {readAuthorizedTenantScopes,setTenantContext} from '@/db/tenant-context';
import { programs, specializations, competencyLevels, cohorts, classSessions, classAttendance } from '@/db/schema';
import {
  apiError,
  apiSuccess,
  enforceRateLimit,
  getCorrelationId,
  getRequestSession,
  DomainValidationError,
} from '@/lib/http/api';
import {
  assertAuthenticated,
  assertMfaIfPrivileged,
} from '@/lib/security/rbac';
import { roundMoney } from '@/lib/money';
import { recordAuditEvent } from '@/lib/security/audit';
import {registerBusinessProposal,readBusinessProposalOwners,transitionBusinessProposal,assertBusinessProposalMaker} from '@/engines/business-approval';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const db = getDb();
    const session = await getRequestSession(request);
    if(session)assertMfaIfPrivileged(session);
    const canViewAcademic=!!session&&(session.roleCode==='super_admin'||session.permissions.includes('academic:view'));
    const [progList,specList,levelList]=await Promise.all([
      canViewAcademic ? db.select().from(programs) : db.select({
        id: programs.id, code: programs.code, name: programs.name, summary: programs.summary,
        specializationId: programs.specializationId, competencyLevelId: programs.competencyLevelId,
        durationWeeks: programs.durationWeeks, theoryHours: programs.theoryHours,
        practicalHours: programs.practicalHours, assessmentHours: programs.assessmentHours,
        minAttendancePct: programs.minAttendancePct, minCompetencyScore: programs.minCompetencyScore,
        tuitionFee: programs.tuitionFee, currency: programs.currency,
      }).from(programs).where(and(eq(programs.status,'published'),isNotNull(programs.approvedAt),isNotNull(programs.approvedBy))),
      canViewAcademic ? db.select().from(specializations) : db.select({id:specializations.id,name:specializations.name}).from(specializations),
      canViewAcademic ? db.select().from(competencyLevels) : db.select({id:competencyLevels.id,name:competencyLevels.name}).from(competencyLevels)
    ]);
    const batches=session&&canViewAcademic?await readAuthorizedTenantScopes(db,session,'academic',async(tx,tenantId)=>({
      cohorts:await tx.select().from(cohorts).where(eq(cohorts.tenantId,tenantId)),
      sessions:await tx.select().from(classSessions).where(eq(classSessions.tenantId,tenantId)),
      attendance:await tx.select({sessionId:classSessions.id,sessionNumber:classSessions.sessionNumber,title:classSessions.title,status:classAttendance.status,count:sql<number>`count(*)::int`}).from(classAttendance).innerJoin(classSessions,and(eq(classAttendance.sessionId,classSessions.id),eq(classAttendance.tenantId,classSessions.tenantId))).where(eq(classAttendance.tenantId,tenantId)).groupBy(classSessions.id,classSessions.sessionNumber,classSessions.title,classAttendance.status)
    })):[];
    const owners=session&&canViewAcademic?await readAuthorizedTenantScopes(db,session,'academic',async(tx,tenantId)=>tenantId===session.tenantId?await readBusinessProposalOwners(tx,session,'cohort'):new Map()):[];
    const own=new Map(owners.flatMap(m=>[...m.entries()]));
    const cohortList=batches.flatMap(b=>b.cohorts).map(c=>({...c,...own.get(c.id)})),sessionList=batches.flatMap(b=>b.sessions);
    return apiSuccess(
      {
        programs: progList,
        specializations: specList,
        competencyLevels: levelList,
        cohorts: cohortList,
        sessions: sessionList,
        attendance: batches.flatMap(b=>b.attendance),
      },
      200,
      corrId
    );
  } catch (err) {
    return apiError(err, corrId);
  }
}

const createCohortSchema = z.object({
  cohortCode: z.string().trim().min(4).max(50),
  name: z.string().trim().min(4).max(200),
  programId: z.string().uuid(),
  startDate: z.string().datetime({offset:true}),
  endDate: z.string().datetime({offset:true}),
  minEnrollment: z.number().int().min(1).max(100000).default(10),
  maxCapacity: z.number().int().min(1).max(100000).default(25),
  deliveryMethod: z.enum(['online', 'offline', 'hybrid']).default('hybrid'),
  approvedBudgetAmount: z.number().finite().min(0.01).max(1e12),
}).refine(p=>new Date(p.endDate)>new Date(p.startDate)&&p.minEnrollment<=p.maxCapacity,{message:'Invalid dates or capacity'});

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertBusinessProposalMaker(session,'cohort');

    const body = await request.json();
    const parsed = createCohortSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid cohort proposal payload (valid dates, capacity and positive requested budget required).', 'INVALID_COHORT_PAYLOAD');
    }

    return await withAtomicMutation(async db => {
    await setTenantContext(db,session.tenantId);
    const [program] = await db.select().from(programs).where(and(eq(programs.id, parsed.data.programId),eq(programs.status,'published')));
    if (!program) {
      throw new DomainValidationError('Program not found.', 'PROGRAM_NOT_FOUND');
    }

    await assertApprovedCohortProgram(db,program.id,program.currentVersion,parsed.data.deliveryMethod);
    validateCohortSchedule({...parsed.data,startDate:new Date(parsed.data.startDate),endDate:new Date(parsed.data.endDate)});
    const [created] = await db
      .insert(cohorts)
      .values({
        tenantId: session.tenantId,
        cohortCode: parsed.data.cohortCode,
        name: parsed.data.name,
        programId: program.id,
        curriculumVersion: program.currentVersion,
        startDate: new Date(parsed.data.startDate),
        endDate: new Date(parsed.data.endDate),
        minEnrollment: parsed.data.minEnrollment,
        maxCapacity: parsed.data.maxCapacity,
        deliveryMethod: parsed.data.deliveryMethod,
        approvedBudgetAmount: '0.00',
        status: 'proposed',
      })
      .returning();

    if(!created)throw new Error('Cohort proposal insert failed');
    await registerBusinessProposal(db,session,'cohort',created.id,roundMoney(parsed.data.approvedBudgetAmount));
    await recordAuditEvent(db, {
      tenantId: session.tenantId,
      actorUserId: session.sub,
      actorRole: session.roleCode,
      action: 'academic.cohort.proposed',
      entityType: 'cohort',
      entityId: created?.id,
      payload: { cohortCode: parsed.data.cohortCode, requestedBudgetAmount: roundMoney(parsed.data.approvedBudgetAmount) },
    });

    return apiSuccess(created, 201, corrId);
    });
  } catch (err) {
    return apiError(err, corrId);
  }
}

export async function PATCH(request:Request){
 const corr=getCorrelationId(request);
 try{
  enforceRateLimit(request);const session=await getRequestSession(request);assertAuthenticated(session);
  const parsed=z.object({id:z.string().uuid(),action:z.enum(['submit','approve','reject','open']),reason:z.string().max(500).optional()}).strict().safeParse(await request.json());
  if(!parsed.success)throw new DomainValidationError('Invalid cohort action','INVALID_COHORT');
  return apiSuccess(await transitionBusinessProposal(getDb(),session,'cohort',parsed.data.id,parsed.data.action,parsed.data.reason),200,corr);
 }catch(err){return apiError(err,corr);}
}
