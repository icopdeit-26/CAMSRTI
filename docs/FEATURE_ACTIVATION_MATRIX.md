# Feature Activation Audit Matrix (35 Enterprise Modules)

Status legend: `IMPLEMENTED` · `INTEGRATED` · `TESTED` · `FEATURE_FLAGGED` (external adapter disabled until integration gate).

| Module | Name | Portal | Status | Notes |
| --- | --- | --- | --- | --- |
| M01 | Executive Dashboard | `headquarters` | TESTED | National consolidation & tenant KPIs (`getExecutiveDashboardMetrics`) |
| M02 | Organization Management | `headquarters` | TESTED | Org hierarchy, tenants, regional offices, cost centers |
| M03 | Partner Management | `regional_partner` | TESTED | Onboarding, contracts, classifications, tenant activation |
| M04 | Regional Office Management | `regional_partner` | TESTED | Office profiles, classroom/lab seat capacity, targets |
| M05 | CRM & Lead Management | `sales_marketing` | TESTED | Lead dedup, scoring, pipeline stages |
| M06 | Marketing Management | `sales_marketing` | IMPLEMENTED | Campaigns, UTM tracking, budget vs spend |
| M07 | Sales Performance & Commission | `sales_marketing` | IMPLEMENTED | Commission rules separated from trainer fee & partner share |
| M08 | Admission Management | `admission_student` | TESTED | Application intake, screening, placement score, approval |
| M09 | Enrollment Management | `admission_student` | TESTED | Capacity check, tuition invoice issuance, payment-linked activation |
| M10 | Student Information System | `admission_student` | TESTED | Student master, academic status, employer consent flag |
| M11 | Program & Curriculum Management | `academic_management` | TESTED | CF + OF/DF/GV (10 programs), versioned syllabi |
| M12 | Class & Cohort Management | `academic_management` | TESTED | Cohort opening with budget requirement, capacity, sessions |
| M13 | Academic Administration | `academic_management` | IMPLEMENTED | Class sessions & attendance schema/APIs |
| M14 | Trainer Master & Faculty Management | `trainer_manager` | TESTED | 15 engagement types, grades T1–T5, field-level PII redaction |
| M15 | Trainer Assignment & Resource Planning | `trainer_manager` | TESTED | Double-booking block, cert expiry check, workload ceiling |
| M16 | Trainer Credits & Teaching Workload | `trainer_faculty` | TESTED | Immutable `trainer_credit_ledger`, reversal entries, mandays engine |
| M17 | Trainer Fee & Compensation | `trainer_manager` | TESTED | Snapshot rate card, taxable vs reimbursement, team pool rounding, idempotent pay |
| M18 | Trainer Performance & Faculty Dev | `trainer_manager` | IMPLEMENTED | Multi-source evaluations schema (`student`, `academic`, `peer`) |
| M19 | Learning Management System | `student_learning` | IMPLEMENTED | Sequential modules with prerequisites & progress tracking |
| M20 | Interactive Learning | `student_learning` | FEATURE_FLAGGED | TrainLive adapter gated by `FEATURE_TRAINLIVE_INTEGRATION=false` |
| M21 | Cyber Lab & Cyber Range | `cyber_lab_ops` | TESTED | Isolated VLAN profile, quota, SHA-256 ephemeral tokens, emergency shutdown |
| M22 | Assessment & Examination | `student_learning` | TESTED | Practical exam scoring & evidence URI |
| M23 | Capstone & Competency Passport | `student_learning` | TESTED | Evidence-backed competency verification |
| M24 | Pricing & Product Management | `finance_settlement` | TESTED | 17-driver pricing & break-even simulation (`simulateProgramPricing`) |
| M25 | Billing, Collection & Payment | `finance_settlement` | TESTED | Separated invoice/payment/rev-rec statuses, idempotent payments, refunds |
| M26 | Budget, Cost & Class Profitability | `finance_settlement` | TESTED | Cohort budget overrun guard & Class P&L (`calculateClassProfitability`) |
| M27 | Partner Settlement & Revenue Sharing | `finance_settlement` | TESTED | 8 commercial schemes (`calculatePartnerSettlement`) |
| M28 | Academy Finance & Accounting | `finance_settlement` | TESTED | Balanced journals, locked period guard, `integration_outbox` for RTICore |
| M29 | Certification & Graduation | `career_alumni` | TESTED | Eligibility check, RTI internal vs external type, public verification |
| M30 | Career Center & Talent Management | `career_alumni` | IMPLEMENTED | Employer consent flag, verified employers, job vacancies |
| M31 | Alumni Management | `career_alumni` | TESTED | Auto-activation on graduation, alumni profiles |
| M32 | Quality Assurance, Risk & Compliance | `governance_admin` | IMPLEMENTED | QA findings & corrective action tracking |
| M33 | Reporting & Business Intelligence | `headquarters` | TESTED | Consolidated Business, Academic, Trainer & Governance KPIs |
| M34 | AI Academy Intelligence | `headquarters` | TESTED | Human-in-the-Loop advisory (`generateAiAdvisory`); autonomous approvals blocked |
| M35 | System Administration & Integration | `governance_admin` | TESTED | 31 RBAC roles, feature flags, SHA-256 hash-chained audit logs, health probes |
