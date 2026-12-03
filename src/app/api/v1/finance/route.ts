import { buildClassCostReport } from '@/engines/class-cost-report';
import { buildReceivableReport } from '@/engines/receivable-report';
import { buildBillingEvidence } from '@/engines/billing-evidence';
import { requestRefund, approveRefund, confirmRefundDisbursement, rejectRefund } from '@/engines/refund-request-service';
import { withAtomicMutation } from '@/db/atomic';
import { requestRevenueReview, reviewRevenueProposal } from '@/engines/revenue-review-service';
import { z } from 'zod';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { getDb, type AppDatabase } from '@/db/client';
import {readAuthorizedTenantScopes,setTenantContext} from '@/db/tenant-context';
import {
  invoices,
  payments,
  refunds,
  partnerSettlements,
  journalEntries,
  journalLines,
  integrationOutbox,
  chartOfAccounts,
  accountingPeriods,
  approvalWorkflows,
  partners,
  cohorts,
  classCosts,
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
import { generatePartnerSettlement } from '@/engines/enterprise-workflows';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'finance:view');

    const readFinance=async (db:AppDatabase,tenantId:string)=>{
    const [invList,payList,refList,setList,jrnList,outboxList]=await Promise.all([
      db.select().from(invoices).where(eq(invoices.tenantId,tenantId)),
      db.select().from(payments).where(eq(payments.tenantId,tenantId)),
      db.select().from(refunds).where(eq(refunds.tenantId,tenantId)),
      db.select().from(partnerSettlements).where(eq(partnerSettlements.tenantId,tenantId)),
      db.select().from(journalEntries).where(eq(journalEntries.tenantId,tenantId)),
      db.select().from(integrationOutbox).where(eq(integrationOutbox.tenantId,tenantId)),
    ]);
    const lines=jrnList.length?await db.select().from(journalLines).where(inArray(journalLines.journalEntryId,jrnList.map(j=>j.id))):[];
    const classBudgets=await db.select({id:cohorts.id,cohortCode:cohorts.cohortCode,name:cohorts.name,status:cohorts.status,approvedBudgetAmount:cohorts.approvedBudgetAmount}).from(cohorts).where(and(eq(cohorts.tenantId,tenantId),isNotNull(cohorts.approvedBy)));
    const periods=await db.select({id:accountingPeriods.id,tenantId:accountingPeriods.tenantId,periodCode:accountingPeriods.periodCode,startDate:accountingPeriods.startDate,endDate:accountingPeriods.endDate,isLocked:accountingPeriods.isLocked}).from(accountingPeriods).where(eq(accountingPeriods.tenantId,tenantId));
    const revenueReviews=await db.select().from(approvalWorkflows).where(and(eq(approvalWorkflows.tenantId,tenantId),eq(approvalWorkflows.workflowKey,'tuition_revenue_review')));
    const costCohorts=await db.select({id:cohorts.id,tenantId:cohorts.tenantId,cohortCode:cohorts.cohortCode,name:cohorts.name,status:cohorts.status,approvedBy:cohorts.approvedBy,approvedBudgetAmount:cohorts.approvedBudgetAmount}).from(cohorts).where(eq(cohorts.tenantId,tenantId));
    const costRows=await db.select({id:classCosts.id,tenantId:classCosts.tenantId,cohortId:classCosts.cohortId,costCategory:classCosts.costCategory,description:classCosts.description,plannedAmount:classCosts.plannedAmount,actualAmount:classCosts.actualAmount,sourceReference:classCosts.sourceReference}).from(classCosts).where(eq(classCosts.tenantId,tenantId));
    const costReport=buildClassCostReport(costCohorts,costRows);
    return {costReport,invoices:invList,payments:payList,refunds:refList,settlements:setList,journals:jrnList,journalLines:lines,outbox:outboxList,classBudgets,periods,revenueReviews};
    };
    const db=getDb();
    const batches=await readAuthorizedTenantScopes(db,session,'finance',readFinance);
    const coaList=await db.select().from(chartOfAccounts);
    const receivables=buildReceivableReport(batches.flatMap(b=>b.invoices),new Date());
    const evidence=batches.map(b=>buildBillingEvidence(b.invoices,b.payments,b.refunds,b.journals,b.journalLines));
    return apiSuccess({
      paymentEvidence:evidence.flatMap(e=>e.payments),billingHistory:evidence.flatMap(e=>e.history).sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt)),
      invoices:batches.flatMap(b=>b.invoices).sort((a,b)=>b.issuedAt.getTime()-a.issuedAt.getTime()),
      payments:batches.flatMap(b=>b.payments).sort((a,b)=>b.paidAt.getTime()-a.paidAt.getTime()),
      refunds:batches.flatMap(b=>b.refunds),settlements:batches.flatMap(b=>b.settlements),
      journals:batches.flatMap(b=>b.journals).sort((a,b)=>b.createdAt.getTime()-a.createdAt.getTime()),
      receivables:receivables.rows,receivableAging:receivables.aging,receivableAsOf:receivables.asOf,receivableExceptions:receivables.exceptions,
      classCostDetails:batches.flatMap(b=>b.costReport.details),classBudgetMonitoring:batches.flatMap(b=>b.costReport.budgets),classCostExceptions:batches.reduce((n,b)=>n+b.costReport.unlinked,0),
      journalLines:batches.flatMap(b=>b.journalLines),outbox:batches.flatMap(b=>b.outbox),chartOfAccounts:coaList,
      classBudgets:batches.flatMap(b=>b.classBudgets),accountingPeriods:batches.flatMap(b=>b.periods),revenueReviews:batches.flatMap(b=>b.revenueReviews),
    },200,corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}

const financeActionSchema = z.discriminatedUnion('action', [
  z.object({action:z.literal('request_revenue_review'),invoiceId:z.string().uuid(),policyReference:z.string().trim().min(8).max(120),evidenceReference:z.string().trim().min(8).max(120)}).strict(),
  z.object({action:z.literal('review_revenue_proposal'),reviewId:z.string().uuid(),decision:z.enum(['reviewed','rejected']),notes:z.string().trim().min(8).max(500)}).strict(),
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
    idempotencyKey: z.string().min(4).max(120),
    paymentChannel: z.enum(['bank_transfer','virtual_account','hosted_gateway','partner_collection']).optional(),
    externalReference: z.string().trim().min(1).max(120).optional(),
  }),
  z.object({action:z.literal('request_refund'),invoiceId:z.string().uuid(),amount:z.number().positive(),reason:z.string().trim().min(5).max(1000)}),
  z.object({action:z.literal('approve_refund'),refundId:z.string().uuid()}),
  z.object({action:z.literal('reject_refund'),refundId:z.string().uuid(),reason:z.string().trim().min(5).max(1000)}),
  z.object({action:z.literal('confirm_refund_disbursement'),refundId:z.string().uuid(),bankReference:z.string().trim().min(5).max(120)}),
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

    return await withAtomicMutation(async db => {
    await setTenantContext(db,session.tenantId);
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

      case 'request_revenue_review': {
        assertPermission(session,'finance:post');assertPermission(session,'finance:view');
        if(!session.mfaVerified||session.roleCode!=='national_finance_staff')throw new DomainValidationError('MFA-verified finance maker required.','REVENUE_MAKER_REQUIRED',403);
        return apiSuccess(await requestRevenueReview(db,{...data,tenantId:session.tenantId,actorId:session.sub,role:session.roleCode}),201,corrId);
      }
      case 'review_revenue_proposal': {
        assertPermission(session,'finance:approve');assertPermission(session,'finance:view');
        if(!session.mfaVerified||session.roleCode!=='national_finance_manager')throw new DomainValidationError('MFA-verified finance checker required.','REVENUE_CHECKER_REQUIRED',403);
        const [review]=await db.select().from(approvalWorkflows).where(and(eq(approvalWorkflows.id,data.reviewId),eq(approvalWorkflows.tenantId,session.tenantId),eq(approvalWorkflows.workflowKey,'tuition_revenue_review')));
        if(!review?.amount)throw new DomainValidationError('Revenue proposal not found.','REVENUE_REVIEW_NOT_FOUND',404);
        assertFinanceApprovalAuthority(session,review.amount);
        return apiSuccess(await reviewRevenueProposal(db,{...data,tenantId:session.tenantId,actorId:session.sub,role:session.roleCode}),200,corrId);
      }
      case 'request_refund': {
        assertPermission(session,'finance:post');
        const created=await requestRefund(db,{...data,tenantId:session.tenantId,actorId:session.sub,role:session.roleCode});
        return apiSuccess(created,201,corrId);
      }
      case 'approve_refund':
      case 'reject_refund':
      case 'confirm_refund_disbursement': {
        assertPermission(session,'refund:approve');
        const [row]=await db.select().from(refunds).where(eq(refunds.id,data.refundId));
        if(!row)throw new DomainValidationError('Refund not found.','REFUND_NOT_FOUND',404);
        assertTenantAccess(session,row.tenantId);
        assertFinanceApprovalAuthority(session,row.refundAmount);
        const context={tenantId:session.tenantId,refundId:row.id,actorId:session.sub,role:session.roleCode};
        const result=data.action==='approve_refund'?await approveRefund(db,context):data.action==='reject_refund'?await rejectRefund(db,{...context,reason:data.reason}):await confirmRefundDisbursement(db,{...context,bankReference:data.bankReference});
        return apiSuccess(result,200,corrId);
      }
      case 'process_refund': {
        assertPermission(session, 'refund:approve');
        assertFinanceApprovalAuthority(session, data.refundAmount);
        const [invoice] = await db.select().from(invoices).where(eq(invoices.id,data.invoiceId));
        if (!invoice) throw new DomainValidationError('Invoice not found.', 'INVOICE_NOT_FOUND',404);
        assertTenantAccess(session,invoice.tenantId);
        throw new DomainValidationError('Refund approval requires a persisted maker request. Direct refund is disabled until that workflow is available.', 'REFUND_REQUEST_REQUIRED',409);

      }

      case 'calculate_settlement': {
        assertPermission(session, 'settlement:approve');
        const [partner] = await db.select().from(partners).where(eq(partners.id,data.partnerId));
        if (!partner) throw new DomainValidationError('Partner not found.', 'PARTNER_NOT_FOUND',404);
        assertTenantAccess(session,partner.tenantId);
        if (data.cohortId) {
          const [cohort] = await db.select().from(cohorts).where(eq(cohorts.id,data.cohortId));
          if (!cohort) throw new DomainValidationError('Cohort not found.', 'COHORT_NOT_FOUND',404);
          assertTenantAccess(session,cohort.tenantId);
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
    });
  } catch (err) {
    return apiError(err, corrId);
  }
}
