import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
  numeric,
  integer,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

export const organizations = pgTable('organizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code', { length: 50 }).notNull().unique(),
  name: varchar('name', { length: 200 }).notNull(),
  legalName: varchar('legal_name', { length: 250 }).notNull(),
  orgType: varchar('org_type', { length: 50 }).notNull(), // headquarters | regional_partner | representative_office
  parentId: uuid('parent_id'),
  taxId: varchar('tax_id', { length: 64 }),
  country: varchar('country', { length: 64 }).notNull().default('Indonesia'),
  province: varchar('province', { length: 100 }),
  city: varchar('city', { length: 100 }),
  address: text('address'),
  status: varchar('status', { length: 32 }).notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const tenants = pgTable('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id')
    .notNull()
    .references(() => organizations.id, { onDelete: 'restrict' }),
  slug: varchar('slug', { length: 80 }).notNull().unique(),
  name: varchar('name', { length: 200 }).notNull(),
  isHeadquarters: boolean('is_headquarters').notNull().default(false),
  regionCode: varchar('region_code', { length: 32 }).notNull().default('NAT'),
  status: varchar('status', { length: 32 }).notNull().default('active'), // pending | active | suspended | offboarded
  settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const partners = pgTable(
  'partners',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    partnerCode: varchar('partner_code', { length: 50 }).notNull().unique(),
    legalEntityName: varchar('legal_entity_name', { length: 250 }).notNull(),
    brandName: varchar('brand_name', { length: 200 }).notNull(),
    classifications: jsonb('classifications').$type<string[]>().notNull().default([]),
    // referral_partner | sales_partner | academic_delivery_partner | regional_representative | university_partner | corporate_academy_partner | strategic_academy_partner | industry_partner | career_partner | certification_partner
    regionalTerritory: varchar('regional_territory', { length: 120 }).notNull(),
    authorizedServices: jsonb('authorized_services').$type<string[]>().notNull().default([]),
    salesTargetAmount: numeric('sales_target_amount', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    operationalCapacity: integer('operational_capacity').notNull().default(0),
    complianceStatus: varchar('compliance_status', { length: 32 }).notNull().default('pending_review'),
    onboardingStatus: varchar('onboarding_status', { length: 32 }).notNull().default('applied'),
    // applied | due_diligence | contract_draft | approved | active | renewal_due | suspended | offboarded
    scorecardRating: numeric('scorecard_rating', { precision: 5, scale: 2 }).default('0.00'),
    contactName: varchar('contact_name', { length: 150 }).notNull(),
    contactEmail: varchar('contact_email', { length: 180 }).notNull(),
    contactPhone: varchar('contact_phone', { length: 50 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_partners_tenant').on(t.tenantId)]
);

export const partnerContracts = pgTable(
  'partner_contracts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'restrict' }),
    contractNumber: varchar('contract_number', { length: 80 }).notNull().unique(),
    effectiveDate: timestamp('effective_date', { withTimezone: true }).notNull(),
    expiryDate: timestamp('expiry_date', { withTimezone: true }).notNull(),
    revenueShareScheme: varchar('revenue_share_scheme', { length: 50 }).notNull(),
    // gross_pct | eligible_net_collection_pct | fixed_per_student | fixed_per_class | tiered | delivery_fee | profit_sharing | hybrid
    revenueShareRate: numeric('revenue_share_rate', { precision: 8, scale: 4 }).notNull(),
    fixedFeeAmount: numeric('fixed_fee_amount', { precision: 18, scale: 2 }).default('0.00'),
    collectionMode: varchar('collection_mode', { length: 32 }).notNull().default('centralized'),
    // centralized | partner_controlled_reconciled
    status: varchar('status', { length: 32 }).notNull().default('draft'), // draft | approved | active | expired | terminated
    approvedBy: uuid('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    termsSummary: text('terms_summary'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_partner_contracts_tenant').on(t.tenantId)]
);

export const regionalOffices = pgTable(
  'regional_offices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    partnerId: uuid('partner_id').references(() => partners.id, { onDelete: 'set null' }),
    officeCode: varchar('office_code', { length: 50 }).notNull().unique(),
    name: varchar('name', { length: 200 }).notNull(),
    province: varchar('province', { length: 100 }).notNull(),
    city: varchar('city', { length: 100 }).notNull(),
    address: text('address').notNull(),
    classroomCapacity: integer('classroom_capacity').notNull().default(30),
    labSeatsCapacity: integer('lab_seats_capacity').notNull().default(20),
    annualBudget: numeric('annual_budget', { precision: 18, scale: 2 }).notNull().default('0.00'),
    regionalSalesTarget: numeric('regional_sales_target', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    status: varchar('status', { length: 32 }).notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_regional_offices_tenant').on(t.tenantId)]
);

export const costCenters = pgTable(
  'cost_centers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    code: varchar('code', { length: 50 }).notNull().unique(),
    name: varchar('name', { length: 180 }).notNull(),
    regionalOfficeId: uuid('regional_office_id').references(() => regionalOffices.id),
    status: varchar('status', { length: 32 }).notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_cost_centers_tenant').on(t.tenantId)]
);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: varchar('email', { length: 180 }).notNull().unique(),
  fullName: varchar('full_name', { length: 200 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  phone: varchar('phone', { length: 50 }),
  isActive: boolean('is_active').notNull().default(true),
  mfaEnabled: boolean('mfa_enabled').notNull().default(false),
  mfaSecret: text('mfa_secret'),
  defaultTenantId: uuid('default_tenant_id').references(() => tenants.id),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const roles = pgTable('roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code', { length: 80 }).notNull().unique(),
  name: varchar('name', { length: 150 }).notNull(),
  portalKey: varchar('portal_key', { length: 64 }).notNull(),
  isPrivileged: boolean('is_privileged').notNull().default(false),
  canApproveFinance: boolean('can_approve_finance').notNull().default(false),
  approvalAuthorityLimit: numeric('approval_authority_limit', { precision: 18, scale: 2 })
    .notNull()
    .default('0.00'),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const permissions = pgTable('permissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code', { length: 120 }).notNull().unique(), // e.g. trainer_fee:approve
  moduleCode: varchar('module_code', { length: 16 }).notNull(), // M01..M35
  action: varchar('action', { length: 32 }).notNull(), // view|create|edit|submit|approve|reject|post|reverse|export|delete|configure|audit
  description: text('description'),
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('uq_role_permission').on(t.roleId, t.permissionId)]
);

export const tenantMemberships = pgTable(
  'tenant_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'restrict' }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_user_tenant_role').on(t.userId, t.tenantId, t.roleId),
    index('idx_memberships_user').on(t.userId),
    index('idx_memberships_tenant').on(t.tenantId),
  ]
);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 128 }).notNull().unique(),
    mfaVerified: boolean('mfa_verified').notNull().default(false),
    ipAddress: varchar('ip_address', { length: 64 }),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_sessions_user').on(t.userId)]
);

export const approvalWorkflows = pgTable(
  'approval_workflows',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    workflowKey: varchar('workflow_key', { length: 80 }).notNull(),
    entityType: varchar('entity_type', { length: 80 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    currentStage: varchar('current_stage', { length: 64 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('pending'),
    requestedBy: uuid('requested_by')
      .notNull()
      .references(() => users.id),
    amount: numeric('amount', { precision: 18, scale: 2 }),
    history: jsonb('history')
      .$type<
        Array<{
          stage: string;
          action: string;
          actorId: string;
          notes?: string;
          timestamp: string;
        }>
      >()
      .notNull()
      .default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_approval_workflows_tenant').on(t.tenantId)]
);

export const featureFlags = pgTable('feature_flags', {
  id: uuid('id').defaultRandom().primaryKey(),
  flagKey: varchar('flag_key', { length: 100 }).notNull().unique(),
  name: varchar('name', { length: 180 }).notNull(),
  description: text('description'),
  isEnabled: boolean('is_enabled').notNull().default(false),
  moduleCode: varchar('module_code', { length: 16 }),
  updatedBy: uuid('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// Tamper-evident append-only audit log with SHA-256 hash chain
export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sequenceNumber: integer('sequence_number').notNull(),
    tenantId: uuid('tenant_id').references(() => tenants.id),
    actorUserId: uuid('actor_user_id'),
    actorRole: varchar('actor_role', { length: 80 }),
    action: varchar('action', { length: 100 }).notNull(),
    entityType: varchar('entity_type', { length: 80 }).notNull(),
    entityId: varchar('entity_id', { length: 120 }),
    correlationId: varchar('correlation_id', { length: 100 }),
    ipAddress: varchar('ip_address', { length: 64 }),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    previousHash: varchar('previous_hash', { length: 64 }).notNull(),
    eventHash: varchar('event_hash', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_audit_tenant').on(t.tenantId),
    index('idx_audit_entity').on(t.entityType, t.entityId),
  ]
);
