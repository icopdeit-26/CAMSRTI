import type { PortalDefinition } from './portals';
import type { SessionPayload } from '@/lib/security/auth';
export interface SubmenuDefinition {id:string;label:string;anchor?:string;permission?:string}
export interface ModuleDefinition {id:string;name:string;submenus:SubmenuDefinition[]}
export const MODULE_REGISTRY:ModuleDefinition[]=[
  {
    "id": "M01",
    "name": "Executive Dashboard",
    "submenus": [
      {
        "id": "M01-01",
        "label": "National Executive Overview",
        "anchor": "executive",
        "permission": "executive:view"
      },
      {
        "id": "M01-02",
        "label": "Regional Performance"
      },
      {
        "id": "M01-03",
        "label": "Revenue Performance"
      },
      {
        "id": "M01-04",
        "label": "Enrollment Analytics"
      },
      {
        "id": "M01-05",
        "label": "Academic Performance"
      },
      {
        "id": "M01-06",
        "label": "Trainer Performance"
      },
      {
        "id": "M01-07",
        "label": "Partner Performance"
      },
      {
        "id": "M01-08",
        "label": "Class Profitability"
      },
      {
        "id": "M01-09",
        "label": "Operational Alerts"
      },
      {
        "id": "M01-10",
        "label": "Strategic KPI"
      }
    ]
  },
  {
    "id": "M02",
    "name": "Organization Management",
    "submenus": [
      {
        "id": "M02-01",
        "label": "Organization Directory",
        "anchor": "organization-directory",
        "permission": "executive:view"
      },
      {
        "id": "M02-02",
        "label": "Regional Offices"
      },
      {
        "id": "M02-03",
        "label": "Business Units"
      },
      {
        "id": "M02-04",
        "label": "Locations"
      },
      {
        "id": "M02-05",
        "label": "Cost Centers"
      },
      {
        "id": "M02-06",
        "label": "Organizational Roles"
      },
      {
        "id": "M02-07",
        "label": "Authority Matrix"
      },
      {
        "id": "M02-08",
        "label": "Approval Hierarchy"
      }
    ]
  },
  {
    "id": "M03",
    "name": "Partner Management",
    "submenus": [
      {
        "id": "M03-01",
        "label": "Partner Registration",
        "anchor": "partner-registration",
        "permission": "partner:create"
      },
      {
        "id": "M03-02",
        "label": "Partner Due Diligence"
      },
      {
        "id": "M03-03",
        "label": "Partner Approval"
      },
      {
        "id": "M03-04",
        "label": "Partnership Agreements",
        "anchor": "partner-contracts",
        "permission": "partner:view"
      },
      {
        "id": "M03-05",
        "label": "Partner Classification"
      },
      {
        "id": "M03-06",
        "label": "Territory Management"
      },
      {
        "id": "M03-07",
        "label": "Revenue Sharing Agreement"
      },
      {
        "id": "M03-08",
        "label": "Partner Evaluation"
      },
      {
        "id": "M03-09",
        "label": "Contract Renewal"
      },
      {
        "id": "M03-10",
        "label": "Partner Offboarding"
      }
    ]
  },
  {
    "id": "M04",
    "name": "Regional Office Management",
    "submenus": [
      {
        "id": "M04-01",
        "label": "Office Profile",
        "anchor": "regional-offices",
        "permission": "partner:view"
      },
      {
        "id": "M04-02",
        "label": "Facility Management"
      },
      {
        "id": "M04-03",
        "label": "Local Staff"
      },
      {
        "id": "M04-04",
        "label": "Regional Sales Target"
      },
      {
        "id": "M04-05",
        "label": "Operational Capacity"
      },
      {
        "id": "M04-06",
        "label": "Regional Budget"
      },
      {
        "id": "M04-07",
        "label": "Regional Class Schedule"
      },
      {
        "id": "M04-08",
        "label": "Regional Performance"
      },
      {
        "id": "M04-09",
        "label": "Regional Operational Report"
      }
    ]
  },
  {
    "id": "M05",
    "name": "CRM & Lead Management",
    "submenus": [
      {
        "id": "M05-01",
        "label": "Lead Dashboard"
      },
      {
        "id": "M05-02",
        "label": "Lead Registration",
        "anchor": "lead-registration",
        "permission": "crm:create"
      },
      {
        "id": "M05-03",
        "label": "Lead Assignment"
      },
      {
        "id": "M05-04",
        "label": "Prospect Management"
      },
      {
        "id": "M05-05",
        "label": "Consultation"
      },
      {
        "id": "M05-06",
        "label": "Sales Pipeline",
        "anchor": "lead-pipeline",
        "permission": "crm:view"
      },
      {
        "id": "M05-07",
        "label": "Follow-Up"
      },
      {
        "id": "M05-08",
        "label": "Opportunity"
      },
      {
        "id": "M05-09",
        "label": "Corporate Prospect"
      },
      {
        "id": "M05-10",
        "label": "Lead Conversion"
      },
      {
        "id": "M05-11",
        "label": "Lead History"
      }
    ]
  },
  {
    "id": "M06",
    "name": "Marketing Management",
    "submenus": [
      {
        "id": "M06-01",
        "label": "Campaign Management",
        "anchor": "campaign-management",
        "permission": "crm:view"
      },
      {
        "id": "M06-02",
        "label": "Digital Marketing"
      },
      {
        "id": "M06-03",
        "label": "Event Management"
      },
      {
        "id": "M06-04",
        "label": "Campus Roadshow"
      },
      {
        "id": "M06-05",
        "label": "Referral Program"
      },
      {
        "id": "M06-06",
        "label": "Landing Page Management"
      },
      {
        "id": "M06-07",
        "label": "Promo Management"
      },
      {
        "id": "M06-08",
        "label": "Marketing Budget"
      },
      {
        "id": "M06-09",
        "label": "Marketing Analytics"
      }
    ]
  },
  {
    "id": "M07",
    "name": "Sales Performance & Commission",
    "submenus": [
      {
        "id": "M07-01",
        "label": "Sales Pipeline Summary",
        "anchor": "sales-pipeline-summary",
        "permission": "crm:view"
      },
      {
        "id": "M07-02",
        "label": "Sales Target"
      },
      {
        "id": "M07-03",
        "label": "Sales Achievement"
      },
      {
        "id": "M07-04",
        "label": "Sales Activity"
      },
      {
        "id": "M07-05",
        "label": "Commission Rules"
      },
      {
        "id": "M07-06",
        "label": "Commission Calculation"
      },
      {
        "id": "M07-07",
        "label": "Commission Approval"
      },
      {
        "id": "M07-08",
        "label": "Commission Payment"
      },
      {
        "id": "M07-09",
        "label": "Sales Leaderboard"
      },
      {
        "id": "M07-10",
        "label": "Sales Forecast"
      }
    ]
  },
  {
    "id": "M08",
    "name": "Admission Management",
    "submenus": [
      {
        "id": "M08-01",
        "label": "Online Registration"
      },
      {
        "id": "M08-02",
        "label": "Applicant Profile",
        "anchor": "admissions",
        "permission": "admission:view"
      },
      {
        "id": "M08-03",
        "label": "Document Verification"
      },
      {
        "id": "M08-04",
        "label": "Admission Screening"
      },
      {
        "id": "M08-05",
        "label": "Placement Test"
      },
      {
        "id": "M08-06",
        "label": "Academic Consultation"
      },
      {
        "id": "M08-07",
        "label": "Admission Approval"
      },
      {
        "id": "M08-08",
        "label": "Admission Offer"
      },
      {
        "id": "M08-09",
        "label": "Waiting List"
      },
      {
        "id": "M08-10",
        "label": "Rejected Application"
      }
    ]
  },
  {
    "id": "M09",
    "name": "Enrollment Management",
    "submenus": [
      {
        "id": "M09-01",
        "label": "Enrollment Application",
        "anchor": "enrollments",
        "permission": "admission:view"
      },
      {
        "id": "M09-02",
        "label": "Program Selection"
      },
      {
        "id": "M09-03",
        "label": "Cohort Assignment"
      },
      {
        "id": "M09-04",
        "label": "Enrollment Agreement"
      },
      {
        "id": "M09-05",
        "label": "Payment Verification"
      },
      {
        "id": "M09-06",
        "label": "Enrollment Activation"
      },
      {
        "id": "M09-07",
        "label": "Student Onboarding"
      },
      {
        "id": "M09-08",
        "label": "Enrollment Transfer"
      },
      {
        "id": "M09-09",
        "label": "Enrollment Cancellation"
      },
      {
        "id": "M09-10",
        "label": "Refund Request"
      }
    ]
  },
  {
    "id": "M10",
    "name": "Student Information System",
    "submenus": [
      {
        "id": "M10-01",
        "label": "Student Master",
        "anchor": "student-master",
        "permission": "admission:view"
      },
      {
        "id": "M10-02",
        "label": "Student Profile"
      },
      {
        "id": "M10-03",
        "label": "Student ID"
      },
      {
        "id": "M10-04",
        "label": "Academic History"
      },
      {
        "id": "M10-05",
        "label": "Enrollment History"
      },
      {
        "id": "M10-06",
        "label": "Attendance History"
      },
      {
        "id": "M10-07",
        "label": "Academic Status"
      },
      {
        "id": "M10-08",
        "label": "Competency Record"
      },
      {
        "id": "M10-09",
        "label": "Student Documents"
      },
      {
        "id": "M10-10",
        "label": "Student Support"
      },
      {
        "id": "M10-11",
        "label": "Student Disciplinary Record"
      }
    ]
  },
  {
    "id": "M11",
    "name": "Program & Curriculum",
    "submenus": [
      {
        "id": "M11-01",
        "label": "Program Catalog",
        "anchor": "program-catalog",
        "permission": "academic:view"
      },
      {
        "id": "M11-02",
        "label": "Specialization",
        "anchor": "specializations",
        "permission": "academic:view"
      },
      {
        "id": "M11-03",
        "label": "Competency Levels",
        "anchor": "competency-levels",
        "permission": "academic:view"
      },
      {
        "id": "M11-04",
        "label": "Curriculum Builder"
      },
      {
        "id": "M11-05",
        "label": "Syllabus Management"
      },
      {
        "id": "M11-06",
        "label": "Module Management"
      },
      {
        "id": "M11-07",
        "label": "Learning Objectives"
      },
      {
        "id": "M11-08",
        "label": "Competency Mapping"
      },
      {
        "id": "M11-09",
        "label": "Curriculum Versioning"
      },
      {
        "id": "M11-10",
        "label": "Curriculum Approval"
      }
    ]
  },
  {
    "id": "M12",
    "name": "Class & Cohort",
    "submenus": [
      {
        "id": "M12-01",
        "label": "Academic Calendar"
      },
      {
        "id": "M12-02",
        "label": "Batch Management",
        "anchor": "cohorts",
        "permission": "academic:view"
      },
      {
        "id": "M12-03",
        "label": "Class Management"
      },
      {
        "id": "M12-04",
        "label": "Class Capacity"
      },
      {
        "id": "M12-05",
        "label": "Class Opening Proposal",
        "anchor": "cohort-proposal",
        "permission": "academic:view"
      },
      {
        "id": "M12-06",
        "label": "Schedule Management",
        "anchor": "class-schedule",
        "permission": "academic:view"
      },
      {
        "id": "M12-07",
        "label": "Classroom Allocation"
      },
      {
        "id": "M12-08",
        "label": "Trainer Allocation"
      },
      {
        "id": "M12-09",
        "label": "Class Rescheduling"
      },
      {
        "id": "M12-10",
        "label": "Class Cancellation"
      },
      {
        "id": "M12-11",
        "label": "Class Closure"
      }
    ]
  },
  {
    "id": "M13",
    "name": "Academic Administration",
    "submenus": [
      {
        "id": "M13-01",
        "label": "Academic Administration Dashboard"
      },
      {
        "id": "M13-02",
        "label": "Session Administration"
      },
      {
        "id": "M13-03",
        "label": "Attendance Summary (Read Only)",
        "anchor": "attendance-summary",
        "permission": "academic:view"
      },
      {
        "id": "M13-04",
        "label": "Student Leave"
      },
      {
        "id": "M13-05",
        "label": "Class Transfer"
      },
      {
        "id": "M13-06",
        "label": "Remedial"
      },
      {
        "id": "M13-07",
        "label": "Make-Up Class"
      },
      {
        "id": "M13-08",
        "label": "Academic Records"
      },
      {
        "id": "M13-09",
        "label": "Academic Advising"
      },
      {
        "id": "M13-10",
        "label": "Academic Complaints"
      },
      {
        "id": "M13-11",
        "label": "Academic Progression"
      }
    ]
  },
  {
    "id": "M14",
    "name": "Trainer Master & Faculty",
    "submenus": [
      {
        "id": "M14-01",
        "label": "Trainer Dashboard"
      },
      {
        "id": "M14-02",
        "label": "Trainer Registration"
      },
      {
        "id": "M14-03",
        "label": "Trainer Master Profile"
      },
      {
        "id": "M14-04",
        "label": "Faculty Directory",
        "anchor": "faculty-directory",
        "permission": "trainer:view"
      },
      {
        "id": "M14-05",
        "label": "Trainer Classification"
      },
      {
        "id": "M14-06",
        "label": "Trainer Expertise"
      },
      {
        "id": "M14-07",
        "label": "Trainer Certification"
      },
      {
        "id": "M14-08",
        "label": "Trainer Portfolio"
      },
      {
        "id": "M14-09",
        "label": "Trainer Availability"
      },
      {
        "id": "M14-10",
        "label": "Trainer Contract"
      },
      {
        "id": "M14-11",
        "label": "Trainer Onboarding"
      },
      {
        "id": "M14-12",
        "label": "Trainer Approval"
      },
      {
        "id": "M14-13",
        "label": "Trainer Offboarding"
      }
    ]
  },
  {
    "id": "M15",
    "name": "Trainer Assignment & Resource Planning",
    "submenus": [
      {
        "id": "M15-01",
        "label": "Trainer Scheduling"
      },
      {
        "id": "M15-02",
        "label": "Trainer Availability Calendar"
      },
      {
        "id": "M15-03",
        "label": "Trainer Allocation"
      },
      {
        "id": "M15-04",
        "label": "Teaching Assignment",
        "anchor": "trainer-assignments",
        "permission": "trainer:view"
      },
      {
        "id": "M15-05",
        "label": "Trainer Team Formation"
      },
      {
        "id": "M15-06",
        "label": "Workload Planning"
      },
      {
        "id": "M15-07",
        "label": "Resource Forecast"
      },
      {
        "id": "M15-08",
        "label": "Trainer Substitution"
      },
      {
        "id": "M15-09",
        "label": "Assignment Approval"
      },
      {
        "id": "M15-10",
        "label": "Teaching Timesheet",
        "anchor": "timesheets",
        "permission": "trainer:view"
      },
      {
        "id": "M15-11",
        "label": "Teaching Delivery Confirmation"
      }
    ]
  },
  {
    "id": "M16",
    "name": "Trainer Credits & Teaching Workload",
    "submenus": [
      {
        "id": "M16-01",
        "label": "Trainer Credits Dashboard"
      },
      {
        "id": "M16-02",
        "label": "Credit Policy"
      },
      {
        "id": "M16-03",
        "label": "Credit Rate Configuration"
      },
      {
        "id": "M16-04",
        "label": "Teaching Credits"
      },
      {
        "id": "M16-05",
        "label": "Mentoring Credits"
      },
      {
        "id": "M16-06",
        "label": "Lab Supervision Credits"
      },
      {
        "id": "M16-07",
        "label": "Assessment Credits"
      },
      {
        "id": "M16-08",
        "label": "Curriculum Development Credits"
      },
      {
        "id": "M16-09",
        "label": "Content Creation Credits"
      },
      {
        "id": "M16-10",
        "label": "Professional Contribution Credits"
      },
      {
        "id": "M16-11",
        "label": "Credits Allocation"
      },
      {
        "id": "M16-12",
        "label": "Credits Approval"
      },
      {
        "id": "M16-13",
        "label": "Credits Adjustment"
      },
      {
        "id": "M16-14",
        "label": "Credits Ledger",
        "anchor": "credits-ledger",
        "permission": "trainer_credits:view"
      },
      {
        "id": "M16-15",
        "label": "Credits Statement"
      },
      {
        "id": "M16-16",
        "label": "Faculty Ranking"
      }
    ]
  },
  {
    "id": "M17",
    "name": "Trainer Fee & Compensation",
    "submenus": [
      {
        "id": "M17-01",
        "label": "Trainer Compensation Dashboard"
      },
      {
        "id": "M17-02",
        "label": "Trainer Rate Card",
        "anchor": "trainer-rate-cards",
        "permission": "trainer_fee:view"
      },
      {
        "id": "M17-03",
        "label": "Fee Policy"
      },
      {
        "id": "M17-04",
        "label": "Teaching Fee"
      },
      {
        "id": "M17-05",
        "label": "Mandays Fee"
      },
      {
        "id": "M17-06",
        "label": "Mentoring Fee"
      },
      {
        "id": "M17-07",
        "label": "Lab Instructor Fee"
      },
      {
        "id": "M17-08",
        "label": "Teaching Assistant Fee"
      },
      {
        "id": "M17-09",
        "label": "Assessor Fee"
      },
      {
        "id": "M17-10",
        "label": "Curriculum Development Fee"
      },
      {
        "id": "M17-11",
        "label": "Content Development Fee"
      },
      {
        "id": "M17-12",
        "label": "Guest Speaker Fee"
      },
      {
        "id": "M17-13",
        "label": "Team Fee Allocation",
        "anchor": "team-pool",
        "permission": "trainer_fee:view"
      },
      {
        "id": "M17-14",
        "label": "Allowance"
      },
      {
        "id": "M17-15",
        "label": "Travel & Accommodation"
      },
      {
        "id": "M17-16",
        "label": "Reimbursement"
      },
      {
        "id": "M17-17",
        "label": "Incentive & Bonus"
      },
      {
        "id": "M17-18",
        "label": "Fee Calculation",
        "anchor": "fee-calculations",
        "permission": "trainer_fee:view"
      },
      {
        "id": "M17-19",
        "label": "Fee Adjustment"
      },
      {
        "id": "M17-20",
        "label": "Fee Approval"
      },
      {
        "id": "M17-21",
        "label": "Trainer Payable"
      },
      {
        "id": "M17-22",
        "label": "Trainer Payment"
      },
      {
        "id": "M17-23",
        "label": "Trainer Payment Statement"
      },
      {
        "id": "M17-24",
        "label": "Compensation Analytics"
      }
    ]
  },
  {
    "id": "M18",
    "name": "Trainer Performance & Faculty Development",
    "submenus": [
      {
        "id": "M18-01",
        "label": "Trainer Performance Dashboard"
      },
      {
        "id": "M18-02",
        "label": "Student Evaluation"
      },
      {
        "id": "M18-03",
        "label": "Academic Evaluation"
      },
      {
        "id": "M18-04",
        "label": "Peer Review"
      },
      {
        "id": "M18-05",
        "label": "Trainer Scorecard"
      },
      {
        "id": "M18-06",
        "label": "Teaching Quality"
      },
      {
        "id": "M18-07",
        "label": "Delivery Reliability"
      },
      {
        "id": "M18-08",
        "label": "Trainer Competency Assessment"
      },
      {
        "id": "M18-09",
        "label": "Professional Development"
      },
      {
        "id": "M18-10",
        "label": "Certification Monitoring",
        "anchor": "trainer-certifications",
        "permission": "trainer:view"
      },
      {
        "id": "M18-11",
        "label": "Trainer Grading"
      },
      {
        "id": "M18-12",
        "label": "Trainer Recognition"
      },
      {
        "id": "M18-13",
        "label": "Improvement Plan"
      },
      {
        "id": "M18-14",
        "label": "Faculty Development Program"
      }
    ]
  },
  {
    "id": "M19",
    "name": "Learning Management System",
    "submenus": [
      {
        "id": "M19-01",
        "label": "Learning Dashboard"
      },
      {
        "id": "M19-02",
        "label": "My Learning Path"
      },
      {
        "id": "M19-03",
        "label": "Course Content"
      },
      {
        "id": "M19-04",
        "label": "Learning Modules",
        "anchor": "learning-modules",
        "permission": "learning:view"
      },
      {
        "id": "M19-05",
        "label": "Video Learning"
      },
      {
        "id": "M19-06",
        "label": "Reading Material"
      },
      {
        "id": "M19-07",
        "label": "Downloadable Resources",
        "anchor": "learning-resources",
        "permission": "learning:view"
      },
      {
        "id": "M19-08",
        "label": "Learning Progress",
        "anchor": "learning-progress",
        "permission": "learning:view"
      },
      {
        "id": "M19-09",
        "label": "Assignment",
        "anchor": "learning-assignments",
        "permission": "learning:view"
      },
      {
        "id": "M19-10",
        "label": "Discussion Forum"
      },
      {
        "id": "M19-11",
        "label": "Learning Notes"
      },
      {
        "id": "M19-12",
        "label": "Knowledge Base"
      },
      {
        "id": "M19-13",
        "label": "Learning History"
      }
    ]
  },
  {
    "id": "M20",
    "name": "Interactive Learning",
    "submenus": [
      {
        "id": "M20-01",
        "label": "Live Class"
      },
      {
        "id": "M20-02",
        "label": "Cohort Discussion (Asynchronous)",
        "anchor": "cohort-discussion",
        "permission": "learning:view"
      },
      {
        "id": "M20-03",
        "label": "Live Polling"
      },
      {
        "id": "M20-04",
        "label": "Live Quiz"
      },
      {
        "id": "M20-05",
        "label": "Interactive Worksheet"
      },
      {
        "id": "M20-06",
        "label": "Whiteboard Integration"
      },
      {
        "id": "M20-07",
        "label": "Breakout Session Integration"
      },
      {
        "id": "M20-08",
        "label": "Session Feedback"
      },
      {
        "id": "M20-09",
        "label": "Live Attendance"
      },
      {
        "id": "M20-10",
        "label": "Session Recording"
      },
      {
        "id": "M20-11",
        "label": "Interactive Learning Analytics"
      }
    ]
  },
  {
    "id": "M21",
    "name": "Cyber Lab & Cyber Range",
    "submenus": [
      {
        "id": "M21-01",
        "label": "Cyber Lab Dashboard"
      },
      {
        "id": "M21-02",
        "label": "Lab Catalog"
      },
      {
        "id": "M21-03",
        "label": "Lab Template",
        "anchor": "lab-templates",
        "permission": "cyberlab:view"
      },
      {
        "id": "M21-04",
        "label": "Lab Environment"
      },
      {
        "id": "M21-05",
        "label": "Lab Reservation"
      },
      {
        "id": "M21-06",
        "label": "Lab Provisioning"
      },
      {
        "id": "M21-07",
        "label": "Lab Session",
        "anchor": "lab-sessions",
        "permission": "cyberlab:view"
      },
      {
        "id": "M21-08",
        "label": "Virtual Machine Management"
      },
      {
        "id": "M21-09",
        "label": "Container Management"
      },
      {
        "id": "M21-10",
        "label": "Lab Access"
      },
      {
        "id": "M21-11",
        "label": "Lab Usage"
      },
      {
        "id": "M21-12",
        "label": "Resource Quota"
      },
      {
        "id": "M21-13",
        "label": "Practical Evidence"
      },
      {
        "id": "M21-14",
        "label": "Lab Monitoring"
      },
      {
        "id": "M21-15",
        "label": "Lab Reset"
      },
      {
        "id": "M21-16",
        "label": "Emergency Shutdown"
      },
      {
        "id": "M21-17",
        "label": "Lab Costing"
      }
    ]
  },
  {
    "id": "M22",
    "name": "Assessment & Examination",
    "submenus": [
      {
        "id": "M22-01",
        "label": "Question Bank"
      },
      {
        "id": "M22-02",
        "label": "Examination Builder"
      },
      {
        "id": "M22-03",
        "label": "Assessment Schedule"
      },
      {
        "id": "M22-04",
        "label": "Placement Test"
      },
      {
        "id": "M22-05",
        "label": "Formative Assessment"
      },
      {
        "id": "M22-06",
        "label": "Summative Assessment"
      },
      {
        "id": "M22-07",
        "label": "Practical Examination"
      },
      {
        "id": "M22-08",
        "label": "Examination Session"
      },
      {
        "id": "M22-09",
        "label": "Grading Rubric"
      },
      {
        "id": "M22-10",
        "label": "Assessment Review"
      },
      {
        "id": "M22-11",
        "label": "Remedial Examination"
      },
      {
        "id": "M22-12",
        "label": "Examination Result",
        "anchor": "assessment-results",
        "permission": "learning:view"
      },
      {
        "id": "M22-13",
        "label": "Assessment Analytics"
      }
    ]
  },
  {
    "id": "M23",
    "name": "Capstone & Competency Passport",
    "submenus": [
      {
        "id": "M23-01",
        "label": "Capstone Management"
      },
      {
        "id": "M23-02",
        "label": "Project Assignment"
      },
      {
        "id": "M23-03",
        "label": "Project Submission"
      },
      {
        "id": "M23-04",
        "label": "Mentor Assignment"
      },
      {
        "id": "M23-05",
        "label": "Project Review"
      },
      {
        "id": "M23-06",
        "label": "Project Defense"
      },
      {
        "id": "M23-07",
        "label": "Competency Assessment"
      },
      {
        "id": "M23-08",
        "label": "Student Portfolio"
      },
      {
        "id": "M23-09",
        "label": "Digital Badge"
      },
      {
        "id": "M23-10",
        "label": "Competency Passport",
        "anchor": "competency-passport",
        "permission": "learning:view"
      },
      {
        "id": "M23-11",
        "label": "Competency Gap Analysis"
      }
    ]
  },
  {
    "id": "M24",
    "name": "Pricing & Product",
    "submenus": [
      {
        "id": "M24-01",
        "label": "Product Catalog"
      },
      {
        "id": "M24-02",
        "label": "Tuition Pricing"
      },
      {
        "id": "M24-03",
        "label": "Regional Pricing"
      },
      {
        "id": "M24-04",
        "label": "Corporate Pricing"
      },
      {
        "id": "M24-05",
        "label": "Learning Pathway Package"
      },
      {
        "id": "M24-06",
        "label": "Early Bird"
      },
      {
        "id": "M24-07",
        "label": "Group Pricing"
      },
      {
        "id": "M24-08",
        "label": "Scholarship"
      },
      {
        "id": "M24-09",
        "label": "Promo Code"
      },
      {
        "id": "M24-10",
        "label": "Discount Approval"
      },
      {
        "id": "M24-11",
        "label": "Pricing Simulation",
        "anchor": "pricing-simulation",
        "permission": "finance:view"
      },
      {
        "id": "M24-12",
        "label": "Margin Simulation"
      },
      {
        "id": "M24-13",
        "label": "Break-Even Analysis"
      }
    ]
  },
  {
    "id": "M25",
    "name": "Billing Collection & Payment",
    "submenus": [
      {
        "id": "M25-01",
        "label": "Student Invoice",
        "anchor": "invoices",
        "permission": "finance:view"
      },
      {
        "id": "M25-02",
        "label": "Corporate Invoice"
      },
      {
        "id": "M25-03",
        "label": "Installment Plan"
      },
      {
        "id": "M25-04",
        "label": "Payment Gateway"
      },
      {
        "id": "M25-05",
        "label": "Record Verified Tuition Payment",
        "anchor": "tuition-payment-verification",
        "permission": "finance:post"
      },
      {
        "id": "M25-06",
        "label": "Payment Receipt",
        "anchor": "tuition-payment-records",
        "permission": "finance:view"
      },
      {
        "id": "M25-07",
        "label": "Outstanding Receivable (Read Only)",
        "anchor": "outstanding-receivables",
        "permission": "finance:view"
      },
      {
        "id": "M25-08",
        "label": "Collection Reminder"
      },
      {
        "id": "M25-09",
        "label": "Aging Receivable (Read Only)",
        "anchor": "receivable-aging",
        "permission": "finance:view"
      },
      {
        "id": "M25-10",
        "label": "Credit Note"
      },
      {
        "id": "M25-11",
        "label": "Refund",
        "anchor": "refunds",
        "permission": "finance:view"
      },
      {
        "id": "M25-12",
        "label": "Payment Reconciliation (Internal Evidence)",
        "anchor": "payment-evidence",
        "permission": "finance:view"
      },
      {
        "id": "M25-13",
        "label": "Billing History (Read Only)",
        "anchor": "billing-history",
        "permission": "finance:view"
      }
    ]
  },
  {
    "id": "M26",
    "name": "Budget Cost & Class Profitability",
    "submenus": [
      {
        "id": "M26-01",
        "label": "Annual Budget"
      },
      {
        "id": "M26-02",
        "label": "Regional Budget"
      },
      {
        "id": "M26-03",
        "label": "Program Budget"
      },
      {
        "id": "M26-04",
        "label": "Approved Class Budgets",
        "anchor": "class-budgets",
        "permission": "finance:view"
      },
      {
        "id": "M26-05",
        "label": "Class Costing (Read Only)",
        "anchor": "class-costing",
        "permission": "finance:view"
      },
      {
        "id": "M26-06",
        "label": "Trainer Cost (Read Only)",
        "anchor": "class-trainer-cost",
        "permission": "finance:view"
      },
      {
        "id": "M26-07",
        "label": "Lab Cost (Read Only)",
        "anchor": "class-lab-cost",
        "permission": "finance:view"
      },
      {
        "id": "M26-08",
        "label": "Facility Cost (Read Only)",
        "anchor": "class-facility-cost",
        "permission": "finance:view"
      },
      {
        "id": "M26-09",
        "label": "Marketing Cost (Read Only)",
        "anchor": "class-marketing-cost",
        "permission": "finance:view"
      },
      {
        "id": "M26-10",
        "label": "Cost Allocation"
      },
      {
        "id": "M26-11",
        "label": "Budget Approval"
      },
      {
        "id": "M26-12",
        "label": "Budget Realization (Read Only)",
        "anchor": "class-budget-realization",
        "permission": "finance:view"
      },
      {
        "id": "M26-13",
        "label": "Budget Variance (Read Only)",
        "anchor": "class-budget-variance",
        "permission": "finance:view"
      },
      {
        "id": "M26-14",
        "label": "Class Profit & Loss"
      },
      {
        "id": "M26-15",
        "label": "Profitability Forecast"
      }
    ]
  },
  {
    "id": "M27",
    "name": "Partner Settlement",
    "submenus": [
      {
        "id": "M27-01",
        "label": "Partner Commercial Agreement"
      },
      {
        "id": "M27-02",
        "label": "Revenue Sharing Configuration"
      },
      {
        "id": "M27-03",
        "label": "Commission Configuration"
      },
      {
        "id": "M27-04",
        "label": "Partner Revenue"
      },
      {
        "id": "M27-05",
        "label": "Eligible Collection"
      },
      {
        "id": "M27-06",
        "label": "Settlement Calculation",
        "anchor": "settlements",
        "permission": "finance:view"
      },
      {
        "id": "M27-07",
        "label": "Settlement Adjustment"
      },
      {
        "id": "M27-08",
        "label": "Settlement Approval"
      },
      {
        "id": "M27-09",
        "label": "Partner Payable"
      },
      {
        "id": "M27-10",
        "label": "Settlement Payment"
      },
      {
        "id": "M27-11",
        "label": "Settlement Reconciliation"
      },
      {
        "id": "M27-12",
        "label": "Partner Statement"
      },
      {
        "id": "M27-13",
        "label": "Dispute Management"
      }
    ]
  },
  {
    "id": "M28",
    "name": "Academy Finance & Accounting",
    "submenus": [
      {
        "id": "M28-01",
        "label": "Finance Dashboard"
      },
      {
        "id": "M28-02",
        "label": "Chart of Accounts Mapping",
        "anchor": "chart-of-accounts",
        "permission": "finance:view"
      },
      {
        "id": "M28-03",
        "label": "Accounts Receivable"
      },
      {
        "id": "M28-04",
        "label": "Accounts Payable"
      },
      {
        "id": "M28-05",
        "label": "Trainer Payable"
      },
      {
        "id": "M28-06",
        "label": "Partner Payable"
      },
      {
        "id": "M28-07",
        "label": "Sales Commission Payable"
      },
      {
        "id": "M28-08",
        "label": "Cash and Bank"
      },
      {
        "id": "M28-09",
        "label": "Revenue Recognition Review & Status",
        "anchor": "revenue-recognition-register",
        "permission": "finance:view"
      },
      {
        "id": "M28-10",
        "label": "Expense Recognition"
      },
      {
        "id": "M28-11",
        "label": "Journal Entry",
        "anchor": "journals",
        "permission": "finance:view"
      },
      {
        "id": "M28-12",
        "label": "Financial Period Register (Read Only)",
        "anchor": "financial-period-register",
        "permission": "finance:view"
      },
      {
        "id": "M28-13",
        "label": "Financial Closing"
      },
      {
        "id": "M28-14",
        "label": "Financial Statement"
      },
      {
        "id": "M28-15",
        "label": "Bank Reconciliation"
      },
      {
        "id": "M28-16",
        "label": "RTICore Finance Integration",
        "anchor": "finance-outbox",
        "permission": "finance:view"
      }
    ]
  },
  {
    "id": "M29",
    "name": "Certification & Graduation",
    "submenus": [
      {
        "id": "M29-01",
        "label": "Graduation Eligibility"
      },
      {
        "id": "M29-02",
        "label": "Graduation Review"
      },
      {
        "id": "M29-03",
        "label": "Graduation Approval"
      },
      {
        "id": "M29-04",
        "label": "Certificate Template"
      },
      {
        "id": "M29-05",
        "label": "Certificate Issuance"
      },
      {
        "id": "M29-06",
        "label": "Academic Transcript"
      },
      {
        "id": "M29-07",
        "label": "Digital Certificate"
      },
      {
        "id": "M29-08",
        "label": "QR Verification"
      },
      {
        "id": "M29-09",
        "label": "Certificate Correction"
      },
      {
        "id": "M29-10",
        "label": "Certificate Revocation"
      },
      {
        "id": "M29-11",
        "label": "Certificate Registry",
        "anchor": "certificates",
        "permission": "graduation:approve"
      },
      {
        "id": "M29-12",
        "label": "External Certification Record"
      }
    ]
  },
  {
    "id": "M30",
    "name": "Career Center & Talent",
    "submenus": [
      {
        "id": "M30-01",
        "label": "Career Dashboard"
      },
      {
        "id": "M30-02",
        "label": "Student Career Profile"
      },
      {
        "id": "M30-03",
        "label": "CV Builder"
      },
      {
        "id": "M30-04",
        "label": "Career Consultation"
      },
      {
        "id": "M30-05",
        "label": "Interview Preparation"
      },
      {
        "id": "M30-06",
        "label": "Internship Management"
      },
      {
        "id": "M30-07",
        "label": "Employer Management"
      },
      {
        "id": "M30-08",
        "label": "Job Vacancy",
        "anchor": "vacancies",
        "permission": "career:view"
      },
      {
        "id": "M30-09",
        "label": "Job Application"
      },
      {
        "id": "M30-10",
        "label": "Talent Matching"
      },
      {
        "id": "M30-11",
        "label": "Candidate Shortlist"
      },
      {
        "id": "M30-12",
        "label": "Career Outcome"
      },
      {
        "id": "M30-13",
        "label": "Employer Feedback"
      }
    ]
  },
  {
    "id": "M31",
    "name": "Alumni Management",
    "submenus": [
      {
        "id": "M31-01",
        "label": "Alumni Directory"
      },
      {
        "id": "M31-02",
        "label": "My Alumni Profile",
        "anchor": "alumni-profile",
        "permission": "career:view"
      },
      {
        "id": "M31-03",
        "label": "Alumni Community"
      },
      {
        "id": "M31-04",
        "label": "Alumni Event"
      },
      {
        "id": "M31-05",
        "label": "Continuing Education"
      },
      {
        "id": "M31-06",
        "label": "Alumni Referral"
      },
      {
        "id": "M31-07",
        "label": "Alumni Mentoring"
      },
      {
        "id": "M31-08",
        "label": "Tracer Study"
      },
      {
        "id": "M31-09",
        "label": "Employment Tracking"
      },
      {
        "id": "M31-10",
        "label": "Alumni Engagement"
      },
      {
        "id": "M31-11",
        "label": "Alumni Analytics"
      }
    ]
  },
  {
    "id": "M32",
    "name": "Quality Risk & Compliance",
    "submenus": [
      {
        "id": "M32-01",
        "label": "Quality Findings Register",
        "anchor": "quality-findings",
        "permission": "governance:audit"
      },
      {
        "id": "M32-02",
        "label": "Academic Quality Review"
      },
      {
        "id": "M32-03",
        "label": "Trainer Quality Review"
      },
      {
        "id": "M32-04",
        "label": "Partner Audit"
      },
      {
        "id": "M32-05",
        "label": "Student Complaint"
      },
      {
        "id": "M32-06",
        "label": "Incident Management"
      },
      {
        "id": "M32-07",
        "label": "Risk Register"
      },
      {
        "id": "M32-08",
        "label": "Compliance Register"
      },
      {
        "id": "M32-09",
        "label": "Corrective Action"
      },
      {
        "id": "M32-10",
        "label": "Policy Management"
      },
      {
        "id": "M32-11",
        "label": "Internal Audit"
      },
      {
        "id": "M32-12",
        "label": "Data Privacy Management"
      },
      {
        "id": "M32-13",
        "label": "Regulatory Documentation"
      }
    ]
  },
  {
    "id": "M33",
    "name": "Reporting & Business Intelligence",
    "submenus": [
      {
        "id": "M33-01",
        "label": "Executive Reporting"
      },
      {
        "id": "M33-02",
        "label": "Regional Reporting"
      },
      {
        "id": "M33-03",
        "label": "Partner Reporting"
      },
      {
        "id": "M33-04",
        "label": "Sales Reporting"
      },
      {
        "id": "M33-05",
        "label": "Student Reporting"
      },
      {
        "id": "M33-06",
        "label": "Academic Reporting"
      },
      {
        "id": "M33-07",
        "label": "Trainer Reporting"
      },
      {
        "id": "M33-08",
        "label": "Trainer Credits Reporting"
      },
      {
        "id": "M33-09",
        "label": "Trainer Compensation Reporting"
      },
      {
        "id": "M33-10",
        "label": "Financial Reporting"
      },
      {
        "id": "M33-11",
        "label": "Local Cyber Lab Status Report",
        "anchor": "lab-status-report",
        "permission": "governance:audit"
      },
      {
        "id": "M33-12",
        "label": "Career Reporting"
      },
      {
        "id": "M33-13",
        "label": "Custom Report Builder"
      },
      {
        "id": "M33-14",
        "label": "Data Export"
      },
      {
        "id": "M33-15",
        "label": "Forecasting"
      }
    ]
  },
  {
    "id": "M34",
    "name": "AI Academy Intelligence",
    "submenus": [
      {
        "id": "M34-01",
        "label": "AI Academic Advisor"
      },
      {
        "id": "M34-02",
        "label": "AI Cyber Tutor"
      },
      {
        "id": "M34-03",
        "label": "AI Curriculum Assistant"
      },
      {
        "id": "M34-04",
        "label": "AI Question Generator"
      },
      {
        "id": "M34-05",
        "label": "AI Lab Assistant"
      },
      {
        "id": "M34-06",
        "label": "AI Assessment Assistant"
      },
      {
        "id": "M34-07",
        "label": "AI Trainer Recommendation"
      },
      {
        "id": "M34-08",
        "label": "AI Trainer Workload Forecast"
      },
      {
        "id": "M34-09",
        "label": "Student Risk Advisory (Rule Based)",
        "anchor": "student-risk-advisory",
        "permission": "ai:advisory"
      },
      {
        "id": "M34-10",
        "label": "AI Sales Intelligence"
      },
      {
        "id": "M34-11",
        "label": "AI Pricing Assistant"
      },
      {
        "id": "M34-12",
        "label": "AI Financial Forecast"
      },
      {
        "id": "M34-13",
        "label": "AI Career Coach"
      },
      {
        "id": "M34-14",
        "label": "AI Knowledge Management"
      }
    ]
  },
  {
    "id": "M35",
    "name": "System Administration & Integration",
    "submenus": [
      {
        "id": "M35-01",
        "label": "System Configuration"
      },
      {
        "id": "M35-02",
        "label": "Tenant Management"
      },
      {
        "id": "M35-03",
        "label": "User Management"
      },
      {
        "id": "M35-04",
        "label": "Role Management",
        "anchor": "role-registry",
        "permission": "governance:audit"
      },
      {
        "id": "M35-05",
        "label": "Permission Management"
      },
      {
        "id": "M35-06",
        "label": "Approval Workflow Builder"
      },
      {
        "id": "M35-07",
        "label": "Authentication"
      },
      {
        "id": "M35-08",
        "label": "MFA"
      },
      {
        "id": "M35-09",
        "label": "SSO"
      },
      {
        "id": "M35-10",
        "label": "Integration Management"
      },
      {
        "id": "M35-11",
        "label": "API Management"
      },
      {
        "id": "M35-12",
        "label": "Webhook Management"
      },
      {
        "id": "M35-13",
        "label": "Notification Center"
      },
      {
        "id": "M35-14",
        "label": "Feature Flags",
        "anchor": "feature-flags",
        "permission": "governance:audit"
      },
      {
        "id": "M35-15",
        "label": "Security Monitoring"
      },
      {
        "id": "M35-16",
        "label": "Audit Logs",
        "anchor": "audit-events",
        "permission": "governance:audit"
      },
      {
        "id": "M35-17",
        "label": "System Health"
      },
      {
        "id": "M35-18",
        "label": "Backup Management"
      },
      {
        "id": "M35-19",
        "label": "Disaster Recovery"
      },
      {
        "id": "M35-20",
        "label": "Data Retention"
      },
      {
        "id": "M35-21",
        "label": "Data Subject Request"
      },
      {
        "id": "M35-22",
        "label": "Release Management"
      },
      {
        "id": "M35-23",
        "label": "Operational Support"
      }
    ]
  }
];
export function modulesForPortal(portal:PortalDefinition,session:SessionPayload,query=''){
 if(!portal.allowedRoles.includes(session.roleCode))return [];
 const q=query.trim().toLowerCase();
 return MODULE_REGISTRY.filter(m=>portal.modules.includes(m.id)).map(m=>({...m,submenus:m.submenus.filter(s=>s.anchor&&s.permission&&session.permissions.includes(s.permission)&&(!session.isPrivileged||session.mfaVerified)&& (s.id!=='M03-01'||session.isHeadquarters)&& (!['M35-04','M35-14','M35-16'].includes(s.id)||(session.isHeadquarters&&session.mfaVerified))&& (s.id!=='M31-02'||['student','alumni'].includes(session.roleCode))&& (!['M32-01','M33-11'].includes(s.id)||(session.isHeadquarters&&session.mfaVerified&&['super_admin','internal_auditor','quality_assurance_officer','compliance_officer','security_administrator'].includes(session.roleCode)))&& (s.id!=='M34-09'||(session.isHeadquarters&&session.mfaVerified&&session.permissions.includes('governance:audit')))&& (!['M15-10'].includes(s.id)||session.permissions.some(p=>['trainer_timesheet:submit','trainer_timesheet:approve'].includes(p)))&& (s.id!=='M25-05'||session.permissions.includes('finance:view'))&& (!['M25-11'].includes(s.id)||session.permissions.some(p=>['finance:post','refund:approve'].includes(p)))&&(!q||[m.id,m.name,s.label].some(v=>v.toLowerCase().includes(q))))})).filter(m=>m.submenus.length>0);
}
