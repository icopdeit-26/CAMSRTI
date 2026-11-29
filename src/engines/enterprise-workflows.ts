import { withAtomicDatabaseMutation } from '@/db/atomic';
import { eq, and, sql } from 'drizzle-orm';
import type { AppDatabase } from '@/db/client';
import {
  organizations,
  tenants,
  partners,
  partnerContracts,
  regionalOffices,
  leads,
  admissionApplications,
  students,
  enrollments,
  cohorts,
  programs,
  invoices,
  refunds,
  partnerSettlements,
  trainers,
  trainerAssignments,
  trainerFeeCalculations,
  trainerCreditLedger,
  labSessions,
  certificates,
  qualityFindings,
} from '@/db/schema';
import { D, roundMoney } from '@/lib/money';
import { DomainValidationError } from '@/lib/http/api';
import { recordAuditEvent } from '@/lib/security/audit';
import { calculateClassProfitability, calculatePartnerSettlement, type PartnerSettlementScheme } from './finance-engine';
import { validateEnrollmentEligibility } from './admission-policy';
import { postBalancedJournalEntry } from './operations-service';

/**
 * E02 + W01 — Partner Onboarding & Tenant Activation
 */
export async function onboardRegionalPartner(
  db: AppDatabase,
  params: {
    partnerCode: string;
    legalEntityName: string;
    brandName: string;
    classifications: string[];
    regionalTerritory: string;
    regionCode: string;
    province: string;
    city: string;
    contactName: string;
    contactEmail: string;
    contactPhone?: string;
    revenueShareScheme: PartnerSettlementScheme;
    revenueShareRate: string | number;
    fixedFeeAmount?: string | number;
    actorUserId: string;
    actorRole: string;
  }
) {
  const [hqOrg] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.orgType, 'headquarters'));

  const [org] = await db
    .insert(organizations)
    .values({
      code: `ORG-${params.partnerCode}`,
      name: params.brandName,
      legalName: params.legalEntityName,
      orgType: 'regional_partner',
      parentId: hqOrg?.id ?? null,
      province: params.province,
      city: params.city,
      status: 'active',
    })
    .returning();
  if (!org) throw new Error('Failed to create partner organization.');

  const slug = params.partnerCode.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const [tenant] = await db
    .insert(tenants)
    .values({
      organizationId: org.id,
      slug,
      name: params.brandName,
      isHeadquarters: false,
      regionCode: params.regionCode,
      status: 'active',
    })
    .returning();
  if (!tenant) throw new Error('Failed to create partner tenant.');

  const [partner] = await db
    .insert(partners)
    .values({
      tenantId: tenant.id,
      partnerCode: params.partnerCode,
      legalEntityName: params.legalEntityName,
      brandName: params.brandName,
      classifications: params.classifications,
      regionalTerritory: params.regionalTerritory,
      authorizedServices: ['sales', 'delivery', 'local_lab_support'],
      operationalCapacity: 40,
      complianceStatus: 'compliant',
      onboardingStatus: 'active',
      contactName: params.contactName,
      contactEmail: params.contactEmail,
      contactPhone: params.contactPhone ?? null,
    })
    .returning();
  if (!partner) throw new Error('Failed to create partner.');

  const now = new Date();
  const nextYear = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
  const contractNumber = `CTR-${params.partnerCode}-${now.getFullYear()}`;
  const [contract] = await db
    .insert(partnerContracts)
    .values({
      tenantId: tenant.id,
      partnerId: partner.id,
      contractNumber,
      effectiveDate: now,
      expiryDate: nextYear,
      revenueShareScheme: params.revenueShareScheme,
      revenueShareRate: String(params.revenueShareRate),
      fixedFeeAmount: roundMoney(params.fixedFeeAmount ?? 0),
      collectionMode: 'centralized',
      status: 'active',
      approvedBy: params.actorUserId,
      approvedAt: now,
      termsSummary: `Standard RTI partner contract (${params.revenueShareScheme})`,
    })
    .returning();

  const [office] = await db
    .insert(regionalOffices)
    .values({
      tenantId: tenant.id,
      partnerId: partner.id,
      officeCode: `OFF-${params.regionCode}`,
      name: `${params.brandName} Representative Office`,
      province: params.province,
      city: params.city,
      address: `${params.city}, ${params.province}`,
      classroomCapacity: 30,
      labSeatsCapacity: 24,
      status: 'active',
    })
    .returning();

  await recordAuditEvent(db, {
    tenantId: tenant.id,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'partner.onboarded',
    entityType: 'partner',
    entityId: partner.id,
    payload: { partnerCode: params.partnerCode, tenantSlug: slug, contractNumber },
  });

  return { organization: org, tenant, partner, contract, office };
}

/**
 * E03 — CRM Lead Registration with Duplicate Detection & Lead Scoring
 */
export async function registerLeadWithDedup(
  db: AppDatabase,
  params: {
    tenantId: string;
    fullName: string;
    email: string;
    phone: string;
    organizationName?: string;
    leadType?: string;
    interestedProgramCode?: string;
    source?: string;
    actorUserId?: string;
    actorRole?: string;
  }
) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const duplicate = await db
    .select()
    .from(leads)
    .where(and(eq(leads.tenantId, params.tenantId), eq(leads.email, normalizedEmail)));
  if (duplicate.length > 0) {
    throw new DomainValidationError(
      `Duplicate lead detected for email ${normalizedEmail} (${duplicate[0]?.leadCode}).`,
      'DUPLICATE_LEAD',
      409
    );
  }

  let score = 20;
  if (params.leadType === 'corporate') score += 25;
  if (params.interestedProgramCode) score += 20;
  if (params.organizationName) score += 15;
  if (params.source === 'referral') score += 20;

  const leadCode = `LD-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
  const [created] = await db
    .insert(leads)
    .values({
      tenantId: params.tenantId,
      leadCode,
      fullName: params.fullName.trim(),
      email: normalizedEmail,
      phone: params.phone.trim(),
      organizationName: params.organizationName ?? null,
      leadType: params.leadType ?? 'individual',
      interestedProgramCode: params.interestedProgramCode ?? null,
      source: params.source ?? 'website',
      assignedSalesUserId: params.actorUserId ?? null,
      score,
      stage: 'new',
    })
    .returning();

  await recordAuditEvent(db, {
    tenantId: params.tenantId,
    actorUserId: params.actorUserId ?? null,
    actorRole: params.actorRole ?? 'public',
    action: 'crm.lead.registered',
    entityType: 'lead',
    entityId: created?.id,
    payload: { leadCode, score, source: params.source ?? 'website' },
  });

  return created;
}

/**
 * E04 — Admission Approval -> Student Creation -> Enrollment & Tuition Invoice Issuance
 */
export async function convertAdmissionToEnrollment(
  db: AppDatabase,
  params: {
    admissionId: string;
    cohortId: string;
    discountAmount?: number;
    actorUserId: string;
    actorRole: string;
  }
) {
  const [admission] = await db
    .select()
    .from(admissionApplications)
    .where(eq(admissionApplications.id, params.admissionId));
  if (!admission) {
    throw new DomainValidationError('Admission application not found.', 'ADMISSION_NOT_FOUND');
  }

  const [cohort] = await db.select().from(cohorts).where(eq(cohorts.id, params.cohortId));
  if (!cohort) {
    throw new DomainValidationError('Cohort not found.', 'COHORT_NOT_FOUND');
  }

  const existingEnrollments = await db
    .select()
    .from(enrollments)
    .where(eq(enrollments.cohortId, cohort.id));
  const activeCount = existingEnrollments.filter(
    (e) => !['cancelled', 'refunded'].includes(e.status)
  ).length;
  if (activeCount >= cohort.maxCapacity) {
    throw new DomainValidationError(
      `Cohort ${cohort.cohortCode} has reached maximum capacity (${cohort.maxCapacity}).`,
      'COHORT_CAPACITY_FULL',
      409
    );
  }

  const [program] = await db.select().from(programs).where(eq(programs.id, cohort.programId));
  if (!program) {
    throw new DomainValidationError('Program not found.', 'PROGRAM_NOT_FOUND');
  }

  validateEnrollmentEligibility(admission, cohort, program.code);
  const [prior] = await db.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.admissionApplicationId, admission.id));
  if (prior) throw new DomainValidationError('Application has already been enrolled.', 'DUPLICATE_ENROLLMENT', 409);
  // Create or reuse student record
  const existingStudents = await db
    .select()
    .from(students)
    .where(and(eq(students.tenantId, admission.tenantId), eq(students.email, admission.applicantEmail)));

  let student = existingStudents[0];
  if (!student) {
    const studentNumber = `STU-${new Date().getFullYear()}-${Math.floor(Math.random() * 90000 + 10000)}`;
    [student] = await db
      .insert(students)
      .values({
        tenantId: admission.tenantId,
        studentNumber,
        fullName: admission.applicantName,
        email: admission.applicantEmail,
        phone: admission.applicantPhone,
        academicStatus: 'active',
      })
      .returning();
  }
  if (!student) throw new Error('Failed to create student record.');

  const contracted = D(program.tuitionFee);
  const discount = D(params.discountAmount ?? 0);
  if (discount.lt(0) || discount.gt(contracted)) {
    throw new DomainValidationError('Invalid discount amount.', 'INVALID_DISCOUNT');
  }
  const netTuition = contracted.minus(discount);
  if (!netTuition.gt(0) || !D(roundMoney(discount)).eq(discount)) throw new DomainValidationError('Positive net tuition and exact discount required; fully subsidized enrollment needs a separate approval workflow.', 'DISCOUNT_POLICY_REQUIRED', 409);

  const enrollmentCode = `ENR-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
  const [enrollment] = await db
    .insert(enrollments)
    .values({
      tenantId: admission.tenantId,
      enrollmentCode,
      studentId: student.id,
      cohortId: cohort.id,
      programId: program.id,
      admissionApplicationId: admission.id,
      contractedTuition: roundMoney(contracted),
      discountAmount: roundMoney(discount),
      netTuition: roundMoney(netTuition),
      paymentStatus: 'unpaid',
      status: 'pending_payment',
    })
    .returning();
  if (!enrollment) throw new Error('Failed to create enrollment.');

  const invoiceNumber = `INV-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
  const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const [invoice] = await db
    .insert(invoices)
    .values({
      tenantId: admission.tenantId,
      invoiceNumber,
      enrollmentId: enrollment.id,
      studentId: student.id,
      cohortId: cohort.id,
      billToName: student.fullName,
      invoiceType: 'student_tuition',
      subtotalAmount: roundMoney(contracted),
      discountAmount: roundMoney(discount),
      taxAmount: '0.00',
      totalAmount: roundMoney(netTuition),
      paidAmount: '0.00',
      invoiceStatus: 'issued',
      revenueRecognitionStatus: 'deferred',
      dueDate,
    })
    .returning();

  await db
    .update(admissionApplications)
    .set({
      status: 'enrolled',
      reviewedBy: params.actorUserId,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(admissionApplications.id, admission.id));

  const periodCode = new Date().toISOString().slice(0, 7);
  await postBalancedJournalEntry(db, {
    tenantId: admission.tenantId,
    periodCode,
    sourceType: 'tuition_invoice',
    sourceId: invoice?.id,
    description: `Tuition invoice ${invoiceNumber} issued for ${student.studentNumber}`,
    createdBy: params.actorUserId,
    approvedBy: params.actorUserId,
    lines: [
      {
        accountCode: '1201-AR-TUITION',
        debitAmount: roundMoney(netTuition),
        creditAmount: '0.00',
        memo: `AR Tuition (${invoiceNumber})`,
      },
      {
        accountCode: '2301-DEFERRED-REVENUE',
        debitAmount: '0.00',
        creditAmount: roundMoney(netTuition),
        memo: `Deferred Tuition Revenue (${enrollmentCode})`,
      },
    ],
  });

  await recordAuditEvent(db, {
    tenantId: admission.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'admission.converted_to_enrollment',
    entityType: 'enrollment',
    entityId: enrollment.id,
    payload: { enrollmentCode, invoiceNumber, netTuition: roundMoney(netTuition) },
  });

  return { student, enrollment, invoice };
}

/**
 * W11 — Student Refund with Journal Reversal
 */
export async function processStudentRefund(
  db: AppDatabase,
  params: {
    invoiceId: string;
    refundAmount: number;
    reason: string;
    requestedBy: string;
    approvedBy: string;
    actorRole: string;
  }
) {
  if (process.env.NODE_ENV === 'production') throw new DomainValidationError('Use persisted refund request, approval and disbursement workflow.', 'REFUND_REQUEST_REQUIRED',409);
  return withAtomicDatabaseMutation(db, async db => {
  if (params.requestedBy === params.approvedBy) {
    throw new DomainValidationError(
      'Maker-checker violation: refund requester cannot approve their own refund.',
      'SELF_APPROVAL_PROHIBITED',
      403
    );
  }
  const [invoice] = await db.select().from(invoices).where(eq(invoices.id, params.invoiceId));
  if (!invoice) {
    throw new DomainValidationError('Invoice not found.', 'INVOICE_NOT_FOUND');
  }
  if (['refunded','void'].includes(invoice.invoiceStatus) || !Number.isFinite(params.refundAmount) || !D(roundMoney(params.refundAmount)).eq(D(params.refundAmount))) throw new DomainValidationError('Invalid refund status or precision.', 'INVALID_REFUND_AMOUNT',409);
  if (D(params.refundAmount).lte(0) || D(params.refundAmount).gt(D(invoice.paidAmount))) {
    throw new DomainValidationError(
      `Refund amount (${params.refundAmount}) must be > 0 and <= paid amount (${invoice.paidAmount}).`,
      'INVALID_REFUND_AMOUNT'
    );
  }

  const refundNumber = `REF-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
  const [refund] = await db
    .insert(refunds)
    .values({
      tenantId: invoice.tenantId,
      refundNumber,
      invoiceId: invoice.id,
      enrollmentId: invoice.enrollmentId,
      refundAmount: roundMoney(params.refundAmount),
      reason: params.reason,
      status: 'processed',
      requestedBy: params.requestedBy,
      approvedBy: params.approvedBy,
      processedAt: new Date(),
    })
    .returning();

  await db
    .update(invoices)
    .set({
      invoiceStatus: 'refunded',
      revenueRecognitionStatus: 'reversed',
    })
    .where(eq(invoices.id, invoice.id));

  if (invoice.enrollmentId) {
    await db
      .update(enrollments)
      .set({
        paymentStatus: 'refunded',
        status: 'refunded',
      })
      .where(eq(enrollments.id, invoice.enrollmentId));
  }

  const periodCode = new Date().toISOString().slice(0, 7);
  await postBalancedJournalEntry(db, {
    tenantId: invoice.tenantId,
    periodCode,
    sourceType: 'refund',
    sourceId: refund?.id,
    description: `Student refund ${refundNumber} on invoice ${invoice.invoiceNumber}`,
    createdBy: params.requestedBy,
    approvedBy: params.approvedBy,
    lines: [
      {
        accountCode: '2301-DEFERRED-REVENUE',
        debitAmount: roundMoney(params.refundAmount),
        creditAmount: '0.00',
        memo: `Reversal of deferred tuition (${refundNumber})`,
      },
      {
        accountCode: '1101-CASH-BANK',
        debitAmount: '0.00',
        creditAmount: roundMoney(params.refundAmount),
        memo: `Refund disbursement (${refundNumber})`,
      },
    ],
  });

  await recordAuditEvent(db, {
    tenantId: invoice.tenantId,
    actorUserId: params.approvedBy,
    actorRole: params.actorRole,
    action: 'finance.refund.processed',
    entityType: 'refund',
    entityId: refund?.id,
    payload: { refundNumber, invoiceNumber: invoice.invoiceNumber, refundAmount: roundMoney(params.refundAmount) },
  });

  return refund;
  });
}

/**
 * E14 + W10 — Partner Settlement Calculation from Contract & Collected Invoices
 */
export async function generatePartnerSettlement(
  db: AppDatabase,
  params: {
    partnerId: string;
    cohortId?: string | null;
    periodCode: string;
    eligibleCollectionAmount: number;
    studentCount?: number;
    adjustmentAmount?: number;
    actorUserId: string;
    actorRole: string;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  const [partner] = await db.select().from(partners).where(eq(partners.id, params.partnerId));
  if (!partner) {
    throw new DomainValidationError('Partner not found.', 'PARTNER_NOT_FOUND');
  }
  if (params.cohortId) {
    const [cohort] = await db.select().from(cohorts).where(and(eq(cohorts.id, params.cohortId), eq(cohorts.tenantId, partner.tenantId)));
    if (!cohort) throw new DomainValidationError('Partner and cohort must belong to the same tenant.', 'SETTLEMENT_TENANT_MISMATCH', 403);
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(params.periodCode)) throw new DomainValidationError('Settlement period must be YYYY-MM.', 'INVALID_SETTLEMENT_PERIOD');
  if (!Number.isFinite(params.eligibleCollectionAmount) || D(params.eligibleCollectionAmount).lt(0) || !D(roundMoney(params.eligibleCollectionAmount)).eq(D(params.eligibleCollectionAmount))) throw new DomainValidationError('Invalid collection amount.', 'INVALID_COLLECTION_AMOUNT');
  const existing = await db.select().from(partnerSettlements).where(and(eq(partnerSettlements.tenantId,partner.tenantId),eq(partnerSettlements.partnerId,partner.id),eq(partnerSettlements.periodCode,params.periodCode)));
  if (existing.some(row=>row.status!=='reversed' && (!row.cohortId || !params.cohortId || row.cohortId===params.cohortId))) throw new DomainValidationError('Overlapping settlement already exists.', 'DUPLICATE_SETTLEMENT',409);
  const [contract] = await db
    .select()
    .from(partnerContracts)
    .where(and(eq(partnerContracts.partnerId, partner.id), eq(partnerContracts.status, 'active')));
  if (!contract) {
    throw new DomainValidationError('No active contract found for partner.', 'ACTIVE_CONTRACT_REQUIRED');
  }

  const calc = calculatePartnerSettlement({
    scheme: contract.revenueShareScheme as PartnerSettlementScheme,
    eligibleCollectionAmount: params.eligibleCollectionAmount,
    rateOrPct: contract.revenueShareRate,
    fixedFeeAmount: contract.fixedFeeAmount ?? '0.00',
    studentCount: params.studentCount ?? 0,
    adjustmentAmount: params.adjustmentAmount ?? 0,
  });

  const settlementNumber = `SET-${params.periodCode}-${Date.now().toString(36).toUpperCase()}`;
  const [settlement] = await db
    .insert(partnerSettlements)
    .values({
      tenantId: partner.tenantId,
      settlementNumber,
      partnerId: partner.id,
      cohortId: params.cohortId ?? null,
      periodCode: params.periodCode,
      eligibleCollectionAmount: roundMoney(params.eligibleCollectionAmount),
      schemeApplied: contract.revenueShareScheme,
      rateApplied: contract.revenueShareRate,
      grossShareAmount: calc.grossShareAmount,
      adjustmentAmount: calc.adjustmentAmount,
      netPayableAmount: calc.netPayableAmount,
      status: 'calculated',
    })
    .returning();

  await recordAuditEvent(db, {
    tenantId: partner.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'partner.settlement.calculated',
    entityType: 'partner_settlement',
    entityId: settlement?.id,
    payload: { settlementNumber, netPayableAmount: calc.netPayableAmount },
  });

  return settlement;
  });
}

/**
 * E23 — Executive Consolidation & KPI Aggregation (M01, M33)
 */
export async function getExecutiveDashboardMetrics(
  db: AppDatabase,
  scopeTenantId: string | null // null = national HQ consolidation
) {
  const [
    allPartners,
    allOffices,
    allLeads,
    allStudents,
    allEnrollments,
    allCohorts,
    allTrainers,
    allAssignments,
    allCredits,
    allFees,
    allInvoices,
    allLabs,
    allCerts,
    allFindings,
  ] = await Promise.all([
    db.select().from(partners),
    db.select().from(regionalOffices),
    db.select().from(leads),
    db.select().from(students),
    db.select().from(enrollments),
    db.select().from(cohorts),
    db.select().from(trainers),
    db.select().from(trainerAssignments),
    db.select().from(trainerCreditLedger),
    db.select().from(trainerFeeCalculations),
    db.select().from(invoices),
    db.select().from(labSessions),
    db.select().from(certificates),
    db.select().from(qualityFindings),
  ]);

  const byTenant = <T extends { tenantId: string }>(rows: T[]) =>
    scopeTenantId ? rows.filter((r) => r.tenantId === scopeTenantId) : rows;

  const scopedPartners = byTenant(allPartners);
  const scopedOffices = byTenant(allOffices);
  const scopedLeads = byTenant(allLeads);
  const scopedStudents = byTenant(allStudents);
  const scopedEnrollments = byTenant(allEnrollments);
  const scopedCohorts = byTenant(allCohorts);
  const scopedTrainers = byTenant(allTrainers);
  const scopedAssignments = byTenant(allAssignments);
  const scopedCredits = byTenant(allCredits);
  const scopedFees = byTenant(allFees);
  const scopedInvoices = byTenant(allInvoices);
  const scopedLabs = byTenant(allLabs);
  const scopedCerts = byTenant(allCerts);
  const scopedFindings = byTenant(allFindings);

  const totalInvoiced = scopedInvoices.reduce((acc, i) => acc.plus(D(i.totalAmount)), D(0));
  const totalCollected = scopedInvoices.reduce((acc, i) => acc.plus(D(i.paidAmount)), D(0));
  const collectionRatePct = totalInvoiced.gt(0)
    ? totalCollected.div(totalInvoiced).mul(100).toFixed(2)
    : '0.00';

  const totalTrainerFeeGross = scopedFees.reduce((acc, f) => acc.plus(D(f.grossFee)), D(0));
  const outstandingTrainerPayable = scopedFees
    .filter((f) => ['approved', 'payable_posted', 'payment_scheduled'].includes(f.status))
    .reduce((acc, f) => acc.plus(D(f.netPayable)), D(0));

  const earnedCredits = scopedCredits.reduce((acc, c) => acc.plus(D(c.approvedCredits)), D(0));

  const convertedLeads = scopedLeads.filter((l) => l.stage === 'converted').length;
  const leadConversionPct =
    scopedLeads.length > 0 ? ((convertedLeads / scopedLeads.length) * 100).toFixed(2) : '0.00';

  const activeLabSessions = scopedLabs.filter((l) => l.status === 'active').length;
  const sampleProfitability = calculateClassProfitability({
    recognizedRevenue: totalCollected.toFixed(2),
    trainerCost: totalTrainerFeeGross.toFixed(2),
    labCost: scopedLabs.reduce((acc, l) => acc.plus(D(l.estimatedCost)), D(0)).toFixed(2),
  });

  return {
    scope: scopeTenantId ? 'tenant' : 'national_consolidation',
    businessKpis: {
      totalPartners: scopedPartners.length,
      activeOffices: scopedOffices.filter((o) => o.status === 'active').length,
      totalLeads: scopedLeads.length,
      leadConversionPct,
      totalEnrollments: scopedEnrollments.length,
      activeCohorts: scopedCohorts.length,
      totalInvoiced: roundMoney(totalInvoiced),
      totalCollected: roundMoney(totalCollected),
      collectionRatePct,
      classContribution: sampleProfitability.classContribution,
      contributionMarginPct: sampleProfitability.contributionMarginPct,
    },
    academicKpis: {
      totalStudents: scopedStudents.length,
      activeStudents: scopedStudents.filter((s) => s.academicStatus === 'active').length,
      issuedCertificates: scopedCerts.filter((c) => c.status === 'valid').length,
      activeLabSessions,
    },
    trainerKpis: {
      activeTrainers: scopedTrainers.filter((t) => t.status === 'active').length,
      activeAssignments: scopedAssignments.length,
      netTrainerCredits: earnedCredits.toFixed(2),
      totalTrainerFeeGross: roundMoney(totalTrainerFeeGross),
      outstandingTrainerPayable: roundMoney(outstandingTrainerPayable),
    },
    governanceKpis: {
      openQualityFindings: scopedFindings.filter((f) => f.status !== 'closed').length,
    },
  };
}

/**
 * E24 — AI Academy Intelligence Advisor (M34)
 * Strictly advisory with Human-in-the-Loop enforcement:
 * AI CANNOT approve graduations, fees, payments, or contract changes.
 */
export interface AiAdvisoryResponse {
  advisoryOnly: true;
  requiresHumanApproval: true;
  module: string;
  recommendation: string;
  rationale: string[];
  blockedAutonomousActions: string[];
}

export function generateAiAdvisory(params: {
  topic: 'student_risk' | 'trainer_recommendation' | 'pricing_advice' | 'curriculum_hint';
  context: Record<string, unknown>;
}): AiAdvisoryResponse {
  const blockedAutonomousActions = [
    'approve_graduation',
    'approve_trainer_fee',
    'disburse_payment',
    'modify_partner_contract',
    'post_financial_journal',
  ];

  if (params.topic === 'student_risk') {
    const attendance = Number(params.context.attendancePct ?? 100);
    const score = Number(params.context.score ?? 80);
    const riskLevel = attendance < 80 || score < 75 ? 'HIGH' : 'LOW';
    return {
      advisoryOnly: true,
      requiresHumanApproval: true,
      module: 'M34 — AI Student Risk Analysis',
      recommendation:
        riskLevel === 'HIGH'
          ? 'Recommend Academic Advisor outreach, remedial lab session, and make-up attendance plan.'
          : 'Student progression is on track for competency passport verification.',
      rationale: [
        `Observed attendance: ${attendance}% (policy threshold: 80%)`,
        `Observed assessment score: ${score} (policy threshold: 75)`,
      ],
      blockedAutonomousActions,
    };
  }

  return {
    advisoryOnly: true,
    requiresHumanApproval: true,
    module: `M34 — AI Advisor (${params.topic})`,
    recommendation:
      'Review capacity, trainer certification validity, and cohort budget before submitting for human approval.',
    rationale: ['Generated under RTI CAMS Human-in-the-Loop governance policy.'],
    blockedAutonomousActions,
  };
}

export async function verifyCertificatePublic(db: AppDatabase, verificationCode: string) {
  const code=verificationCode.trim();
  if(!code || code.length>64) return null;
  return db.transaction(async tx=>{
    // Public capability limited to an exact verification code, transaction-local.
    await tx.execute(sql`SELECT set_config('app.certificate_code', ${code}, true)`);
    const [cert] = await tx.select({
      certificateNumber: certificates.certificateNumber,
      verificationCode: certificates.verificationCode,
      recipientName: certificates.recipientName,
      programTitle: certificates.programTitle,
      issuerType: certificates.issuerType,
      issuerName: certificates.issuerName,
      status: certificates.status,
      issuedAt: certificates.issuedAt,
    }).from(certificates).where(eq(certificates.verificationCode, code));
    return cert ?? null;
  });
}
