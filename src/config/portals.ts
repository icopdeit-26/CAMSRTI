export interface PortalDefinition {
  key: string;
  name: string;
  domainGroup: string;
  description: string;
  href: string;
  modules: string[];
  allowedRoles: string[];
}

export const ENTERPRISE_PORTALS: PortalDefinition[] = [
  {
    key: 'headquarters',
    name: 'RTI Headquarters Portal',
    domainGroup: 'Corporate & Partner',
    description: 'National executive KPIs, organization structure, and strategic governance.',
    href: '/portal/executive',
    modules: ['M01', 'M02', 'M34'],
    allowedRoles: ['super_admin', 'academy_director', 'national_academic_manager', 'national_finance_manager', 'national_sales_manager', 'partner_manager'],
  },
  {
    key: 'regional_partner',
    name: 'Regional Partner Portal',
    domainGroup: 'Corporate & Partner',
    description: 'Partner onboarding, contracts, regional offices, capacity, and territory scorecards.',
    href: '/portal/partners',
    modules: ['M03', 'M04'],
    allowedRoles: ['super_admin', 'academy_director', 'partner_manager', 'regional_head', 'partner_administrator'],
  },
  {
    key: 'sales_marketing',
    name: 'Sales & Marketing Portal',
    domainGroup: 'Marketing, Sales & Admission',
    description: 'Lead pipeline, duplicate detection, lead scoring, campaigns, and sales commissions.',
    href: '/portal/sales',
    modules: ['M05', 'M06', 'M07'],
    allowedRoles: ['super_admin', 'academy_director', 'national_sales_manager', 'sales_executive', 'regional_head'],
  },
  {
    key: 'admission_student',
    name: 'Admission & Student Admin Portal',
    domainGroup: 'Marketing, Sales & Admission',
    description: 'Applicant screening, placement tests, enrollment activation, and student master records.',
    href: '/portal/admissions',
    modules: ['M08', 'M09', 'M10'],
    allowedRoles: ['super_admin', 'academy_director', 'admission_officer', 'academic_administrator', 'regional_head'],
  },
  {
    key: 'academic_management',
    name: 'Academic Management Portal',
    domainGroup: 'Academic Administration',
    description: 'Versioned curricula, cohort opening proposals, schedules, and attendance.',
    href: '/portal/academic',
    modules: ['M11', 'M12', 'M13'],
    allowedRoles: ['super_admin', 'academy_director', 'national_academic_manager', 'academic_administrator', 'class_coordinator'],
  },
  {
    key: 'trainer_faculty',
    name: 'Trainer & Faculty Portal',
    domainGroup: 'Trainer & Faculty',
    description: 'Teaching schedule, timesheets, Trainer Credits ledger, mandays, and fee statements.',
    href: '/portal/trainer',
    modules: ['M14', 'M15', 'M16', 'M17', 'M18'],
    allowedRoles: ['lead_trainer', 'trainer', 'lab_instructor', 'teaching_assistant', 'mentor', 'assessor', 'examination_proctor'],
  },
  {
    key: 'trainer_manager',
    name: 'Trainer Manager Portal',
    domainGroup: 'Trainer & Faculty',
    description: 'Faculty pool, conflict-free assignment, rate cards, credits, and fee approvals.',
    href: '/portal/faculty',
    modules: ['M14', 'M15', 'M16', 'M17', 'M18'],
    allowedRoles: ['super_admin', 'academy_director', 'faculty_manager', 'national_academic_manager', 'national_finance_manager'],
  },
  {
    key: 'student_learning',
    name: 'Student Learning Portal',
    domainGroup: 'Digital Learning & Lab',
    description: 'Learning paths, sequential modules, assessments, Competency Passport, and certificates.',
    href: '/portal/student',
    modules: ['M19', 'M20', 'M22', 'M23'],
    allowedRoles: ['student', 'alumni', 'super_admin', 'national_academic_manager'],
  },
  {
    key: 'cyber_lab_ops',
    name: 'Cyber Lab Operations Portal',
    domainGroup: 'Digital Learning & Lab',
    description: 'Isolated lab templates, ephemeral sessions, quotas, egress policy, and emergency shutdown.',
    href: '/portal/cyberlab',
    modules: ['M21'],
    allowedRoles: ['super_admin', 'lab_administrator', 'lab_instructor', 'lead_trainer', 'security_administrator'],
  },
  {
    key: 'finance_settlement',
    name: 'Finance & Settlement Portal',
    domainGroup: 'Financial & Commercial',
    description: 'Billing, class P&L, trainer payables, partner settlements, balanced journals, and RTICore outbox.',
    href: '/portal/finance',
    modules: ['M24', 'M25', 'M26', 'M27', 'M28'],
    allowedRoles: ['academy_director', 'national_finance_manager', 'national_finance_staff', 'regional_finance_officer', 'internal_auditor'],
  },
  {
    key: 'career_alumni',
    name: 'Career, Employer & Alumni Portal',
    domainGroup: 'Graduation, Career & Alumni',
    description: 'Graduation eligibility, RTI certificate issuance, consent-gated talent matching, and alumni.',
    href: '/portal/career',
    modules: ['M29', 'M30', 'M31'],
    allowedRoles: ['super_admin', 'academy_director', 'national_academic_manager', 'employer', 'alumni', 'student'],
  },
  {
    key: 'governance_admin',
    name: 'Governance & System Admin Portal',
    domainGroup: 'Governance & Platform',
    description: 'QA findings, tamper-evident audit logs, RBAC roles, feature flags, and system health.',
    href: '/portal/governance',
    modules: ['M32', 'M33', 'M34', 'M35'],
    allowedRoles: ['super_admin', 'quality_assurance_officer', 'internal_auditor', 'compliance_officer', 'security_administrator', 'system_operator'],
  },
];
