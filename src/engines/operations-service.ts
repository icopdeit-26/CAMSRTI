import { withAtomicDatabaseMutation } from '@/db/atomic';
import { assertPostingPeriod } from './accounting-period-policy';
import crypto from 'crypto';
import { eq, and, ne, sql } from 'drizzle-orm';
import type { AppDatabase } from '@/db/client';
import {
  labTemplates,
  labSessions,
  invoices,
  payments,
  enrollments,
  journalEntries,
  journalLines,
  accountingPeriods,
  costCenters,
  chartOfAccounts,
  integrationOutbox,
  featureFlags,
  graduationRecords,
  certificates,
  alumniProfiles,
  competencyPassports,
  assessments,
  assessmentResults,
  assessmentSubmissions,
  programs,
  students,
} from '@/db/schema';
import { D, roundMoney } from '@/lib/money';
import { sha256Hex } from '@/lib/security/auth';
import { DomainValidationError } from '@/lib/http/api';
import { recordAuditEvent } from '@/lib/security/audit';
import { validateBalancedJournal, type JournalLineInput } from './finance-engine';
import { assertPaymentReplay } from './payment-replay-policy';
import { isVerifiedCapstoneEvidence } from './graduation-evidence-policy';

/**
 * E18 — Cyber Lab Provisioning Control Plane (M21)
 * Guarantees:
 * - Isolated VLAN segment & deny_all_prod egress policy
 * - Ephemeral per-session access token (stored only as SHA-256 hash; plaintext returned once)
 * - Automatic session expiration and emergency shutdown revocation
 */
export async function provisionLabSession(
  db: AppDatabase,
  params: {
    tenantId: string;
    templateId: string;
    studentId: string;
    cohortId?: string | null;
    durationMinutes?: number;
    actorUserId: string;
    actorRole: string;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  const [template] = await db
    .select()
    .from(labTemplates)
    .where(eq(labTemplates.id, params.templateId));
  if (!template || !template.isActive) {
    throw new DomainValidationError('Lab template not found or inactive.', 'LAB_TEMPLATE_INACTIVE');
  }

  const [student] = await db.select({id:students.id}).from(students).where(and(eq(students.id,params.studentId),eq(students.tenantId,params.tenantId)));
  if (!student) throw new DomainValidationError('Student not found in tenant.','STUDENT_REQUIRED',404);
  if (params.cohortId || process.env.NODE_ENV==='production') {
    if (!params.cohortId) throw new DomainValidationError('Cohort required.','ENROLLMENT_REQUIRED',403);
    const [enrollment]=await db.select({id:enrollments.id}).from(enrollments).where(and(eq(enrollments.studentId,params.studentId),eq(enrollments.tenantId,params.tenantId),eq(enrollments.cohortId,params.cohortId),eq(enrollments.status,'active'),eq(enrollments.paymentStatus,'paid')));
    if(!enrollment)throw new DomainValidationError('Active paid cohort enrollment required.','ENROLLMENT_REQUIRED',403);
  }
  if(params.durationMinutes!==undefined && (!Number.isInteger(params.durationMinutes)||params.durationMinutes<15||params.durationMinutes>240))throw new DomainValidationError('Invalid duration.','INVALID_LAB_DURATION');
  // Enforce active session quota per student (max 2 concurrent active/provisioned sessions)
  const existingActive = await db
    .select()
    .from(labSessions)
    .where(
      and(
        eq(labSessions.studentId, params.studentId),
        eq(labSessions.tenantId, params.tenantId),
        ne(labSessions.status, 'terminated'),
        ne(labSessions.status, 'expired'),
        ne(labSessions.status, 'emergency_shutdown')
      )
    );
  if (existingActive.length >= 2) {
    throw new DomainValidationError(
      'Student concurrent cyber lab quota exceeded (max 2 active sessions).',
      'LAB_QUOTA_EXCEEDED',
      429
    );
  }

  const minutes = Math.min(params.durationMinutes ?? template.maxSessionMinutes, template.maxSessionMinutes);
  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + minutes * 60 * 1000);
  const ephemeralSecret = `rtilab_${crypto.randomBytes(24).toString('base64url')}`;
  const ephemeralTokenHash = sha256Hex(ephemeralSecret);
  const sessionCode = `LAB-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const networkSegment = `10.240.${Math.floor(Math.random() * 200 + 10)}.0/24`;
  const estimatedCost = roundMoney(D(template.hourlyCostAmount).mul(D(minutes).div(60)));

  const [session] = await db
    .insert(labSessions)
    .values({
      tenantId: params.tenantId,
      templateId: template.id,
      studentId: params.studentId,
      cohortId: params.cohortId ?? null,
      sessionCode,
      networkSegment,
      egressPolicy: template.isolationProfile,
      ephemeralTokenHash,
      status: 'active',
      startedAt,
      expiresAt,
      estimatedCost,
    })
    .returning();

  await recordAuditEvent(db, {
    tenantId: params.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'cyberlab.session.provisioned',
    entityType: 'lab_session',
    entityId: session?.id,
    payload: {
      sessionCode,
      networkSegment,
      egressPolicy: template.isolationProfile,
      expiresAt: expiresAt.toISOString(),
    },
  });

  // Never store plaintext token; return it once to authorized caller
  return { session, ephemeralAccessToken: ephemeralSecret };
  });
}

export async function emergencyShutdownLabSession(
  db: AppDatabase,
  params: {
    sessionId: string;
    reason: string;
    actorUserId: string;
    actorRole: string;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  const [session] = await db.select().from(labSessions).where(eq(labSessions.id, params.sessionId));
  if (!session) {
    throw new DomainValidationError('Lab session not found.', 'LAB_SESSION_NOT_FOUND');
  }

  const [updated] = await db
    .update(labSessions)
    .set({
      status: 'emergency_shutdown',
      terminatedAt: new Date(),
      terminationReason: params.reason,
    })
    .where(eq(labSessions.id, session.id))
    .returning();

  await recordAuditEvent(db, {
    tenantId: session.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'cyberlab.session.emergency_shutdown',
    entityType: 'lab_session',
    entityId: session.id,
    payload: { reason: params.reason },
  });

  return updated;
  });
}

/**
 * E12 + E15 — Idempotent Student Payment + Balanced Subledger Journal + Outbox
 */
export async function postBalancedJournalEntry(
  db: AppDatabase,
  params: {
    tenantId: string;
    periodCode: string;
    sourceType: string;
    sourceId?: string | null;
    description: string;
    lines: JournalLineInput[];
    createdBy: string;
    approvedBy: string;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  const periods = await db
    .select()
    .from(accountingPeriods)
    .where(
      and(
        eq(accountingPeriods.tenantId, params.tenantId),
        eq(accountingPeriods.periodCode, params.periodCode)
      )
    );
  assertPostingPeriod(params.periodCode,periods,process.env.NODE_ENV==='production');

  const { totalDebit, totalCredit } = validateBalancedJournal(params.lines);
  for (const line of params.lines) {
    const [account]=await db.select({id:chartOfAccounts.id}).from(chartOfAccounts).where(and(eq(chartOfAccounts.accountCode,line.accountCode),eq(chartOfAccounts.isActive,true)));
    if (!account) throw new DomainValidationError('Active chart of accounts entry required.', 'COA_MAPPING_REQUIRED',409);
    if (line.costCenterId) {
      const [center]=await db.select({id:costCenters.id}).from(costCenters).where(and(eq(costCenters.id,line.costCenterId),eq(costCenters.tenantId,params.tenantId),eq(costCenters.status,'active')));
      if (!center) throw new DomainValidationError('Active cost center in journal tenant required.', 'COST_CENTER_MAPPING_REQUIRED',409);
    }
  }
  const journalNumber = `JRN-${params.periodCode}-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;

  const [entry] = await db
    .insert(journalEntries)
    .values({
      tenantId: params.tenantId,
      journalNumber,
      periodCode: params.periodCode,
      sourceType: params.sourceType,
      sourceId: params.sourceId ?? null,
      description: params.description,
      totalDebit,
      totalCredit,
      status: 'posted',
      createdBy: params.createdBy,
      approvedBy: params.approvedBy,
    })
    .returning();

  if (!entry) throw new Error('Failed to post journal entry.');

  for (const line of params.lines) {
    await db.insert(journalLines).values({
      journalEntryId: entry.id,
      accountCode: line.accountCode,
      costCenterId: line.costCenterId ?? null,
      debitAmount: roundMoney(line.debitAmount),
      creditAmount: roundMoney(line.creditAmount),
      memo: line.memo ?? null,
    });
  }

  // Enqueue into integration_outbox for RTICore Finance (respecting feature flag)
  const [rticoreFlag] = await db
    .select()
    .from(featureFlags)
    .where(eq(featureFlags.flagKey, 'FEATURE_RTICORE_FINANCE_SYNC'));

  const outboxStatus = rticoreFlag?.isEnabled ? 'pending' : 'disabled_by_flag';
  await db.insert(integrationOutbox).values({
    tenantId: params.tenantId,
    targetSystem: 'rticore_finance',
    eventType: `journal.${params.sourceType}`,
    idempotencyKey: `OUTBOX-JRN-${entry.id}`,
    payload: {
      journalId: entry.id,
      journalNumber,
      tenantId: params.tenantId,
      currency: 'IDR',
      lines: params.lines.map(line => ({ accountCode: line.accountCode, costCenterId: line.costCenterId ?? null, debitAmount: roundMoney(line.debitAmount), creditAmount: roundMoney(line.creditAmount) })),
      periodCode: params.periodCode,
      totalDebit,
      totalCredit,
      sourceType: params.sourceType,
      sourceId: params.sourceId ?? null,
    },
    status: outboxStatus,
  });

  return entry;
  });
}

export async function recordTuitionPaymentAndActivateEnrollment(
  db: AppDatabase,
  params: {
    invoiceId: string;
    amount: number;
    idempotencyKey: string;
    paymentChannel?: string;
    externalReference?: string;
    actorUserId: string;
    actorRole: string;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  if (!Number.isFinite(params.amount) || !D(params.amount).gt(0) || !D(roundMoney(params.amount)).eq(D(params.amount))) {
    throw new DomainValidationError('Payment must be positive with at most two decimal places.', 'INVALID_PAYMENT_AMOUNT');
  }
  const [invoice] = await db.select().from(invoices).where(eq(invoices.id, params.invoiceId));
  if (!invoice) {
    throw new DomainValidationError('Invoice not found.', 'INVOICE_NOT_FOUND');
  }
  const channel=params.paymentChannel??'bank_transfer';
  const reference=params.externalReference?.trim()??null;
  if(!['bank_transfer','virtual_account','hosted_gateway','partner_collection'].includes(channel)||(params.externalReference!==undefined&&(!reference||reference.length>120)))throw new DomainValidationError('Invalid payment channel or reference.','INVALID_PAYMENT_REFERENCE',409);
  const existing = await db.select().from(payments).where(and(eq(payments.tenantId,invoice.tenantId),eq(payments.idempotencyKey,params.idempotencyKey)));
  if(existing[0]){
    assertPaymentReplay({...existing[0],externalReference:existing[0].externalReference?.trim()??null},{...params,externalReference:reference??undefined});
    return {payment:existing[0],deduplicated:true};
  }
  // A different client idempotency key must not re-use a receipt in this tenant/channel.
  // The covered mutation lock serializes this check with insertion.
  if(reference){
    const [duplicate]=await db.select({id:payments.id}).from(payments).where(and(eq(payments.tenantId,invoice.tenantId),eq(payments.paymentChannel,channel),sql`btrim(${payments.externalReference})=${reference}`)).limit(1);
    if(duplicate)throw new DomainValidationError('Payment reference already recorded; reuse original idempotency key.','DUPLICATE_PAYMENT_REFERENCE',409);
  }
  if (!['issued', 'partially_paid'].includes(invoice.invoiceStatus)) {
    throw new DomainValidationError(
      `Cannot record payment on ${invoice.invoiceStatus} invoice.`,
      'INVALID_INVOICE_STATUS'
    );
  }

  if (invoice.invoiceType !== 'student_tuition' || !invoice.enrollmentId) throw new DomainValidationError('Tuition enrollment invoice required.', 'INVALID_INVOICE_TYPE', 409);
  const [linkedEnrollment] = await db.select().from(enrollments).where(and(eq(enrollments.id, invoice.enrollmentId), eq(enrollments.tenantId, invoice.tenantId)));
  if (!linkedEnrollment || !['pending_payment', 'active'].includes(linkedEnrollment.status)) throw new DomainValidationError('Eligible tenant enrollment required.', 'INVALID_ENROLLMENT_STATE', 409);
  const newPaid = D(invoice.paidAmount).plus(D(params.amount));
  if (newPaid.gt(D(invoice.totalAmount))) {
    throw new DomainValidationError(
      `Payment exceeds invoice balance: ${newPaid.toFixed(2)} > ${invoice.totalAmount}.`,
      'INVOICE_OVERPAYMENT',
      409
    );
  }

  const paymentNumber = `PAY-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
  const [payment] = await db
    .insert(payments)
    .values({
      tenantId: invoice.tenantId,
      paymentNumber,
      idempotencyKey: params.idempotencyKey,
      invoiceId: invoice.id,
      amount: roundMoney(params.amount),
      paymentChannel: channel,
      externalReference: reference,
      status: 'verified',
      verifiedBy: params.actorUserId,
    })
    .returning();

  const fullyPaid = newPaid.eq(D(invoice.totalAmount));
  await db
    .update(invoices)
    .set({
      paidAmount: roundMoney(newPaid),
      invoiceStatus: fullyPaid ? 'paid' : 'partially_paid',
    })
    .where(eq(invoices.id, invoice.id));

  if (invoice.enrollmentId) {
    await db
      .update(enrollments)
      .set({
        paymentStatus: fullyPaid ? 'paid' : 'partial',
        status: fullyPaid ? 'active' : 'pending_payment',
      })
      .where(eq(enrollments.id, invoice.enrollmentId));
  }

  const periodCode = new Date().toISOString().slice(0, 7);
  await postBalancedJournalEntry(db, {
    tenantId: invoice.tenantId,
    periodCode,
    sourceType: 'tuition_payment',
    sourceId: payment?.id,
    description: `Tuition collection ${paymentNumber} for invoice ${invoice.invoiceNumber}`,
    createdBy: params.actorUserId,
    approvedBy: params.actorUserId,
    lines: [
      {
        accountCode: '1101-CASH-BANK',
        debitAmount: roundMoney(params.amount),
        creditAmount: '0.00',
        memo: `Cash received (${paymentNumber})`,
      },
      {
        accountCode: '1201-AR-TUITION',
        debitAmount: '0.00',
        creditAmount: roundMoney(params.amount),
        memo: `AR settlement (${invoice.invoiceNumber})`,
      },
    ],
  });

  await recordAuditEvent(db, {
    tenantId: invoice.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'finance.tuition_payment.recorded',
    entityType: 'payment',
    entityId: payment?.id,
    payload: { invoiceNumber: invoice.invoiceNumber, amount: roundMoney(params.amount), fullyPaid },
  });

  return { payment, deduplicated: false };
  });
}

/**
 * E19 — Graduation Eligibility, Certificate Issuance & Alumni Activation (M29, M31)
 * Enforces:
 * - Minimum attendance, competency score, capstone & tuition clearance
 * - Competency Passport must be backed by verified assessment evidence
 * - Distinguishes internal RTI certificates from external third-party certifications
 */
export async function issueGraduationCertificate(
  db: AppDatabase,
  params: {
    enrollmentId: string;
    actorUserId: string;
    actorRole: string;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  const [enrollment] = await db
    .select()
    .from(enrollments)
    .where(eq(enrollments.id, params.enrollmentId));
  if (!enrollment) {
    throw new DomainValidationError('Enrollment not found.', 'ENROLLMENT_NOT_FOUND');
  }
  const [program] = await db.select().from(programs).where(eq(programs.id, enrollment.programId));
  const [student] = await db.select().from(students).where(eq(students.id, enrollment.studentId));
  if (!program || !student) {
    throw new DomainValidationError('Program or student not found.', 'RELATED_RECORD_MISSING');
  }

  if (student.tenantId!==enrollment.tenantId) throw new DomainValidationError('Enrollment student tenant mismatch.','TENANT_MISMATCH',403);
  const [priorGraduation]=await db.select({id:graduationRecords.id}).from(graduationRecords).where(eq(graduationRecords.enrollmentId,enrollment.id));
  if(priorGraduation||enrollment.status==='completed')throw new DomainValidationError('Enrollment already graduated.','GRADUATION_ALREADY_ISSUED',409);
  if(enrollment.status!=='active')throw new DomainValidationError('Active enrollment required.','INVALID_ENROLLMENT_STATE',409);
  if (enrollment.paymentStatus !== 'paid') {
    throw new DomainValidationError(
      'Graduation blocked: tuition payment is not fully settled.',
      'TUITION_UNSETTLED'
    );
  }
  if (D(enrollment.attendancePct).lt(D(program.minAttendancePct))) {
    throw new DomainValidationError(
      `Graduation blocked: attendance ${enrollment.attendancePct}% < minimum ${program.minAttendancePct}%.`,
      'ATTENDANCE_BELOW_MINIMUM'
    );
  }
  if (!enrollment.finalScore || D(enrollment.finalScore).lt(D(program.minCompetencyScore))) {
    throw new DomainValidationError(
      `Graduation blocked: final competency score ${enrollment.finalScore ?? 0} < minimum ${program.minCompetencyScore}.`,
      'COMPETENCY_BELOW_MINIMUM'
    );
  }

  // Bind the passport to a published capstone, its graded submission and the
  // passing result in the same tenant, student and graduating cohort.
  const evidence = await db.select({
    assessmentType:assessments.assessmentType,publicationStatus:assessments.publicationStatus,
    authoredBy:assessments.authoredBy,publishedBy:assessments.publishedBy,
    score:assessmentResults.score,passingScore:assessments.passingScore,maxScore:assessments.maxScore,
    passed:assessmentResults.passed,gradedBy:assessmentResults.gradedBy,
    evidenceUri:assessmentResults.evidenceUri,submissionId:assessmentSubmissions.id,
    submissionStatus:assessmentSubmissions.status,verifiedBy:competencyPassports.verifiedBy,
  }).from(competencyPassports)
    .innerJoin(assessments,and(eq(assessments.id,competencyPassports.verifiedByAssessmentId),eq(assessments.tenantId,competencyPassports.tenantId)))
    .innerJoin(assessmentResults,and(eq(assessmentResults.assessmentId,assessments.id),eq(assessmentResults.tenantId,competencyPassports.tenantId),eq(assessmentResults.studentId,competencyPassports.studentId)))
    .innerJoin(assessmentSubmissions,and(eq(assessmentSubmissions.assessmentId,assessments.id),eq(assessmentSubmissions.tenantId,competencyPassports.tenantId),eq(assessmentSubmissions.studentId,competencyPassports.studentId)))
    .where(and(eq(competencyPassports.studentId,student.id),eq(competencyPassports.tenantId,enrollment.tenantId),eq(assessments.cohortId,enrollment.cohortId),eq(assessments.assessmentType,'capstone')));
  const capstonePassed=evidence.some(isVerifiedCapstoneEvidence);
  if (program.requiresCapstone && !capstonePassed) {
    throw new DomainValidationError(
      'Graduation blocked: same-cohort published capstone with verified passing assessment evidence required.',
      'COMPETENCY_PASSPORT_MISSING',409
    );
  }

  const [gradRecord] = await db
    .insert(graduationRecords)
    .values({
      tenantId: enrollment.tenantId,
      studentId: student.id,
      enrollmentId: enrollment.id,
      cohortId: enrollment.cohortId,
      programId: program.id,
      attendancePct: enrollment.attendancePct,
      finalScore: enrollment.finalScore,
      capstonePassed,
      tuitionCleared: true,
      eligibilityStatus: 'graduated',
      approvedBy: params.actorUserId,
      graduatedAt: new Date(),
    })
    .returning();

  const certificateNumber = `RTI-CERT-${program.code}-${new Date().getFullYear()}-${Math.floor(Math.random() * 90000 + 10000)}`;
  const verificationCode = `VER-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

  const [certificate] = await db
    .insert(certificates)
    .values({
      tenantId: enrollment.tenantId,
      certificateNumber,
      verificationCode,
      studentId: student.id,
      graduationRecordId: gradRecord?.id ?? null,
      programId: program.id,
      issuerType: 'rti_internal',
      issuerName: 'RTI Institute — RTI CyberAcademy',
      recipientName: student.fullName,
      programTitle: program.name,
      issuedBy: params.actorUserId,
      status: 'valid',
    })
    .returning();

  await db
    .update(enrollments)
    .set({ status: 'completed' })
    .where(eq(enrollments.id, enrollment.id));

  await db
    .update(students)
    .set({ academicStatus: 'alumni', updatedAt: new Date() })
    .where(eq(students.id, student.id));

  // Activate Alumni Profile idempotently
  const existingAlumni = await db
    .select()
    .from(alumniProfiles)
    .where(eq(alumniProfiles.studentId, student.id));
  if (existingAlumni.length === 0) {
    await db.insert(alumniProfiles).values({
      tenantId: enrollment.tenantId,
      studentId: student.id,
      graduationYear: String(new Date().getFullYear()),
      employmentStatus: 'seeking',
      openToMentoring: false,
    });
  }

  await recordAuditEvent(db, {
    tenantId: enrollment.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'graduation.certificate.issued',
    entityType: 'certificate',
    entityId: certificate?.id,
    payload: { certificateNumber, verificationCode, issuerType: 'rti_internal' },
  });

  return { gradRecord, certificate };
  });
}
