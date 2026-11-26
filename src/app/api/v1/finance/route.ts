import { z } from 'zod';
import { eq, desc, and } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {
  invoices,
  partners,
  cohorts,
  payments,
  refunds,
  partnerSettlements,
  journalEntries,
  journalLines,
  integrationOutbox,
  chartOfAccounts,
} from '@/db/schema';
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
  assertPermission,
  assertFinanceApprovalAuthority,
  assertTenantAccess,
} from '@/lib/security/rbac';
import {
  simulateProgramPricing,
  calculateClassProfitability,
} from '@/engines/finance-engine';
import { recordTuitionPaymentAndActivateEnrollment } from '@/engines/operations-service';
import { processStudentRefund, generatePartnerSettlement } from '@/engines/enterprise-workflows';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'finance:view');

    const db = getDb();
    const [invList, payList, refList, setList, jrnList, jrnLines, outboxList, coaList] =
      await Promise.all([
        session.isHeadquarters
          ? db.select().from(invoices).orderBy(desc(invoices.issuedAt))
          : db.select().from(invoices).where(eq(invoices.tenantId, session.tenantId)),
        session.isHeadquarters
          ? db.select().from(payments).orderBy(desc(payments.paidAt))
          : db.select().from(payments).where(eq(payments.tenantId, session.tenantId)),
        session.isHeadquarters
          ? db.select().from(refunds)
          : db.select().from(refunds).where(eq(refunds.tenantId, session.tenantId)),
        session.isHeadquarters
          ? db.select().from(partnerSettlements)
          : db
              .select()
              .from(partnerSettlements)
              .where(eq(partnerSettlements.tenantId, session.tenantId)),
        session.isHeadquarters
          ? db.select().from(journalEntries).orderBy(desc(journalEntries.createdAt))
          : db.select().from(journalEntries).where(eq(journalEntries.tenantId, session.tenantId)),
        session.isHeadquarters ? db.select().from(journalLines) : db.select({ id: journalLines.id, journalEntryId: journalLines.journalEntryId, accountCode: journalLines.accountCode, costCenterId: journalLines.costCenterId, debitAmount: journalLines.debitAmount, creditAmount: journalLines.creditAmount, memo: journalLines.memo }).from(journalLines).innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id)).where(eq(journalEntries.tenantId, session.tenantId)),
        session.isHeadquarters
          ? db.select().from(integrationOutbox).orderBy(desc(integrationOutbox.createdAt))
          : db
              .select()
              .from(integrationOutbox)
              .where(eq(integrationOutbox.tenantId, session.tenantId)),
        db.select().from(chartOfAccounts),
      ]);

    return apiSuccess(
      {
        invoices: invList,
        payments: payList,
        refunds: refList,
        settlements: setList,
        journals: jrnList,
        journalLines: jrnLines,
        outbox: outboxList,
        chartOfAccounts: coaList,
      },
      200,
      corrId
    );
  } catch (err) {
    return apiError(err, corrId);
  }
}

const financeActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('simulate_pricing'),
    expectedStudents: z.number().int().positive(),
    targetTuitionPerStudent: z.number().positive(),
    trainerFeeTotal: z.number().min(0),
    labInstructorFeeTotal: z.number().min(0).optional(),
    cyberLabCostPerStudent: z.number().min(0).optional(),
    facilityCostTotal: z.number().min(0).optional(),
    marketingCostTotal: z.number().min(0).optional(),
    salesCommissionRate: z.number().min(0).max(1).optional(),
    partnerRevenueShareRate: z.number().min(0).max(1).optional(),
    contingencyRate: z.number().min(0).max(1).optional(),
  }),
  z.object({
    action: z.literal('simulate_profitability'),
    recognizedRevenue: z.number().min(0),
    revenueAdjustments: z.number().min(0).optional(),
    trainerCost: z.number().min(0),
    labCost: z.number().min(0).optional(),
    facilityCost: z.number().min(0).optional(),
    eligiblePartnerCost: z.number().min(0).optional(),
    salesCommission: z.number().min(0).optional(),
  }),
  z.object({
    action: z.literal('record_payment'),
    invoiceId: z.string().uuid(),
    amount: z.number().positive(),
    idempotencyKey: z.string().min(4),
    paymentChannel: z.string().optional(),
    externalReference: z.string().optional(),
  }),
  z.object({
    action: z.literal('process_refund'),
    invoiceId: z.string().uuid(),
    refundAmount: z.number().positive(),
    reason: z.string().min(4),
    requestedBy: z.string().uuid().optional(),
  }),
  z.object({
    action: z.literal('calculate_settlement'),
    partnerId: z.string().uuid(),
    cohortId: z.string().uuid().optional(),
    periodCode: z.string().min(6),
    eligibleCollectionAmount: z.number().min(0),
    studentCount: z.number().int().min(0).optional(),
  }),
]);

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);

    const body = await request.json();
    const parsed = financeActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid finance action payload.', 'INVALID_FINANCE_ACTION');
    }

    const db = getDb();
    const data = parsed.data;

    switch (data.action) {
      case 'simulate_pricing': {
        assertPermission(session, 'finance:view');
        const sim = simulateProgramPricing(data);
        return apiSuccess(sim, 200, corrId);
      }

      case 'simulate_profitability': {
        assertPermission(session, 'finance:view');
        const pnl = calculateClassProfitability(data);
        return apiSuccess(pnl, 200, corrId);
      }

      case 'record_payment': {
        assertPermission(session, 'finance:post');
        const [inv] = await db.select().from(invoices).where(eq(invoices.id, data.invoiceId));
        if (!inv) throw new DomainValidationError('Invoice not found.', 'INVOICE_NOT_FOUND');
        assertTenantAccess(session, inv.tenantId);
        const result = await recordTuitionPaymentAndActivateEnrollment(db, {
          invoiceId: data.invoiceId,
          amount: data.amount,
          idempotencyKey: data.idempotencyKey,
          paymentChannel: data.paymentChannel,
          externalReference: data.externalReference,
          actorUserId: session.sub,
          actorRole: session.roleCode,
        });
        return apiSuccess(result, 201, corrId);
      }

      case 'process_refund': {
        assertPermission(session, 'refund:approve');
        assertFinanceApprovalAuthority(session, data.refundAmount);
        const [invoice] = await db.select().from(invoices).where(eq(invoices.id, data.invoiceId));
        if (!invoice) throw new DomainValidationError('Invoice not found.', 'INVOICE_NOT_FOUND', 404);
        assertTenantAccess(session, invoice.tenantId);
        const result = await processStudentRefund(db, {
          invoiceId: data.invoiceId,
          refundAmount: data.refundAmount,
          reason: data.reason,
          requestedBy: data.requestedBy ?? session.sub,
          approvedBy: session.sub,
          actorRole: session.roleCode,
        });
        return apiSuccess(result, 201, corrId);
      }

      case 'calculate_settlement': {
        assertPermission(session, 'settlement:approve');
        const [target] = await db.select().from(partners).where(and(eq(partners.id, data.partnerId), eq(partners.tenantId, session.tenantId)));
        if (!target) throw new DomainValidationError('Record not found in tenant.', 'OBJECT_NOT_FOUND', 404);
        if (data.cohortId) {
        const [cohort] = await db.select().from(cohorts).where(and(eq(cohorts.id, data.cohortId), eq(cohorts.tenantId, session.tenantId)));
        if (!cohort) throw new DomainValidationError('Record not found in tenant.', 'OBJECT_NOT_FOUND', 404);
        }
        const result = await generatePartnerSettlement(db, {
          partnerId: data.partnerId,
          cohortId: data.cohortId,
          periodCode: data.periodCode,
          eligibleCollectionAmount: data.eligibleCollectionAmount,
          studentCount: data.studentCount,
          actorUserId: session.sub,
          actorRole: session.roleCode,
        });
        return apiSuccess(result, 201, corrId);
      }
    }
  } catch (err) {
    return apiError(err, corrId);
  }
}
