import { describe, expect, it } from 'vitest';
import { ENTERPRISE_PORTALS } from '@/config/portals';
import { portalAccess } from '@/config/portal-access';
import { ROLE_DEFINITIONS, rolePermMap } from '@/db/rbac-catalog';
import { portalReadResult } from '@/lib/http/portal-read';

const roleSession = (code: string) => {
  const role = ROLE_DEFINITIONS.find(r => r.code === code);
  if (!role) throw new Error('Unknown fixture role');
  return { roleCode: code, permissions: rolePermMap[code] ?? [], isPrivileged: role.isPrivileged,
    canApproveFinance: role.canApproveFinance, mfaVerified: true, isHeadquarters: true };
};
const portal = (key: string) => {
  const entry = ENTERPRISE_PORTALS.find(p => p.key === key);
  if (!entry) throw new Error('Unknown fixture portal');
  return entry;
};

describe('Portal access readiness', () => {
  it('evaluates all 31 catalog roles across all 12 portals without granting access to unmapped roles', () => {
    expect(ROLE_DEFINITIONS).toHaveLength(31);
    expect(ENTERPRISE_PORTALS).toHaveLength(12);
    for (const role of ROLE_DEFINITIONS) {
      const session = roleSession(role.code);
      const open = ENTERPRISE_PORTALS.filter(p => portalAccess(p, session) === 'available');
      expect(open.every(p => p.allowedRoles.includes(role.code))).toBe(true);
      if (session.permissions.length === 0) expect(open).toHaveLength(0);
    }
  });

  it('provides CRM only with an explicit read entitlement and permitted role', () => {
    const sales = roleSession('sales_executive');
    expect(portalAccess(portal('sales_marketing'), sales)).toBe('available');
    expect(portalAccess(portal('sales_marketing'), {...sales, permissions: []})).toBe('permission');
    expect(portalAccess(portal('sales_marketing'), {...sales, roleCode: 'student'})).toBe('role');
    expect(portalAccess(portal('sales_marketing'), roleSession('super_admin'))).toBe('permission');
  });

  it('requires MFA for finance and verified HQ scope for governance', () => {
    const finance = roleSession('national_finance_manager');
    expect(portalAccess(portal('finance_settlement'), finance)).toBe('available');
    expect(portalAccess(portal('finance_settlement'), {...finance, mfaVerified: false})).toBe('mfa');
    const audit = roleSession('internal_auditor');
    expect(portalAccess(portal('governance_admin'), audit)).toBe('available');
    expect(portalAccess(portal('governance_admin'), {...audit, isHeadquarters: false})).toBe('scope');
    expect(portalAccess(portal('governance_admin'), {...audit, mfaVerified: false})).toBe('mfa');
  });

  it('keeps student self-service and specifically granted career access operational', () => {
    expect(portalAccess(portal('student_learning'), roleSession('student'))).toBe('available');
    expect(portalAccess(portal('career_alumni'), roleSession('employer'))).toBe('available');
    expect(portalAccess(portal('career_alumni'), roleSession('national_academic_manager'))).toBe('available');
    expect(portalAccess(portal('career_alumni'), roleSession('alumni'))).toBe('permission');
  });
});

describe('Live workspace read status', () => {
  it('distinguishes a successful empty data set from a failed or malformed response', () => {
    expect(portalReadResult(200, {ok: true, data: {leads: []}})).toEqual({ok: true, data: {leads: []}});
    for (const payload of [null, [], {}, {ok: false, data: {}}, {ok: true}, {ok: true, data: []}]) {
      expect(portalReadResult(200, payload).ok).toBe(false);
    }
    expect(portalReadResult(503, {ok: true, data: {}}).ok).toBe(false);
  });
  it('returns safe actionable messages for expired sessions and missing permissions', () => {
    expect(portalReadResult(401, null)).toMatchObject({ok: false, message: expect.stringContaining('Sign in again')});
    expect(portalReadResult(403, null)).toMatchObject({ok: false, message: expect.stringContaining('administrator')});
    expect(portalReadResult(500, {error: {message: 'internal detail'}})).not.toMatchObject({message: expect.stringContaining('internal detail')});
  });
});
