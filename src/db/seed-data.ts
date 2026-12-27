import { count } from 'drizzle-orm';
import type { AppDatabase } from './client';
import {
  organizations,
  tenants,
  partners,
  partnerContracts,
  regionalOffices,
  costCenters,
  users,
  roles,
  permissions,
  rolePermissions,
  tenantMemberships,
  featureFlags,
  specializations,
  competencyLevels,
  programs,
  curriculumVersions,
  learningModules,
  campaigns,
  leads,
  commissionRules,
  admissionApplications,
  students,
  cohorts,
  enrollments,
  classSessions,
  trainers,
  trainerCertifications,
  trainerRateCards,
  trainerAssignments,
  trainerTimesheets,
  trainerCreditLedger,
  trainerFeeCalculations,
  labTemplates,
  assessments,
  assessmentResults,
  competencyPassports,
  invoices,
  payments,
  chartOfAccounts,
  accountingPeriods,
  employers,
  jobVacancies,
  qualityFindings,
} from './schema';
import { hashPassword, generateTotpSecret } from '@/lib/security/auth';
import { recordAuditEvent } from '@/lib/security/audit';

import { ROLE_DEFINITIONS, PERMISSION_DEFINITIONS, rolePermMap } from './rbac-catalog';
export { ROLE_DEFINITIONS, PERMISSION_DEFINITIONS } from './rbac-catalog';

export async function seedEnterpriseDatabase(db: AppDatabase): Promise<{ seeded: boolean }> {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seed is prohibited in production.');
  const existingOrgs = await db.select({ value: count() }).from(organizations);
  if ((existingOrgs[0]?.value ?? 0) > 0) {
    return { seeded: false };
  }

  // 1. Organizations & Multi-Tenants (HQ + 2 Regional Partners)
  const [hqOrg] = await db
    .insert(organizations)
    .values({
      code: 'RTI-HQ',
      name: 'RTI Institute Headquarters',
      legalName: 'PT RTI Institute Teknologi Keamanan Siber',
      orgType: 'headquarters',
      country: 'Indonesia',
      province: 'DKI Jakarta',
      city: 'Jakarta Selatan',
      address: 'Jl. Jend. Sudirman Kav. 52-53, SCBD, Jakarta Selatan',
      status: 'active',
    })
    .returning();

  const [jktOrg] = await db
    .insert(organizations)
    .values({
      code: 'RTI-REG-JKT',
      name: 'RTI CyberAcademy Jakarta',
      legalName: 'PT Siber Akademi Nusantara Jakarta',
      orgType: 'regional_partner',
      parentId: hqOrg!.id,
      country: 'Indonesia',
      province: 'DKI Jakarta',
      city: 'Jakarta Pusat',
      address: 'Jl. MH Thamrin No. 28, Jakarta Pusat',
      status: 'active',
    })
    .returning();

  const [sbyOrg] = await db
    .insert(organizations)
    .values({
      code: 'RTI-REG-SBY',
      name: 'RTI CyberAcademy Surabaya',
      legalName: 'PT Pertahanan Digital Jawa Timur',
      orgType: 'regional_partner',
      parentId: hqOrg!.id,
      country: 'Indonesia',
      province: 'Jawa Timur',
      city: 'Surabaya',
      address: 'Jl. Basuki Rahmat No. 105, Surabaya',
      status: 'active',
    })
    .returning();

  const [hqTenant] = await db
    .insert(tenants)
    .values({
      organizationId: hqOrg!.id,
      slug: 'rti-hq',
      name: 'RTI Institute National HQ',
      isHeadquarters: true,
      regionCode: 'NAT',
      status: 'active',
    })
    .returning();

  const [jktTenant] = await db
    .insert(tenants)
    .values({
      organizationId: jktOrg!.id,
      slug: 'rti-jakarta',
      name: 'RTI Partner Jakarta',
      isHeadquarters: false,
      regionCode: 'JKT',
      status: 'active',
    })
    .returning();

  const [sbyTenant] = await db
    .insert(tenants)
    .values({
      organizationId: sbyOrg!.id,
      slug: 'rti-surabaya',
      name: 'RTI Partner Surabaya',
      isHeadquarters: false,
      regionCode: 'SBY',
      status: 'active',
    })
    .returning();

  // 2. Partners, Contracts & Regional Offices
  const [jktPartner] = await db
    .insert(partners)
    .values({
      tenantId: jktTenant!.id,
      partnerCode: 'PRT-JKT-01',
      legalEntityName: 'PT Siber Akademi Nusantara Jakarta',
      brandName: 'RTI Academy Jakarta Flagship',
      classifications: ['academic_delivery_partner', 'regional_representative', 'sales_partner'],
      regionalTerritory: 'Jabodetabek & Banten',
      authorizedServices: ['sales', 'classroom_delivery', 'corporate_training'],
      salesTargetAmount: '2500000000.00',
      operationalCapacity: 120,
      complianceStatus: 'compliant',
      onboardingStatus: 'active',
      scorecardRating: '4.85',
      contactName: 'Budi Santoso',
      contactEmail: 'budi@jakarta.rtiacademy.id',
      contactPhone: '+62-21-5550101',
    })
    .returning();

  const [sbyPartner] = await db
    .insert(partners)
    .values({
      tenantId: sbyTenant!.id,
      partnerCode: 'PRT-SBY-01',
      legalEntityName: 'PT Pertahanan Digital Jawa Timur',
      brandName: 'RTI Academy Surabaya Center',
      classifications: ['academic_delivery_partner', 'university_partner'],
      regionalTerritory: 'Jawa Timur & Bali',
      authorizedServices: ['sales', 'classroom_delivery'],
      salesTargetAmount: '1500000000.00',
      operationalCapacity: 80,
      complianceStatus: 'compliant',
      onboardingStatus: 'active',
      scorecardRating: '4.70',
      contactName: 'Rina Kusuma',
      contactEmail: 'rina@surabaya.rtiacademy.id',
      contactPhone: '+62-31-5550202',
    })
    .returning();

  await db.insert(partnerContracts).values([
    {
      tenantId: jktTenant!.id,
      partnerId: jktPartner!.id,
      contractNumber: 'CTR-RTI-JKT-2026-01',
      effectiveDate: new Date('2026-01-01T00:00:00Z'),
      expiryDate: new Date('2027-12-31T23:59:59Z'),
      revenueShareScheme: 'eligible_net_collection_pct',
      revenueShareRate: '22.5000',
      collectionMode: 'centralized',
      status: 'active',
      termsSummary: '22.5% of eligible net tuition collection for Jabodetabek delivery.',
    },
    {
      tenantId: sbyTenant!.id,
      partnerId: sbyPartner!.id,
      contractNumber: 'CTR-RTI-SBY-2026-01',
      effectiveDate: new Date('2026-01-01T00:00:00Z'),
      expiryDate: new Date('2027-12-31T23:59:59Z'),
      revenueShareScheme: 'gross_pct',
      revenueShareRate: '20.0000',
      collectionMode: 'centralized',
      status: 'active',
      termsSummary: '20.0% of gross tuition revenue for Jawa Timur academic delivery.',
    },
  ]);

  const [jktOffice] = await db
    .insert(regionalOffices)
    .values({
      tenantId: jktTenant!.id,
      partnerId: jktPartner!.id,
      officeCode: 'OFF-JKT-01',
      name: 'Jakarta Thamrin Cyber Campus',
      province: 'DKI Jakarta',
      city: 'Jakarta Pusat',
      address: 'Jl. MH Thamrin No. 28, Lantai 12',
      classroomCapacity: 35,
      labSeatsCapacity: 30,
      annualBudget: '1200000000.00',
      regionalSalesTarget: '2500000000.00',
      status: 'active',
    })
    .returning();

  await db.insert(regionalOffices).values({
    tenantId: sbyTenant!.id,
    partnerId: sbyPartner!.id,
    officeCode: 'OFF-SBY-01',
    name: 'Surabaya Basuki Rahmat Campus',
    province: 'Jawa Timur',
    city: 'Surabaya',
    address: 'Jl. Basuki Rahmat No. 105, Lantai 5',
    classroomCapacity: 25,
    labSeatsCapacity: 24,
    annualBudget: '800000000.00',
    regionalSalesTarget: '1500000000.00',
    status: 'active',
  });

  const [hqCostCenter] = await db
    .insert(costCenters)
    .values({
      tenantId: hqTenant!.id,
      code: 'CC-NAT-ACAD',
      name: 'National Academy Operations',
      status: 'active',
    })
    .returning();

  // 3. Roles & Permissions (31 Enterprise Roles)
  const insertedRoles = await db
    .insert(roles)
    .values(
      ROLE_DEFINITIONS.map((r) => ({
        code: r.code,
        name: r.name,
        portalKey: r.portalKey,
        isPrivileged: r.isPrivileged,
        canApproveFinance: r.canApproveFinance,
        approvalAuthorityLimit: r.limit,
        description: `Enterprise RBAC role: ${r.name}`,
      }))
    )
    .returning();

  const insertedPerms = await db
    .insert(permissions)
    .values(
      PERMISSION_DEFINITIONS.map((p) => ({
        code: p.code,
        moduleCode: p.moduleCode,
        action: p.action,
        description: `${p.moduleCode} ${p.action}`,
      }))
    )
    .returning();

  const roleByCode = new Map(insertedRoles.map((r) => [r.code, r]));
  const permByCode = new Map(insertedPerms.map((p) => [p.code, p]));



  const rpValues: Array<{ roleId: string; permissionId: string }> = [];
  for (const [roleCode, permCodes] of Object.entries(rolePermMap)) {
    const r = roleByCode.get(roleCode);
    if (!r) continue;
    for (const pCode of permCodes) {
      const p = permByCode.get(pCode);
      if (p) rpValues.push({ roleId: r.id, permissionId: p.id });
    }
  }
  if (rpValues.length > 0) {
    await db.insert(rolePermissions).values(rpValues);
  }

  // 4. Demo / Seed Users (all share strong demo password `RtiCyber#2026!`)
  const defaultPasswordHash = await hashPassword('RtiCyber#2026!');
  const mfaDirectorSecret = generateTotpSecret('director@rtiinstitute.id').secret;
  const mfaAdminSecret = generateTotpSecret('superadmin@rtiinstitute.id').secret;

  const userSeeds = [
    {
      email: 'director@rtiinstitute.id',
      fullName: 'Dr. Hendra Wijaya (Academy Director)',
      tenantId: hqTenant!.id,
      roleCode: 'academy_director',
      mfaEnabled: true,
      mfaSecret: mfaDirectorSecret,
    },
    {
      email: 'finance.mgr@rtiinstitute.id',
      fullName: 'Siti Rahmawati (National Finance Manager)',
      tenantId: hqTenant!.id,
      roleCode: 'national_finance_manager',
      mfaEnabled: false,
      mfaSecret: null,
    },
    {
      email: 'faculty.mgr@rtiinstitute.id',
      fullName: 'Arif Pratama (Faculty Manager)',
      tenantId: hqTenant!.id,
      roleCode: 'faculty_manager',
      mfaEnabled: false,
      mfaSecret: null,
    },
    {
      email: 'academic.mgr@rtiinstitute.id',
      fullName: 'Dewi Lestari (National Academic Manager)',
      tenantId: hqTenant!.id,
      roleCode: 'national_academic_manager',
      mfaEnabled: false,
      mfaSecret: null,
    },
    {
      email: 'superadmin@rtiinstitute.id',
      fullName: 'Rizky SysAdmin (Technical Super Admin)',
      tenantId: hqTenant!.id,
      roleCode: 'super_admin',
      mfaEnabled: true,
      mfaSecret: mfaAdminSecret,
    },
    {
      email: 'trainer.lead@rtiinstitute.id',
      fullName: 'Dimas Nugroho, OSCP (Lead Trainer)',
      tenantId: hqTenant!.id,
      roleCode: 'lead_trainer',
      mfaEnabled: false,
      mfaSecret: null,
    },
    {
      email: 'partner.jkt@rtiinstitute.id',
      fullName: 'Budi Santoso (Jakarta Partner Admin)',
      tenantId: jktTenant!.id,
      roleCode: 'partner_administrator',
      mfaEnabled: false,
      mfaSecret: null,
    },
    {
      email: 'partner.sby@rtiinstitute.id',
      fullName: 'Rina Kusuma (Surabaya Partner Admin)',
      tenantId: sbyTenant!.id,
      roleCode: 'partner_administrator',
      mfaEnabled: false,
      mfaSecret: null,
    },
    {
      email: 'student.demo@rtiinstitute.id',
      fullName: 'Nadia Putri (Student)',
      tenantId: jktTenant!.id,
      roleCode: 'student',
      mfaEnabled: false,
      mfaSecret: null,
    },
    {
      email: 'lab.admin@rtiinstitute.id',
      fullName: 'Fajar Mahendra (Cyber Lab Admin)',
      tenantId: hqTenant!.id,
      roleCode: 'lab_administrator',
      mfaEnabled: false,
      mfaSecret: null,
    },
  ];

  const createdUsers = new Map<string, string>();
  for (const u of userSeeds) {
    const [inserted] = await db
      .insert(users)
      .values({
        email: u.email,
        fullName: u.fullName,
        passwordHash: defaultPasswordHash,
        isActive: true,
        mfaEnabled: u.mfaEnabled,
        mfaSecret: u.mfaSecret,
        defaultTenantId: u.tenantId,
      })
      .returning();
    createdUsers.set(u.email, inserted!.id);

    const roleObj = roleByCode.get(u.roleCode)!;
    await db.insert(tenantMemberships).values({
      userId: inserted!.id,
      tenantId: u.tenantId,
      roleId: roleObj.id,
      isActive: true,
    });
  }

  const directorId = createdUsers.get('director@rtiinstitute.id')!;
  const trainerUserId = createdUsers.get('trainer.lead@rtiinstitute.id')!;
  const studentUserId = createdUsers.get('student.demo@rtiinstitute.id')!;

  // 5. Feature Flags (External integrations safely disabled by default)
  await db.insert(featureFlags).values([
    { flagKey: 'FEATURE_TRAINLIVE_INTEGRATION', name: 'TrainLive Interactive Adapter', isEnabled: false, moduleCode: 'M20' },
    { flagKey: 'FEATURE_RTICORE_FINANCE_SYNC', name: 'RTICore Finance Outbox Dispatch', isEnabled: false, moduleCode: 'M28' },
    { flagKey: 'FEATURE_PAYMENT_GATEWAY', name: 'Hosted Payment Gateway', isEnabled: false, moduleCode: 'M25' },
    { flagKey: 'FEATURE_WHATSAPP_BUSINESS_API', name: 'WhatsApp Business Notifications', isEnabled: false, moduleCode: 'M35' },
    { flagKey: 'FEATURE_CYBER_LAB_REMOTE_PROVISIONER', name: 'Remote Hypervisor Provisioner', isEnabled: false, moduleCode: 'M21' },
    { flagKey: 'FEATURE_AI_ORCHESTRATION', name: 'AI Advisory Assistant (Human-in-the-Loop)', isEnabled: false, moduleCode: 'M34' },
  ]);

  // 6. Academic Program Architecture (Common Foundation + OF, DF, GV x Basic, Intermediate, Advanced)
  const specRows = await db
    .insert(specializations)
    .values([
      { code: 'CF', name: 'Common Cybersecurity Foundation', description: 'Networking, OS, scripting, security principles, ethics & reporting.', displayOrder: 1 },
      { code: 'OF', name: 'Offensive Security', description: 'Authorized ethical hacking, penetration testing & red team assessments.', displayOrder: 2 },
      { code: 'DF', name: 'Defensive Security', description: 'Cyber defense, SOC analyst operations, incident response, threat hunting & DFIR.', displayOrder: 3 },
      { code: 'GV', name: 'IT Governance', description: 'IT governance, risk, audit, compliance & enterprise cyber risk management.', displayOrder: 4 },
    ])
    .returning();
  const specByCode = new Map(specRows.map((s) => [s.code, s]));

  const levelRows = await db
    .insert(competencyLevels)
    .values([
      { code: 'FOUNDATION', name: 'Foundation', rankOrder: 1 },
      { code: 'BASIC', name: 'Basic', rankOrder: 2 },
      { code: 'INTERMEDIATE', name: 'Intermediate', rankOrder: 3 },
      { code: 'ADVANCED', name: 'Advanced', rankOrder: 4 },
    ])
    .returning();
  const levelByCode = new Map(levelRows.map((l) => [l.code, l]));

  const programSeeds = [
    {
      code: 'CF-001',
      name: 'Common Cybersecurity Foundation',
      spec: 'CF',
      level: 'FOUNDATION',
      weeks: 6,
      credits: '4.00',
      theory: 36,
      practical: 36,
      assess: 8,
      tuition: '6500000.00',
      summary: 'Computer, networking, Linux/Windows, Python/Bash scripting, security ethics & reporting.',
    },
    {
      code: 'OF-B01',
      name: 'Ethical Hacking Fundamentals',
      spec: 'OF',
      level: 'BASIC',
      weeks: 8,
      credits: '6.00',
      theory: 40,
      practical: 60,
      assess: 12,
      tuition: '9500000.00',
      summary: 'Authorized reconnaissance, vulnerability scanning, web/network exploitation fundamentals.',
    },
    {
      code: 'OF-I01',
      name: 'Penetration Testing Specialist',
      spec: 'OF',
      level: 'INTERMEDIATE',
      weeks: 12,
      credits: '10.00',
      theory: 56,
      practical: 104,
      assess: 16,
      tuition: '16500000.00',
      summary: 'End-to-end web, API, Active Directory, and network penetration testing in isolated ranges.',
    },
    {
      code: 'OF-A01',
      name: 'Advanced Offensive Security & Authorized Red Team Assessment',
      spec: 'OF',
      level: 'ADVANCED',
      weeks: 14,
      credits: '12.00',
      theory: 48,
      practical: 132,
      assess: 20,
      tuition: '24000000.00',
      summary: 'Adversary emulation, evasion mechanics, red team OPSEC, and executive reporting.',
    },
    {
      code: 'DF-B01',
      name: 'Cyber Defense Fundamentals',
      spec: 'DF',
      level: 'BASIC',
      weeks: 8,
      credits: '6.00',
      theory: 40,
      practical: 60,
      assess: 12,
      tuition: '9500000.00',
      summary: 'Hardening, log analysis, firewall/IDS fundamentals, and defensive monitoring.',
    },
    {
      code: 'DF-I01',
      name: 'SOC Analyst & Incident Response',
      spec: 'DF',
      level: 'INTERMEDIATE',
      weeks: 12,
      credits: '10.00',
      theory: 56,
      practical: 104,
      assess: 16,
      tuition: '16500000.00',
      summary: 'SIEM correlation, alert triage, containment playbooks, and live SOC simulations.',
    },
    {
      code: 'DF-A01',
      name: 'Advanced Cyber Defense, Threat Hunting & DFIR',
      spec: 'DF',
      level: 'ADVANCED',
      weeks: 14,
      credits: '12.00',
      theory: 48,
      practical: 132,
      assess: 20,
      tuition: '24000000.00',
      summary: 'Proactive threat hunting, memory/disk forensics, malware triage, and crisis DFIR.',
    },
    {
      code: 'GV-B01',
      name: 'IT Governance Fundamentals',
      spec: 'GV',
      level: 'BASIC',
      weeks: 6,
      credits: '5.00',
      theory: 48,
      practical: 32,
      assess: 10,
      tuition: '8500000.00',
      summary: 'COBIT, ISO/IEC 27001 foundations, control design, and security policy architecture.',
    },
    {
      code: 'GV-I01',
      name: 'IT Risk, Audit & Compliance',
      spec: 'GV',
      level: 'INTERMEDIATE',
      weeks: 10,
      credits: '8.00',
      theory: 60,
      practical: 60,
      assess: 16,
      tuition: '14500000.00',
      summary: 'Quantitative/qualitative risk assessment, internal IT audit, and UU PDP/GDPR compliance.',
    },
    {
      code: 'GV-A01',
      name: 'Cyber Governance & Risk Management Professional',
      spec: 'GV',
      level: 'ADVANCED',
      weeks: 12,
      credits: '10.00',
      theory: 64,
      practical: 76,
      assess: 20,
      tuition: '21000000.00',
      summary: 'Enterprise CISO governance, board reporting, third-party cyber risk, and resilience.',
    },
  ];

  const insertedPrograms = await db
    .insert(programs)
    .values(
      programSeeds.map((p) => ({
        code: p.code,
        name: p.name,
        specializationId: specByCode.get(p.spec)!.id,
        competencyLevelId: levelByCode.get(p.level)!.id,
        currentVersion: '1.0.0',
        summary: p.summary,
        prerequisites: p.level === 'FOUNDATION' ? [] : ['CF-001'],
        learningObjectives: [`Master ${p.name} competencies`, 'Complete isolated lab practicals'],
        requiredCompetencies: [`${p.code}-CORE`, `${p.code}-CAPSTONE`],
        durationWeeks: p.weeks,
        academicCredits: p.credits,
        theoryHours: p.theory,
        practicalHours: p.practical,
        assessmentHours: p.assess,
        tuitionFee: p.tuition,
        approvedBy: directorId,
        approvedAt: new Date(),
      }))
    )
    .returning();
  const progByCode = new Map(insertedPrograms.map((p) => [p.code, p]));

  const ofI01 = progByCode.get('OF-I01')!;
  await db.insert(curriculumVersions).values({
    programId: ofI01.id,
    version: '1.0.0',
    syllabusSummary: 'Version 1.0.0 approved by National Academic Board.',
    modules: [
      { code: 'MOD-01', title: 'Authorized Rules of Engagement & Recon', theoryHours: 8, practicalHours: 16 },
      { code: 'MOD-02', title: 'Web & API Exploitation', theoryHours: 16, practicalHours: 32 },
      { code: 'MOD-03', title: 'Active Directory Attack Paths', theoryHours: 16, practicalHours: 36 },
      { code: 'MOD-04', title: 'Penetration Test Reporting & Capstone', theoryHours: 16, practicalHours: 20 },
    ],
    status: 'approved',
    approvedBy: directorId,
    approvedAt: new Date(),
  });

  const [mod1] = await db
    .insert(learningModules)
    .values({
      programId: ofI01.id,
      moduleCode: 'OF-I01-M1',
      title: 'Authorized Rules of Engagement & Reconnaissance',
      sequenceOrder: 1,
      contentType: 'lesson',
      estimatedMinutes: 120,
      contentBody: 'Scope verification, authorization letters, passive & active enumeration in isolated lab ranges.',
    })
    .returning();

  await db.insert(learningModules).values({
    programId: ofI01.id,
    moduleCode: 'OF-I01-M2',
    title: 'Web & API Security Testing Lab',
    sequenceOrder: 2,
    prerequisiteModuleId: mod1!.id,
    contentType: 'lab',
    estimatedMinutes: 180,
    contentBody: 'OWASP Top 10 & API Security Top 10 exploitation against authorized target containers.',
  });

  // 7. Cohort, Students, CRM & Admissions
  const [cohort1] = await db
    .insert(cohorts)
    .values({
      tenantId: jktTenant!.id,
      cohortCode: 'COH-JKT-OFI01-2026-B1',
      name: 'Jakarta Penetration Testing Specialist — Batch 1',
      programId: ofI01.id,
      curriculumVersion: '1.0.0',
      regionalOfficeId: jktOffice!.id,
      startDate: new Date('2026-11-01T09:00:00Z'),
      endDate: new Date('2027-01-31T17:00:00Z'),
      minEnrollment: 10,
      maxCapacity: 25,
      deliveryMethod: 'hybrid',
      approvedBudgetAmount: '180000000.00',
      status: 'in_progress',
      approvedBy: directorId,
    })
    .returning();

  const [campaign1] = await db
    .insert(campaigns)
    .values({
      tenantId: jktTenant!.id,
      code: 'CMP-2026-Q4-OFF',
      name: 'Q4 National Cyber Career Switcher Campaign',
      channel: 'digital',
      utmSource: 'linkedin',
      utmMedium: 'paid_social',
      utmCampaign: 'cyber_pentest_b1',
      budgetAmount: '45000000.00',
      spentAmount: '21500000.00',
      status: 'active',
    })
    .returning();

  const [lead1] = await db
    .insert(leads)
    .values({
      tenantId: jktTenant!.id,
      leadCode: 'LD-2026-0001',
      fullName: 'Nadia Putri',
      email: 'student.demo@rtiinstitute.id',
      phone: '+62-812-3456-7890',
      leadType: 'individual',
      interestedProgramCode: 'OF-I01',
      source: 'digital_campaign',
      campaignId: campaign1!.id,
      score: 85,
      stage: 'converted',
    })
    .returning();

  await db.insert(commissionRules).values({
    tenantId: hqTenant!.id,
    ruleCode: 'COMM-STD-2026',
    name: 'Standard Individual Enrollment Sales Commission (5%)',
    commissionType: 'percentage',
    rate: '5.0000',
    effectiveDate: new Date('2026-01-01T00:00:00Z'),
  });

  const [adm1] = await db
    .insert(admissionApplications)
    .values({
      tenantId: jktTenant!.id,
      applicationNumber: 'ADM-2026-0001',
      leadId: lead1!.id,
      applicantName: 'Nadia Putri',
      applicantEmail: 'student.demo@rtiinstitute.id',
      applicantPhone: '+62-812-3456-7890',
      programCode: 'OF-I01',
      educationBackground: 'S1 Teknik Informatika',
      priorExperienceYears: 2,
      placementTestScore: '86.50',
      documentsVerified: 'verified',
      status: 'enrolled',
      reviewedBy: directorId,
      reviewedAt: new Date(),
    })
    .returning();

  const [student1] = await db
    .insert(students)
    .values({
      tenantId: jktTenant!.id,
      userId: studentUserId,
      studentNumber: 'STU-2026-10001',
      fullName: 'Nadia Putri',
      email: 'student.demo@rtiinstitute.id',
      phone: '+62-812-3456-7890',
      academicStatus: 'active',
      employerConsentGranted: true,
    })
    .returning();

  const [enr1] = await db
    .insert(enrollments)
    .values({
      tenantId: jktTenant!.id,
      enrollmentCode: 'ENR-2026-0001',
      studentId: student1!.id,
      cohortId: cohort1!.id,
      programId: ofI01.id,
      admissionApplicationId: adm1!.id,
      contractedTuition: '16500000.00',
      discountAmount: '1500000.00',
      netTuition: '15000000.00',
      paymentStatus: 'paid',
      status: 'active',
      attendancePct: '92.00',
      finalScore: '88.50',
    })
    .returning();

  await db.insert(classSessions).values([
    {
      tenantId: jktTenant!.id,
      cohortId: cohort1!.id,
      sessionNumber: 1,
      title: 'Kickoff: Penetration Testing Methodology & Scope Authorization',
      scheduledStart: new Date('2026-11-05T09:00:00Z'),
      scheduledEnd: new Date('2026-11-05T17:00:00Z'),
      deliveryMode: 'hybrid',
      status: 'completed',
    },
    {
      tenantId: jktTenant!.id,
      cohortId: cohort1!.id,
      sessionNumber: 2,
      title: 'Network & Web Application Enumeration Lab',
      scheduledStart: new Date('2026-11-28T09:00:00Z'),
      scheduledEnd: new Date('2026-11-28T17:00:00Z'),
      deliveryMode: 'hybrid',
      status: 'scheduled',
    },
  ]);

  // Regional delivery fixtures keep trainer, certification and rate card in the cohort tenant.
  // National trainer mobility requires an explicit authorized allocation model, not a cross-tenant FK.
  // 8. Trainer Master, Certifications, Rate Cards, Assignment, Timesheet, Credits Ledger & Fee Calculation
  const [trainer1] = await db
    .insert(trainers)
    .values({
      tenantId: jktTenant!.id,
      userId: trainerUserId,
      trainerCode: 'TRN-0001',
      fullName: 'Dimas Nugroho, OSCP',
      email: 'trainer.lead@rtiinstitute.id',
      phone: '+62-811-9000-111',
      biography: 'Principal Offensive Security Practitioner & Lead Trainer with 10 years Red Team experience.',
      engagementType: 'lead_trainer',
      grade: 'T4',
      specializations: ['OF', 'CF'],
      authorizedPrograms: ['CF-001', 'OF-B01', 'OF-I01', 'OF-A01'],
      authorizedLevels: ['FOUNDATION', 'BASIC', 'INTERMEDIATE', 'ADVANCED'],
      maxMonthlyHours: '120.00',
      bankName: 'Bank Mandiri',
      bankAccountNumber: '1240098765432',
      bankAccountHolder: 'Dimas Nugroho',
      taxIdNpwp: '09.254.294.3-007.000',
      taxWithholdingRate: '0.0250',
      status: 'active',
    })
    .returning();

  await db.insert(trainerCertifications).values({
    tenantId: jktTenant!.id,
    trainerId: trainer1!.id,
    certificationName: 'Offensive Security Certified Professional (OSCP)',
    issuingBody: 'OffSec',
    credentialNumber: 'OS-882419',
    issuedDate: new Date('2024-03-01T00:00:00Z'),
    expiryDate: new Date('2028-03-01T00:00:00Z'),
    verificationStatus: 'verified',
  });

  const [rateCardT4Lead] = await db
    .insert(trainerRateCards)
    .values({
      tenantId: jktTenant!.id,
      rateCardCode: 'RC-T4-LEAD-OF-MD',
      trainerGrade: 'T4',
      trainerRole: 'lead_trainer',
      specialization: 'OF',
      programLevel: 'INTERMEDIATE',
      feeUnit: 'manday',
      baseRate: '3500000.00',
      roleMultiplier: '1.1500',
      regionalAdjustment: '1.0000',
      complexityAdjustment: '1.0000',
      currency: 'IDR',
      isTaxable: true,
      effectiveDate: new Date('2026-01-01T00:00:00Z'),
      status: 'approved',
      approvedBy: directorId,
    })
    .returning();

  const [assignment1] = await db
    .insert(trainerAssignments)
    .values({
      tenantId: jktTenant!.id,
      assignmentCode: 'TA-JKT-OFI01-01',
      cohortId: cohort1!.id,
      programId: ofI01.id,
      curriculumVersion: '1.0.0',
      trainerId: trainer1!.id,
      role: 'lead_trainer',
      startAt: new Date('2026-11-05T09:00:00Z'),
      endAt: new Date('2026-11-06T17:00:00Z'),
      plannedHours: '16.00',
      plannedMandays: '2.0000',
      hoursPerManday: '8.00',
      rateCardId: rateCardT4Lead!.id,
      rateCardSnapshot: {
        rateCardId: rateCardT4Lead!.id,
        rateCardCode: rateCardT4Lead!.rateCardCode,
        feeUnit: 'manday',
        baseRate: '3500000.00',
        roleMultiplier: '1.1500',
        regionalAdjustment: '1.0000',
        complexityAdjustment: '1.0000',
        isTaxable: true,
        taxWithholdingRate: '0.0250',
      },
      plannedFee: '8050000.00',
      status: 'confirmed',
      approvedBy: directorId,
      confirmedAt: new Date(),
    })
    .returning();

  const [ts1] = await db
    .insert(trainerTimesheets)
    .values({
      tenantId: jktTenant!.id,
      assignmentId: assignment1!.id,
      trainerId: trainer1!.id,
      activityType: 'teaching_delivery',
      workDate: new Date('2026-11-05T00:00:00Z'),
      rawActualHours: '8.00',
      eligibleHours: '8.00',
      computedMandays: '1.0000',
      roundingRule: 'exact',
      evidenceNotes: 'Delivered Session 1 — Scope Authorization & Recon.',
      status: 'approved',
      verifiedBy: directorId,
      verifiedAt: new Date(),
    })
    .returning();

  await db.insert(trainerCreditLedger).values({
    tenantId: jktTenant!.id,
    trainerId: trainer1!.id,
    assignmentId: assignment1!.id,
    timesheetId: ts1!.id,
    idempotencyKey: `TC-${ts1!.id}`,
    entryType: 'credit',
    creditCategory: 'teaching_delivery',
    activityQuantity: '8.0000',
    creditWeight: '1.5000',
    multiplier: '1.2500',
    approvedCredits: '15.0000',
    policyVersion: '1.0',
    approvedBy: directorId,
    reason: 'Approved teaching delivery Session 1',
  });

  await db.insert(trainerFeeCalculations).values({
    tenantId: jktTenant!.id,
    calculationNumber: 'TFC-2026-0001',
    assignmentId: assignment1!.id,
    trainerId: trainer1!.id,
    cohortId: cohort1!.id,
    compensationModel: 'manday',
    approvedQuantity: '1.0000',
    approvedRate: '3500000.00',
    multiplier: '1.1500',
    baseFee: '3500000.00',
    adjustedFee: '4025000.00',
    allowanceAmount: '0.00',
    incentiveAmount: '0.00',
    reimbursementAmount: '250000.00',
    adjustmentAmount: '0.00',
    grossFee: '4275000.00',
    taxableAmount: '4025000.00',
    withholdingTax: '100625.00',
    otherDeductions: '0.00',
    netPayable: '4174375.00',
    status: 'approved',
    submittedBy: trainerUserId,
    approvedBy: directorId,
  });

  // 9. Cyber Lab Templates, Assessments & Competency Passport
  await db.insert(labTemplates).values([
    {
      templateCode: 'LAB-OF-WEB-01',
      name: 'Isolated OWASP Web & API Cyber Range',
      domain: 'web_security',
      isolationProfile: 'vlan_isolated_no_egress',
      maxCpuCores: 2,
      maxMemoryMb: 4096,
      maxSessionMinutes: 180,
      hourlyCostAmount: '30000.00',
    },
    {
      templateCode: 'LAB-DF-SOC-01',
      name: 'Isolated Elastic SIEM & Incident Response Range',
      domain: 'soc_siem',
      isolationProfile: 'vlan_isolated_no_egress',
      maxCpuCores: 4,
      maxMemoryMb: 8192,
      maxSessionMinutes: 240,
      hourlyCostAmount: '45000.00',
    },
    {
      templateCode: 'LAB-GV-ENT-01',
      name: 'GRC Virtual Enterprise Audit Sandbox',
      domain: 'grc_enterprise',
      isolationProfile: 'vlan_isolated_no_egress',
      maxCpuCores: 2,
      maxMemoryMb: 2048,
      maxSessionMinutes: 120,
      hourlyCostAmount: '15000.00',
    },
  ]);

  const [assess1] = await db
    .insert(assessments)
    .values({
      tenantId: jktTenant!.id,
      cohortId: cohort1!.id,
      title: 'Mid-Term Practical Penetration Test & Report',
      assessmentType: 'practical_exam',
      maxScore: '100.00',
      passingScore: '75.00',
    })
    .returning();

  await db.insert(assessmentResults).values({
    tenantId: jktTenant!.id,
    assessmentId: assess1!.id,
    studentId: student1!.id,
    score: '88.50',
    passed: true,
    evidenceUri: 's3://rti-evidence/2026/stu-10001-pentest-report.pdf',
    gradedBy: trainerUserId,
    feedback: 'Clear reproduction steps, verified impact, and actionable remediation.',
  });

  await db.insert(competencyPassports).values({
    tenantId: jktTenant!.id,
    studentId: student1!.id,
    competencyCode: 'OF-I01-WEB-PENTEST',
    competencyName: 'Web & API Vulnerability Exploitation & Reporting',
    verifiedByAssessmentId: assess1!.id,
    evidenceSummary: 'Demonstrated 88.50/100 on Practical Pentest Assessment in isolated range.',
    verifiedBy: trainerUserId,
  });

  // 10. Finance COA, Periods, Invoices & Payments
  await db.insert(chartOfAccounts).values([
    { accountCode: '1101-CASH-BANK', accountName: 'Cash & Bank Central Account', accountType: 'asset', normalBalance: 'debit' },
    { accountCode: '1201-AR-TUITION', accountName: 'Accounts Receivable — Tuition', accountType: 'asset', normalBalance: 'debit' },
    { accountCode: '2101-TRAINER-PAYABLE', accountName: 'Trainer Fee Payable', accountType: 'liability', normalBalance: 'credit' },
    { accountCode: '2102-PARTNER-PAYABLE', accountName: 'Partner Revenue Share Payable', accountType: 'liability', normalBalance: 'credit' },
    { accountCode: '2301-DEFERRED-REVENUE', accountName: 'Deferred Tuition Revenue', accountType: 'liability', normalBalance: 'credit' },
    { accountCode: '4101-TUITION-REVENUE', accountName: 'Recognized Tuition Revenue', accountType: 'revenue', normalBalance: 'credit' },
    { accountCode: '5101-TRAINER-EXPENSE', accountName: 'Trainer & Faculty Fee Expense', accountType: 'expense', normalBalance: 'debit' },
    { accountCode: '5102-LAB-EXPENSE', accountName: 'Cyber Lab Infrastructure Expense', accountType: 'expense', normalBalance: 'debit' },
  ]);

  const currentPeriod = new Date().toISOString().slice(0, 7);
  await db.insert(accountingPeriods).values({
    tenantId: jktTenant!.id,
    periodCode: currentPeriod,
    startDate: new Date(`${currentPeriod}-01T00:00:00Z`),
    endDate: new Date(`${currentPeriod}-28T23:59:59Z`),
    isLocked: false,
  });

  const [inv1] = await db
    .insert(invoices)
    .values({
      tenantId: jktTenant!.id,
      invoiceNumber: 'INV-2026-0001',
      enrollmentId: enr1!.id,
      studentId: student1!.id,
      cohortId: cohort1!.id,
      billToName: 'Nadia Putri',
      invoiceType: 'student_tuition',
      subtotalAmount: '16500000.00',
      discountAmount: '1500000.00',
      taxAmount: '0.00',
      totalAmount: '15000000.00',
      paidAmount: '15000000.00',
      invoiceStatus: 'paid',
      revenueRecognitionStatus: 'partially_recognized',
      dueDate: new Date('2026-11-10T23:59:59Z'),
    })
    .returning();

  await db.insert(payments).values({
    tenantId: jktTenant!.id,
    paymentNumber: 'PAY-2026-0001',
    idempotencyKey: `SEED-PAY-${inv1!.id}`,
    invoiceId: inv1!.id,
    amount: '15000000.00',
    paymentChannel: 'virtual_account',
    externalReference: 'VA-MANDIRI-88120001',
    status: 'reconciled',
    verifiedBy: directorId,
  });

  // 11. Career & Quality Governance
  const [emp1] = await db
    .insert(employers)
    .values({
      companyName: 'Bank Nusantara Digital Tbk',
      industry: 'Financial Services / Banking',
      contactEmail: 'talent-sec@banknusantara.co.id',
      verified: true,
    })
    .returning();

  await db.insert(jobVacancies).values([
    {
      employerId: emp1!.id,
      title: 'Junior Penetration Tester (Red Team)',
      specializationTrack: 'OF',
      location: 'Jakarta Selatan',
      employmentType: 'full_time',
      status: 'open',
    },
    {
      employerId: emp1!.id,
      title: 'SOC Tier-2 Incident Responder',
      specializationTrack: 'DF',
      location: 'Jakarta / Hybrid',
      employmentType: 'full_time',
      status: 'open',
    },
  ]);

  await db.insert(qualityFindings).values({
    tenantId: hqTenant!.id,
    findingCode: 'QA-2026-001',
    category: 'academic_quality',
    severity: 'low',
    summary: 'Quarterly syllabus alignment check for OF-I01 against OWASP API Top 10 completed.',
    status: 'closed',
    reportedBy: directorId,
  });

  await recordAuditEvent(db, {
    tenantId: hqTenant!.id,
    actorUserId: directorId,
    actorRole: 'academy_director',
    action: 'system.seed.initialized',
    entityType: 'system',
    entityId: hqCostCenter!.id,
    payload: { programsSeeded: insertedPrograms.length, rolesSeeded: insertedRoles.length },
  });

  return { seeded: true };
}
