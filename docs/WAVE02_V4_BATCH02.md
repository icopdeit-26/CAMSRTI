# Wave 02 batch 02
Added 11 scoped read-only operational tables from existing APIs with verified schema field names. Removed one invalid AI submenu anchor; AI sample action now labelled and explicitly gated. Approval worklists show actionable items and confirm consequential decisions. Reload no longer unmounts workspace. Existing backend checks preserved. Read-only tables are not complete CRUD. Server-side pagination, centralized cross-domain inbox, notifications, admission/class approval controls, browser and CI verification remain outstanding.

[
  {
    "id": "M03-04",
    "anchor": "partner-contracts",
    "perm": "partner:view",
    "portal": "regional_partner",
    "key": "contracts",
    "cols": [
      "contractNumber",
      "effectiveDate",
      "expiryDate",
      "revenueShareScheme",
      "revenueShareRate",
      "status"
    ]
  },
  {
    "id": "M04-01",
    "anchor": "regional-offices",
    "perm": "partner:view",
    "portal": "regional_partner",
    "key": "offices",
    "cols": [
      "officeCode",
      "name",
      "province",
      "city",
      "classroomCapacity",
      "status"
    ]
  },
  {
    "id": "M11-02",
    "anchor": "specializations",
    "perm": "academic:view",
    "portal": "academic_management",
    "key": "specializations",
    "cols": [
      "code",
      "name",
      "description"
    ]
  },
  {
    "id": "M11-03",
    "anchor": "competency-levels",
    "perm": "academic:view",
    "portal": "academic_management",
    "key": "competencyLevels",
    "cols": [
      "code",
      "name"
    ]
  },
  {
    "id": "M12-06",
    "anchor": "class-schedule",
    "perm": "academic:view",
    "portal": "academic_management",
    "key": "sessions",
    "cols": [
      "title",
      "status"
    ]
  },
  {
    "id": "M15-04",
    "anchor": "trainer-assignments",
    "perm": "trainer:view",
    "portal": "trainer_manager",
    "key": "assignments",
    "cols": [
      "assignmentCode",
      "role",
      "startAt",
      "endAt",
      "plannedHours",
      "status"
    ]
  },
  {
    "id": "M17-02",
    "anchor": "trainer-rate-cards",
    "perm": "trainer_fee:view",
    "portal": "trainer_manager",
    "key": "rateCards",
    "cols": [
      "rateCardCode",
      "status"
    ]
  },
  {
    "id": "M25-06",
    "anchor": "tuition-payment-records",
    "perm": "finance:view",
    "portal": "finance_settlement",
    "key": "payments",
    "cols": [
      "paymentNumber",
      "amount",
      "paymentChannel",
      "paidAt",
      "status"
    ]
  },
  {
    "id": "M28-02",
    "anchor": "chart-of-accounts",
    "perm": "finance:view",
    "portal": "finance_settlement",
    "key": "chartOfAccounts",
    "cols": [
      "accountCode",
      "accountName",
      "accountType",
      "isActive"
    ]
  },
  {
    "id": "M27-06",
    "anchor": "settlements",
    "perm": "finance:view",
    "portal": "finance_settlement",
    "key": "settlements",
    "cols": [
      "settlementNumber",
      "periodCode",
      "status"
    ]
  },
  {
    "id": "M35-04",
    "anchor": "role-registry",
    "perm": "governance:audit",
    "portal": "governance_admin",
    "key": "roles",
    "cols": [
      "code",
      "name",
      "portalKey",
      "isPrivileged",
      "canApproveFinance"
    ]
  }
]
