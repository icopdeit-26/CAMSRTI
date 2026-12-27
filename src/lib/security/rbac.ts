import { D } from '../money';
import type { SessionPayload } from './auth';

export class AuthorizationError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;

  constructor(message: string, statusCode = 403, errorCode = 'FORBIDDEN') {
    super(message);
    this.name = 'AuthorizationError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

export function assertAuthenticated(
  session: SessionPayload | null
): asserts session is SessionPayload {
  if (!session) {
    throw new AuthorizationError('Authentication required.', 401, 'UNAUTHORIZED');
  }
}

export function assertMfaIfPrivileged(session: SessionPayload): void {
  if (session.isPrivileged && !session.mfaVerified) {
    throw new AuthorizationError(
      'Multi-Factor Authentication (MFA) verification is required for privileged roles.',
      403,
      'MFA_REQUIRED'
    );
  }
}

export function assertPermission(session: SessionPayload, requiredPermission: string): void {
  // Technical super_admin has system administration permissions, NEVER implicit finance approval!
  if (
    session.roleCode === 'super_admin' &&
    !requiredPermission.startsWith('finance:') &&
    !requiredPermission.startsWith('trainer_fee:approve') &&
    !requiredPermission.startsWith('settlement:approve') &&
    !requiredPermission.startsWith('refund:approve')
  ) {
    return;
  }
  if (!session.permissions.includes(requiredPermission)) {
    throw new AuthorizationError(
      `Missing required permission: ${requiredPermission}`,
      403,
      'PERMISSION_DENIED'
    );
  }
}

/**
 * Multi-tenant isolation guard (RG03):
 * Partner/regional tenants CANNOT read or mutate another tenant's records.
 * Only authorized HQ roles with national consolidation scope may view cross-tenant data.
 */
export function assertTenantAccess(
  session: SessionPayload,
  targetTenantId: string,
  options: { allowHqReadConsolidation?: boolean } = {}
): void {
  if (session.tenantId === targetTenantId) {
    return;
  }
  if (
    options.allowHqReadConsolidation &&
    session.isHeadquarters &&
    [
      'super_admin',
      'academy_director',
      'national_academic_manager',
      'national_finance_manager',
      'national_finance_staff',
      'national_sales_manager',
      'partner_manager',
      'faculty_manager',
      'internal_auditor',
      'quality_assurance_officer',
      'compliance_officer',
    ].includes(session.roleCode)
  ) {
    return;
  }
  throw new AuthorizationError(
    'Cross-tenant access denied: tenant boundary violation.',
    403,
    'TENANT_ISOLATION_VIOLATION'
  );
}

/**
 * Segregation of Duties for Financial Approvals (Section 11.2 & Section 13):
 * - Super Admin (technical) is explicitly barred from automatic finance approval.
 * - Actor must have canApproveFinance === true and sufficient approvalAuthorityLimit.
 */
export function assertFinanceApprovalAuthority(
  session: SessionPayload,
  amount: string | number
): void {
  if (session.roleCode === 'super_admin') {
    throw new AuthorizationError(
      'Segregation of duties violation: Technical Super Admin cannot approve financial transactions.',
      403,
      'SOD_SUPER_ADMIN_FINANCE_BLOCKED'
    );
  }
  if (!session.canApproveFinance) {
    throw new AuthorizationError(
      `Role ${session.roleCode} does not hold financial approval authority.`,
      403,
      'FINANCE_APPROVAL_DENIED'
    );
  }
  const limit = D(session.approvalAuthorityLimit);
  const requested = D(amount);
  if (requested.gt(limit)) {
    throw new AuthorizationError(
      `Amount ${requested.toFixed(2)} exceeds role approval authority limit (${limit.toFixed(2)}).`,
      403,
      'APPROVAL_LIMIT_EXCEEDED'
    );
  }
}

/**
 * Maker-Checker / Self-Approval Prevention (Section 8.7 & Section 11.2)
 */
export function assertNoSelfApproval(
  actorUserId: string,
  subjectOrMakerUserId: string | null | undefined,
  context = 'transaction'
): void {
  if (subjectOrMakerUserId && actorUserId === subjectOrMakerUserId) {
    throw new AuthorizationError(
      `Self-approval violation: actor cannot approve their own ${context}.`,
      403,
      'SELF_APPROVAL_PROHIBITED'
    );
  }
}

/**
 * Field-level privacy control for Trainer bank & tax records (Section 6 M14 & Section 13)
 */
export function canViewTrainerSensitiveFinancialData(
  session: SessionPayload,
  trainerUserId: string | null
): boolean {
  if (trainerUserId && session.sub === trainerUserId) return true;
  return [
    'national_finance_manager',
    'national_finance_staff',
    'faculty_manager',
    'academy_director',
    'internal_auditor',
  ].includes(session.roleCode);
}

export function sanitizeTrainerForSession<
  T extends {
    userId?: string | null;
    bankName?: string | null;
    bankAccountNumber?: string | null;
    bankAccountHolder?: string | null;
    taxIdNpwp?: string | null;
  },
>(session: SessionPayload, trainer: T): T {
  if (canViewTrainerSensitiveFinancialData(session, trainer.userId ?? null)) {
    return trainer;
  }
  return {
    ...trainer,
    bankName: null,
    bankAccountNumber: null,
    bankAccountHolder: null,
    taxIdNpwp: null,
  };
}

export function trainerReadScope(session:SessionPayload): 'personal'|'national'|'tenant' {
  if(session.portalKey==='trainer_faculty'||['trainer','lead_trainer','lab_instructor','teaching_assistant','mentor','assessor','examination_proctor','co_trainer','sme','associate_trainer','external_trainer'].includes(session.roleCode)) return 'personal';
  if(session.isHeadquarters && session.mfaVerified && ['academy_director','faculty_manager','national_academic_manager','national_finance_manager','national_finance_staff','internal_auditor'].includes(session.roleCode))return 'national';
  return 'tenant';
}

/** Explicit national finance read entitlement; HQ membership alone is insufficient. */
export function financeReadScope(session:SessionPayload): 'national'|'tenant' {
 return session.isHeadquarters && session.mfaVerified && session.permissions.includes('finance:view') &&
 ['academy_director','national_finance_manager','national_finance_staff','internal_auditor'].includes(session.roleCode)?'national':'tenant';
}

/** National reads require a verified HQ session and a domain-specific entitlement. */
export function executiveReadScope(session:SessionPayload):'national'|'tenant' {
 return session.isHeadquarters&&session.mfaVerified&&session.permissions.includes('executive:view')&&['super_admin','academy_director','national_academic_manager','national_finance_manager'].includes(session.roleCode)?'national':'tenant';
}

export function businessReadScope(session:SessionPayload,domain:'crm'|'admission'|'academic'): 'national'|'tenant' {
 const rules={crm:{permission:'crm:view',roles:['academy_director','national_sales_manager']},admission:{permission:'admission:view',roles:['academy_director','national_academic_manager']},academic:{permission:'academic:view',roles:['academy_director','national_academic_manager']}} as const;
 const rule=rules[domain];
 return session.isHeadquarters&&session.mfaVerified&&session.permissions.includes(rule.permission)&&(rule.roles as readonly string[]).includes(session.roleCode)?'national':'tenant';
}
