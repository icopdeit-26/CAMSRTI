import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createDatabase, runSqlMigrations, type AppDatabase } from '@/db/client';
import { seedEnterpriseDatabase } from '@/db/seed-data';
import {
  trainers,
  trainerCertifications,
  trainerRateCards,
  cohorts,
  users,
  tenants,
  labTemplates,
  enrollments,
  invoices,
  assessments,
  assessmentResults,
  assessmentSubmissions,
  competencyPassports,
  journalEntries,
  trainerFeeCalculations,
  partners,
  partnerContracts,
} from '@/db/schema';
import { eq } from 'drizzle-orm';
import { rejectTrainerTimesheet } from '@/engines/trainer-request-service';
import { trainerTimesheets } from '@/db/schema';
import {
  assignTrainerToCohort,
  submitAndApproveTimesheet,
  reverseTrainerCreditEntry,
  generateTrainerFeeFromAssignment,
  transitionTrainerFeeStatus,
  recordTrainerPayment,
} from '@/engines/trainer-service';
import {
  provisionLabSession,
  emergencyShutdownLabSession,
  recordTuitionPaymentAndActivateEnrollment,
  issueGraduationCertificate,
} from '@/engines/operations-service';
import {
  registerLeadWithDedup,
  convertAdmissionToEnrollment,
  processStudentRefund,
  verifyCertificatePublic,
  generatePartnerSettlement,
} from '@/engines/enterprise-workflows';
import { admissionApplications } from '@/db/schema';

describe('End-to-End Enterprise Lifecycle & Mandatory Trainer Scenarios (PostgreSQL Integration)', () => {
  let closeDb: () => Promise<void>;
  let db: AppDatabase;
  let hqTenantId: string;
  let jktTenantId: string;
  let directorId: string;
  let financeMgrId: string;
  let cohortId: string;
  let trainerId: string;
  let generatedFeeId: string;
  let generatedAssignmentId: string;

  beforeAll(async () => {
    const container = createDatabase('pglite://memory');
    db = container.db;
    closeDb = container.close;
    await runSqlMigrations(container);
    await seedEnterpriseDatabase(db);

    const allTenants = await db.select().from(tenants);
    hqTenantId = allTenants.find((t) => t.slug === 'rti-hq')!.id;
    jktTenantId = allTenants.find((t) => t.slug === 'rti-jakarta')!.id;

    const allUsers = await db.select().from(users);
    directorId = allUsers.find((u) => u.email === 'director@rtiinstitute.id')!.id;
    financeMgrId = allUsers.find((u) => u.email === 'finance.mgr@rtiinstitute.id')!.id;

    const [cohort] = await db.select().from(cohorts).limit(1);
    cohortId = cohort!.id;

    const [trainer] = await db.select().from(trainers).limit(1);
    trainerId = trainer!.id;
  });

  afterAll(async () => {
    await closeDb();
  });

  it('rejects overlapping partner settlement and invalid collection precision', async () => {
    const [contract] = await db.select().from(partnerContracts).where(eq(partnerContracts.status,'active')).limit(1);
    expect(contract).toBeDefined();
    const [partner] = await db.select().from(partners).where(eq(partners.id,contract!.partnerId));
    const input = {partnerId:partner!.id,periodCode:'2098-12',eligibleCollectionAmount:1000000,studentCount:1,actorUserId:financeMgrId,actorRole:'national_finance_manager'};
    await expect(generatePartnerSettlement(db,{...input,eligibleCollectionAmount:1.001})).rejects.toMatchObject({code:'INVALID_COLLECTION_AMOUNT'});
    await expect(generatePartnerSettlement(db,input)).resolves.toBeTruthy();
    await expect(generatePartnerSettlement(db,input)).rejects.toMatchObject({code:'DUPLICATE_SETTLEMENT'});
  });

  it('prevents Trainer double-booking and preserves immutable Rate Card snapshot', async () => {
    const assignment = await assignTrainerToCohort(db, {
      tenantId: jktTenantId,
      cohortId,
      trainerId,
      role: 'lead_trainer',
      startAt: new Date('2026-12-10T09:00:00Z'),
      endAt: new Date('2026-12-10T17:00:00Z'),
      plannedHours: 8,
      actorUserId: directorId,
      actorRole: 'academy_director',
    });
    expect(assignment).toBeTruthy();

    // Overlapping slot must fail with TRAINER_DOUBLE_BOOKING
    await expect(
      assignTrainerToCohort(db, {
        tenantId: jktTenantId,
        cohortId,
        trainerId,
        role: 'lead_trainer',
        startAt: new Date('2026-12-10T13:00:00Z'),
        endAt: new Date('2026-12-10T18:00:00Z'),
        plannedHours: 5,
        actorUserId: directorId,
        actorRole: 'academy_director',
      })
    ).rejects.toThrow(/Double booking detected/);

    // Rejection must preserve maker/checker separation, tenant scope and immutable credits.
    const [pending] = await db.insert(trainerTimesheets).values({tenantId:jktTenantId,assignmentId:assignment!.id,trainerId,activityType:'mentoring',workDate:new Date('2026-12-10T00:00:00Z'),rawActualHours:'1.00',eligibleHours:'0.00',computedMandays:'0.0000',status:'submitted',submittedBy:directorId}).returning();
    const review = {tenantId:jktTenantId,timesheetId:pending!.id,userId:financeMgrId,role:'national_finance_manager'};
    await expect(rejectTrainerTimesheet(db,{...review,userId:directorId})).rejects.toMatchObject({code:'SELF_APPROVAL_BLOCKED'});
    await expect(rejectTrainerTimesheet(db,{...review,tenantId:hqTenantId})).rejects.toMatchObject({code:'TIMESHEET_NOT_REVIEWABLE'});
    expect((await rejectTrainerTimesheet(db,review)).status).toBe('rejected');
    await expect(rejectTrainerTimesheet(db,review)).rejects.toMatchObject({code:'TIMESHEET_NOT_REVIEWABLE'});

    // Update global rate card rate AFTER assignment — snapshot on assignment must remain unchanged!
    await db
      .update(trainerRateCards)
      .set({ baseRate: '9999999.00' })
      .where(eq(trainerRateCards.rateCardCode, 'RC-T4-LEAD-OF-MD'));

    // Submit & approve timesheet -> posts Trainer Credits
    const { timesheet, creditEntry } = await submitAndApproveTimesheet(db, {
      tenantId: jktTenantId,
      assignmentId: assignment!.id,
      activityType: 'teaching_delivery',
      workDate: new Date('2026-12-10T00:00:00Z'),
      rawActualHours: 8,
      eligibleHours: 8,
      approverUserId: directorId,
      approverRole: 'academy_director',
    });
    expect(timesheet.computedMandays).toBe('1.0000');
    expect(creditEntry?.approvedCredits).toBe('15.0000');

    // Immutable Credit Reversal
    const reversal = await reverseTrainerCreditEntry(db, {
      originalEntryId: creditEntry!.id,
      actorUserId: directorId,
      actorRole: 'academy_director',
      reason: 'Correction for test audit verification',
    });
    expect(reversal?.approvedCredits).toBe('-15.0000');

    // Explicit budget checking must reject a zero approved budget.
    const [budget] = await db.select().from(cohorts).where(eq(cohorts.id,cohortId));
    await db.update(cohorts).set({approvedBudgetAmount:'0.00'}).where(eq(cohorts.id,cohortId));
    await expect(generateTrainerFeeFromAssignment(db,{assignmentId:assignment!.id,actorUserId:directorId,actorRole:'academy_director',checkBudget:true})).rejects.toMatchObject({code:'BUDGET_OVERRUN'});
    await db.update(cohorts).set({approvedBudgetAmount:budget!.approvedBudgetAmount}).where(eq(cohorts.id,cohortId));

    // Generate Fee from Assignment -> uses original snapshot rate 3,500,000, NOT 9,999,999!
    const feeCalc = await generateTrainerFeeFromAssignment(db, {
      assignmentId: assignment!.id,
      actorUserId: directorId,
      actorRole: 'academy_director',
      reimbursementAmount: 200000,
    });
    generatedFeeId = feeCalc!.id;
    generatedAssignmentId = assignment!.id;
    expect(feeCalc?.approvedRate).toBe('3500000.00');
    expect(feeCalc?.baseFee).toBe('3500000.00');

    // Advance fee workflow through verification gates
    await transitionTrainerFeeStatus(db, {
      feeCalculationId: feeCalc!.id,
      targetStatus: 'academic_verified',
      actorUserId: financeMgrId,
      actorRole: 'national_finance_manager',
    });
    await transitionTrainerFeeStatus(db, {
      feeCalculationId: feeCalc!.id,
      targetStatus: 'timesheet_verified',
      actorUserId: financeMgrId,
      actorRole: 'national_finance_manager',
    });
    await transitionTrainerFeeStatus(db, {
      feeCalculationId: feeCalc!.id,
      targetStatus: 'finance_verified',
      actorUserId: financeMgrId,
      actorRole: 'national_finance_manager',
    });
    await transitionTrainerFeeStatus(db, {
      feeCalculationId: feeCalc!.id,
      targetStatus: 'approved',
      actorUserId: financeMgrId,
      actorRole: 'national_finance_manager',
    });

    // Partial payment + idempotency duplicate prevention + overpayment protection
    const pay1 = await recordTrainerPayment(db, {
      feeCalculationId: feeCalc!.id,
      idempotencyKey: `PAY-IDEM-1-${feeCalc!.id}`,
      amountPaid: 2000000,
      actorUserId: financeMgrId,
      actorRole: 'national_finance_manager',
    });
    const pay1Duplicate = await recordTrainerPayment(db, {
      feeCalculationId: feeCalc!.id,
      idempotencyKey: `PAY-IDEM-1-${feeCalc!.id}`,
      amountPaid: 2000000,
      actorUserId: financeMgrId,
      actorRole: 'national_finance_manager',
    });
    expect(pay1Duplicate?.id).toBe(pay1?.id);
    await expect(recordTrainerPayment(db, {
      feeCalculationId: feeCalc!.id, idempotencyKey: `PAY-IDEM-1-${feeCalc!.id}`,
      amountPaid: 1000000, actorUserId: financeMgrId, actorRole: 'national_finance_manager',
    })).rejects.toThrow(/Idempotency key already used/);
    await expect(generateTrainerFeeFromAssignment(db, { assignmentId:assignment!.id, actorUserId:directorId, actorRole:'academy_director' })).rejects.toThrow(/Active fee already exists/);

    await expect(
      recordTrainerPayment(db, {
        feeCalculationId: feeCalc!.id,
        idempotencyKey: `PAY-OVER-${feeCalc!.id}`,
        amountPaid: 99999999,
        actorUserId: financeMgrId,
        actorRole: 'national_finance_manager',
      })
    ).rejects.toThrow(/Overpayment prevented/);
  });

  it('blocks trainer with expired certifications from new assignments', async () => {
    const [expiredTrainer] = await db
      .insert(trainers)
      .values({
        tenantId: hqTenantId,
        trainerCode: 'TRN-EXP-99',
        fullName: 'Expired Cert Trainer',
        email: 'expired@rtiinstitute.id',
        engagementType: 'associate_trainer',
        grade: 'T4',
        authorizedPrograms: ['OF-I01'],
        status: 'active',
      })
      .returning();

    await db.insert(trainerCertifications).values({
      tenantId: hqTenantId,
      trainerId: expiredTrainer!.id,
      certificationName: 'Expired CEH',
      issuingBody: 'EC-Council',
      issuedDate: new Date('2020-01-01T00:00:00Z'),
      expiryDate: new Date('2023-01-01T00:00:00Z'),
      verificationStatus: 'verified',
    });

    await expect(
      assignTrainerToCohort(db, {
        tenantId: jktTenantId,
        cohortId,
        trainerId: expiredTrainer!.id,
        role: 'lead_trainer',
        startAt: new Date('2026-12-15T09:00:00Z'),
        endAt: new Date('2026-12-15T17:00:00Z'),
        plannedHours: 8,
        actorUserId: directorId,
        actorRole: 'academy_director',
      })
    ).rejects.toThrow(/expired/);
  });

  it('executes Lead -> Admission -> Enrollment -> Payment -> Graduation -> Public Certificate -> Refund Reversal', async () => {
    const lead = await registerLeadWithDedup(db, {
      tenantId: jktTenantId,
      fullName: 'Bima Sakti',
      email: 'bima.sakti@example.co.id',
      phone: '+62-813-1111-2222',
      leadType: 'corporate',
      interestedProgramCode: 'OF-I01',
    });
    expect(lead?.score).toBeGreaterThanOrEqual(65);

    // Duplicate email rejected
    await expect(
      registerLeadWithDedup(db, {
        tenantId: jktTenantId,
        fullName: 'Bima Duplicate',
        email: 'bima.sakti@example.co.id',
        phone: '+62-813-9999-0000',
      })
    ).rejects.toThrow(/Duplicate lead/);

    const [admission] = await db
      .insert(admissionApplications)
      .values({
        tenantId: jktTenantId,
        applicationNumber: 'ADM-E2E-100',
        leadId: lead!.id,
        applicantName: 'Bima Sakti',
        applicantEmail: 'bima.sakti@example.co.id',
        applicantPhone: '+62-813-1111-2222',
        programCode: 'OF-I01',
        placementTestScore: '88.00',
        documentsVerified: 'verified',
        status: 'approved',
      })
      .returning();

    // The seeded cohort is in progress, so new admission must be rejected.
    await expect(convertAdmissionToEnrollment(db, {
      admissionId: admission!.id, cohortId, discountAmount: 500000,
      actorUserId: directorId, actorRole: 'academy_director',
    })).rejects.toMatchObject({ code: 'COHORT_NOT_OPEN' });

    // Separate open cohort for this disposable enrollment lifecycle; do not
    // reopen the existing cohort or weaken the business eligibility policy.
    const [seeded] = await db.select().from(cohorts).where(eq(cohorts.id, cohortId));
    expect(seeded?.status).toBe('in_progress');
    const [openCohort] = await db.insert(cohorts).values({
      tenantId: jktTenantId,
      cohortCode: 'COH-JKT-OFI01-CI-OPEN',
      name: 'Isolated CI enrollment cohort',
      programId: seeded!.programId,
      curriculumVersion: seeded!.curriculumVersion,
      regionalOfficeId: seeded!.regionalOfficeId,
      startDate: new Date('2027-02-01T09:00:00Z'),
      endDate: new Date('2027-04-30T17:00:00Z'),
      minEnrollment: 1, maxCapacity: 25,
      deliveryMethod: seeded!.deliveryMethod,
      approvedBudgetAmount: seeded!.approvedBudgetAmount,
      status: 'open', approvedBy: directorId,
    }).returning();
    const { student, enrollment, invoice } = await convertAdmissionToEnrollment(db, {
      admissionId: admission!.id,
      cohortId: openCohort!.id,
      discountAmount: 500000,
      actorUserId: directorId,
      actorRole: 'academy_director',
    });
    expect(enrollment.status).toBe('pending_payment');

    // Invalid monetary values must never mutate the invoice or ledger.
    for (const amount of [0, -1, 0.001, Infinity, NaN]) {
      await expect(recordTuitionPaymentAndActivateEnrollment(db, {invoiceId: invoice!.id, amount, idempotencyKey: `INVALID-${String(amount)}`, actorUserId: financeMgrId, actorRole: 'national_finance_manager'})).rejects.toThrow(/Payment must be positive/);
    }
    // Receipt reuse with another idempotency key must not increase a partial invoice balance.
    const receipt='E2E-RECEIPT-'+invoice!.id;
    const part={invoiceId:invoice!.id,amount:1,idempotencyKey:'E2E-PART-'+invoice!.id,externalReference:receipt,actorUserId:financeMgrId,actorRole:'national_finance_manager'};
    const first=await recordTuitionPaymentAndActivateEnrollment(db,part);
    expect(first.deduplicated).toBe(false);
    expect((await recordTuitionPaymentAndActivateEnrollment(db,{...part,externalReference:' '+receipt+' '})).deduplicated).toBe(true);
    await expect(recordTuitionPaymentAndActivateEnrollment(db,{...part,idempotencyKey:'E2E-OTHER-'+invoice!.id})).rejects.toMatchObject({code:'DUPLICATE_PAYMENT_REFERENCE'});
    const [partial]=await db.select().from(invoices).where(eq(invoices.id,invoice!.id));
    expect(partial?.paidAmount).toBe('1.00');
    expect(partial?.invoiceStatus).toBe('partially_paid');
    // Pay invoice -> activates enrollment + creates balanced journal
    const payRes = await recordTuitionPaymentAndActivateEnrollment(db, {
      invoiceId: invoice!.id,
      amount: Number(invoice!.totalAmount)-1,
      idempotencyKey: `E2E-TUITION-${invoice!.id}`,
      actorUserId: financeMgrId,
      actorRole: 'national_finance_manager',
    });
    expect(payRes.deduplicated).toBe(false);

    const [activeEnr] = await db
      .select()
      .from(enrollments)
      .where(eq(enrollments.id, enrollment.id));
    expect(activeEnr?.status).toBe('active');
    expect(activeEnr?.paymentStatus).toBe('paid');

    // Record attendance, final score, and evidence-backed Competency Passport
    await db
      .update(enrollments)
      .set({ attendancePct: '95.00', finalScore: '91.00' })
      .where(eq(enrollments.id, enrollment.id));

    // A legacy passport from a different cohort must not authorize graduation.
    const [assess] = await db.select().from(assessments).where(eq(assessments.cohortId,cohortId)).limit(1);
    await db.insert(assessmentResults).values({
      tenantId: jktTenantId,
      assessmentId: assess!.id,
      studentId: student.id,
      score: '91.00',
      passed: true,
      gradedBy: directorId,
    });
    await db.insert(competencyPassports).values({
      tenantId: jktTenantId,
      studentId: student.id,
      competencyCode: 'OF-I01-CAPSTONE',
      competencyName: 'Enterprise Penetration Testing Capstone',
      verifiedByAssessmentId: assess!.id,
      evidenceSummary: 'Passed practical pentest assessment (91/100)',
      verifiedBy: directorId,
    });

    await expect(issueGraduationCertificate(db,{enrollmentId:enrollment.id,actorUserId:directorId,actorRole:'academy_director'})).rejects.toMatchObject({code:'COMPETENCY_PASSPORT_MISSING'});
    const [stillActive]=await db.select().from(enrollments).where(eq(enrollments.id,enrollment.id));
    expect(stillActive?.status).toBe('active');

    // Disposable integration fixture representing an independently published,
    // completed capstone with matching graded submission and result evidence.
    const [capstone]=await db.insert(assessments).values({
      tenantId:jktTenantId,cohortId:openCohort!.id,title:'CI same-cohort capstone',
      assessmentType:'capstone',maxScore:'100',passingScore:'75',rubric:{prompt:'CI evidence fixture'},
      scheduledAt:new Date('2027-03-01T09:00:00Z'),closesAt:new Date('2027-03-01T10:00:00Z'),
      publicationStatus:'published',authoredBy:financeMgrId,publishedBy:directorId,
    }).returning();
    const [submission]=await db.insert(assessmentSubmissions).values({
      tenantId:jktTenantId,assessmentId:capstone!.id,studentId:student.id,responseText:'Disposable capstone submission',status:'graded',
    }).returning();
    await db.insert(assessmentResults).values({
      tenantId:jktTenantId,assessmentId:capstone!.id,studentId:student.id,score:'91.00',passed:true,
      gradedBy:directorId,evidenceUri:'cams-submission:'+submission!.id,
    });
    await db.insert(competencyPassports).values({
      tenantId:jktTenantId,studentId:student.id,competencyCode:'CAPSTONE-'+capstone!.id,
      competencyName:'CI same-cohort capstone',verifiedByAssessmentId:capstone!.id,
      evidenceSummary:'Disposable passing capstone evidence',verifiedBy:directorId,
    });
    const grad = await issueGraduationCertificate(db, {
      enrollmentId: enrollment.id,
      actorUserId: directorId,
      actorRole: 'academy_director',
    });
    expect(grad.gradRecord?.capstonePassed).toBe(true);
    expect(grad.certificate?.issuerType).toBe('rti_internal');
    await expect(issueGraduationCertificate(db,{enrollmentId:enrollment.id,actorUserId:directorId,actorRole:'academy_director'})).rejects.toMatchObject({code:'GRADUATION_ALREADY_ISSUED'});

    const verified = await verifyCertificatePublic(db, grad.certificate!.verificationCode);
    expect(verified?.status).toBe('valid');
    expect(verified?.recipientName).toBe('Bima Sakti');

    // Refund & Journal Reversal (maker-checker enforced)
    const refund = await processStudentRefund(db, {
      invoiceId: invoice!.id,
      refundAmount: 1000000,
      reason: 'Partial scholarship adjustment post-payment',
      requestedBy: directorId,
      approvedBy: financeMgrId,
      actorRole: 'national_finance_manager',
    });
    expect(refund?.status).toBe('processed');

    const journals = await db.select().from(journalEntries);
    for (const j of journals) {
      expect(j.totalDebit).toBe(j.totalCredit);
    }
  });

  it('provisions isolated Cyber Lab session with quota limit & emergency shutdown', async () => {
    const [tpl] = await db.select().from(labTemplates).limit(1);
    const [enr] = await db.select().from(enrollments).where(eq(enrollments.enrollmentCode,'ENR-2026-0001'));
    await expect(provisionLabSession(db,{tenantId:hqTenantId,templateId:tpl!.id,studentId:enr!.studentId,cohortId:enr!.cohortId,durationMinutes:60,actorUserId:directorId,actorRole:'lab_administrator'})).rejects.toMatchObject({code:'STUDENT_REQUIRED'});

    const lab1 = await provisionLabSession(db, {
      tenantId: jktTenantId,
      templateId: tpl!.id,
      studentId: enr!.studentId,
      cohortId: enr!.cohortId,
      durationMinutes: 60,
      actorUserId: directorId,
      actorRole: 'lab_administrator',
    });
    expect(lab1.ephemeralAccessToken).toMatch(/^rtilab_/);
    expect(lab1.session?.egressPolicy).toBe('vlan_isolated_no_egress');

    const shutdown = await emergencyShutdownLabSession(db, {
      sessionId: lab1.session!.id,
      reason: 'Suspicious lateral egress attempt detected',
      actorUserId: directorId,
      actorRole: 'security_administrator',
    });
    expect(shutdown?.status).toBe('emergency_shutdown');
  });

  it('prevents trainer fee generation when cohort budget is exceeded', async () => {
    const [fee] = await db.select().from(trainerFeeCalculations).where(eq(trainerFeeCalculations.id,generatedFeeId));
    expect(fee).toBeTruthy();

    await db
      .update(cohorts)
      .set({ approvedBudgetAmount: '1000.00' })
      .where(eq(cohorts.id, cohortId));

    // Test fixture only: isolate budget guard from active-fee duplicate guard.
    await db.update(trainerFeeCalculations).set({status:'rejected'}).where(eq(trainerFeeCalculations.id,generatedFeeId));

    await expect(
      generateTrainerFeeFromAssignment(db, {
        assignmentId: generatedAssignmentId,
        actorUserId: directorId,
        actorRole: 'academy_director',
        checkBudget: true,
      })
    ).rejects.toThrow(/Budget overrun blocked/);
  });
});
