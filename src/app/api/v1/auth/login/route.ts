import { eq, and, sql } from 'drizzle-orm';
import { z } from 'zod';
import { NextResponse } from 'next/server';
import { getDb, type AppDatabase } from '@/db/client';
import {setTenantContext} from '@/db/tenant-context';
import {
  users,
  tenantMemberships,
  tenants,
  roles,
  rolePermissions,
  permissions,
  userSessions,
} from '@/db/schema';
import {
  SESSION_COOKIE_NAME,
  verifyPassword,
  verifyTotpCode,
  signSessionToken,
  sha256Hex,
  sessionTtlSeconds,
  validBcryptPasswordLength,
} from '@/lib/security/auth';
import { recordAuditEvent } from '@/lib/security/audit';
import {
  apiError,
  apiSuccess,
  enforceSharedLoginLimit,
  getClientIp,
  getCorrelationId,
  DomainValidationError,
} from '@/lib/http/api';

const loginSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(6).max(72).refine(validBcryptPasswordLength),
  totpCode: z.string().max(6).optional(),
  tenantId: z.string().uuid().optional(),
  roleId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    await enforceSharedLoginLimit('ip:'+getClientIp(request),120);
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid login payload.', 'INVALID_LOGIN_PAYLOAD');
    }

    const db = getDb();
    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    await enforceSharedLoginLimit('account:'+normalizedEmail,10);
    const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail));
    if (!user || !user.isActive) {
      throw new DomainValidationError('Invalid email or password.', 'INVALID_CREDENTIALS', 401);
    }

    const passwordValid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!passwordValid) {
      throw new DomainValidationError('Invalid email or password.', 'INVALID_CREDENTIALS', 401);
    }

    let mfaVerified = false;
    if (user.mfaEnabled) {
      if (!parsed.data.totpCode || !user.mfaSecret) {
        return NextResponse.json(
          {
            ok: false,
            correlationId: corrId,
            error: {
              code: 'MFA_CODE_REQUIRED',
              message: 'MFA verification code is required for this account.',
            },
          },
          { status: 401, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      if (!verifyTotpCode(user.mfaSecret, parsed.data.totpCode)) {
        throw new DomainValidationError('Invalid MFA verification code.', 'INVALID_MFA_CODE', 401);
      }
      mfaVerified = true;
    }

    // Only after password and any enrolled TOTP verification. This transaction-local
    // context is consumed by the read-only pre-auth membership candidate policy.
    const memberships = await db.transaction(async tx => {
      await tx.execute(sql`SELECT set_config('app.auth_user_id', ${user.id}, true)`);
      return tx.select({tenantId:tenantMemberships.tenantId,roleId:tenantMemberships.roleId,tenantName:tenants.name,roleName:roles.name,isPrivileged:roles.isPrivileged}).from(tenantMemberships).innerJoin(tenants,eq(tenants.id,tenantMemberships.tenantId)).innerJoin(roles,eq(roles.id,tenantMemberships.roleId)).where(and(eq(tenantMemberships.userId,user.id),eq(tenantMemberships.isActive,true),eq(tenants.status,'active')));
    });

    const candidates = memberships.filter(m => (!parsed.data.tenantId || m.tenantId === parsed.data.tenantId) && (!parsed.data.roleId || m.roleId === parsed.data.roleId));
    const preferred = !parsed.data.tenantId && user.defaultTenantId ? candidates.filter(m => m.tenantId === user.defaultTenantId) : [];
    const eligible = preferred.length ? preferred : candidates;
    if (eligible.length > 1) return NextResponse.json({ok:false,correlationId:corrId,error:{code:'MEMBERSHIP_SELECTION_REQUIRED',message:'Select an authorized tenant and role.'},memberships:eligible.map(({tenantId,roleId,tenantName,roleName})=>({tenantId,roleId,tenantName,roleName}))},{status:409,headers:{'Cache-Control':'no-store'}});
    const membership = eligible[0];
    if (!membership) {
      throw new DomainValidationError('User has no active tenant membership.', 'NO_TENANT_MEMBERSHIP', 403);
    }

    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, membership.tenantId));
    const [role] = await db.select().from(roles).where(eq(roles.id, membership.roleId));
    if (!tenant || tenant.status !== 'active' || !role) {
      throw new DomainValidationError('Tenant or role configuration missing.', 'ROLE_CONFIG_ERROR', 500);
    }

    if ((role.isPrivileged || role.canApproveFinance) && !mfaVerified) {
      throw new DomainValidationError('Privileged accounts require MFA enrollment and verification.', 'MFA_REQUIRED', 403);
    }
    const rpRows = await db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, role.id));

    const permissionCodes = rpRows.map((r) => r.code);
    const sessionId = crypto.randomUUID();
    const ttlSeconds = sessionTtlSeconds();
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    const token = await signSessionToken({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      isHeadquarters: tenant.isHeadquarters,
      roleCode: role.code,
      portalKey: role.portalKey,
      isPrivileged: role.isPrivileged,
      canApproveFinance: role.canApproveFinance,
      approvalAuthorityLimit: role.approvalAuthorityLimit,
      mfaVerified,
      permissions: permissionCodes,
      sessionId,
    });

    await db.transaction(async tx => {
    await setTenantContext(tx as unknown as AppDatabase,tenant.id);
    await tx.insert(userSessions).values({
      id: sessionId,
      userId: user.id,
      tenantId: tenant.id,
      tokenHash: sha256Hex(token),
      mfaVerified,
      ipAddress: getClientIp(request),
      userAgent: request.headers.get('user-agent') ?? null,
      expiresAt,
    });

    await tx.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

    await recordAuditEvent(tx as unknown as ReturnType<typeof getDb>, {
      tenantId: tenant.id,
      actorUserId: user.id,
      actorRole: role.code,
      action: 'auth.login.succeeded',
      entityType: 'user_session',
      entityId: sessionId,
      correlationId: corrId,
      ipAddress: getClientIp(request),
      payload: { email: user.email, roleCode: role.code, mfaVerified },
    });
    });

    const response = apiSuccess(
      {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          roleCode: role.code,
          roleName: role.name,
          portalKey: role.portalKey,
          tenantId: tenant.id,
          tenantName: tenant.name,
          isHeadquarters: tenant.isHeadquarters,
          canApproveFinance: role.canApproveFinance,
          mfaVerified,
        },
        token,
      },
      200,
      corrId
    );

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: ttlSeconds,
    });

    response.headers.set('Cache-Control','no-store');
    return response;
  } catch (err) {
    const response = apiError(err, corrId);
    response.headers.set('Cache-Control','no-store');
    return response;
  }
}
