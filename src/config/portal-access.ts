import type { PortalDefinition } from './portals';
import type { SessionPayload } from '@/lib/security/auth';

type PortalSession = Pick<SessionPayload, 'roleCode' | 'permissions' | 'isPrivileged' | 'canApproveFinance' | 'isHeadquarters' | 'mfaVerified'>;
export type PortalAccess = 'available' | 'role' | 'permission' | 'mfa' | 'scope';

// Navigation policy only. API handlers remain authoritative for each operation and tenant scope.
// Use the actual revalidated session grants, not the static catalog or an implicit admin wildcard.
const READ_GRANTS: Readonly<Record<string, string>> = {
  headquarters: 'executive:view',
  regional_partner: 'partner:view',
  sales_marketing: 'crm:view',
  admission_student: 'admission:view',
  academic_management: 'academic:view',
  trainer_faculty: 'trainer:view',
  trainer_manager: 'trainer:view',
  cyber_lab_ops: 'cyberlab:view',
  finance_settlement: 'finance:view',
  governance_admin: 'governance:audit',
};
const GOVERNANCE_ROLES = ['super_admin', 'internal_auditor', 'quality_assurance_officer', 'compliance_officer', 'security_administrator'];

export function portalAccess(portal: PortalDefinition, session: PortalSession): PortalAccess {
  if (!portal.allowedRoles.includes(session.roleCode)) return 'role';
  if ((session.isPrivileged || session.canApproveFinance) && !session.mfaVerified) return 'mfa';
  if (portal.key === 'governance_admin') {
    if (!session.isHeadquarters || !GOVERNANCE_ROLES.includes(session.roleCode)) return 'scope';
    if (!session.mfaVerified) return 'mfa';
  }
  // Both workspaces currently load their initial overview from the graduation read service.
  const selfService = ['student', 'alumni', 'employer'].includes(session.roleCode);
  const required = portal.key === 'student_learning' || portal.key === 'career_alumni'
    ? (selfService ? 'career:view' : 'graduation:approve')
    : Object.hasOwn(READ_GRANTS, portal.key) ? READ_GRANTS[portal.key] : undefined;
  return required && session.permissions.includes(required) ? 'available' : 'permission';
}
