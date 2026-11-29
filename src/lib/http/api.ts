import { and, eq, isNull, gt } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {withTenantTransaction} from '@/db/tenant-context';
import { userSessions, users, tenants, tenantMemberships, roles, rolePermissions, permissions } from '@/db/schema';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { isIP } from 'node:net';
import { consumeSharedLimit } from '@/lib/security/shared-rate-limit';
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
  sha256Hex,
  checkRateLimit,
  type SessionPayload,
} from '@/lib/security/auth';
import { AuthorizationError } from '@/lib/security/rbac';
import { logEvent } from '@/lib/security/logger';

async function verifyActiveSession(token: string): Promise<SessionPayload | null> {
  const session = await verifySessionToken(token);
  if (!session || !session.sessionId) return null;
  return withTenantTransaction(getDb(),session.tenantId,async db=>{
  const [active] = await db.select({ id: userSessions.id, mfaVerified: userSessions.mfaVerified }).from(userSessions).where(and(
    eq(userSessions.id, session.sessionId), eq(userSessions.userId, session.sub),
    eq(userSessions.tenantId, session.tenantId), eq(userSessions.tokenHash, sha256Hex(token)),
    isNull(userSessions.revokedAt), gt(userSessions.expiresAt, new Date())
  ));
  if (!active || active.mfaVerified !== session.mfaVerified) return null;
  const [current] = await db.select({ user: users, tenant: tenants, role: roles }).from(tenantMemberships)
    .innerJoin(users, eq(users.id, tenantMemberships.userId))
    .innerJoin(tenants, eq(tenants.id, tenantMemberships.tenantId))
    .innerJoin(roles, eq(roles.id, tenantMemberships.roleId))
    .where(and(eq(tenantMemberships.userId, session.sub), eq(tenantMemberships.tenantId, session.tenantId), eq(tenantMemberships.isActive,true), eq(roles.code, session.roleCode)));
  if (!current || !current.user.isActive || current.tenant.status !== 'active') return null;
  if ((current.role.isPrivileged || current.role.canApproveFinance || current.user.mfaEnabled) && (!session.mfaVerified || !current.user.mfaEnabled)) return null;
  const grants = await db.select({code: permissions.code}).from(rolePermissions).innerJoin(permissions,eq(rolePermissions.permissionId,permissions.id)).where(eq(rolePermissions.roleId,current.role.id));
  if (JSON.stringify(grants.map(g=>g.code).sort()) !== JSON.stringify([...session.permissions].sort()) ||
      current.role.isPrivileged !== session.isPrivileged || current.role.canApproveFinance !== session.canApproveFinance ||
      current.role.approvalAuthorityLimit !== session.approvalAuthorityLimit || current.role.portalKey !== session.portalKey ||
      current.tenant.isHeadquarters !== session.isHeadquarters) return null;
  return session;
  });
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyActiveSession(token);
}

export async function getRequestSession(request: Request): Promise<SessionPayload | null> {
  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      return verifyActiveSession(token);
    }
  }
  return getServerSession();
}

export function getCorrelationId(request: Request): string {
  const supplied = request.headers.get('x-correlation-id');
  return supplied && /^[a-zA-Z0-9._-]{1,128}$/.test(supplied) ? supplied : crypto.randomUUID();
}

export function getClientIp(request: Request): string {
  const candidate=process.env.TRUST_PROXY_REAL_IP==='true'?request.headers.get('x-real-ip')?.trim():undefined;
  return candidate && isIP(candidate) ? candidate : 'unknown';
}

export async function enforceSharedLoginLimit(key:string,max:number):Promise<void>{
  const digest=sha256Hex('login:'+key);
  let allowed:boolean;
  try {
    allowed=process.env.NODE_ENV==='production' ? await consumeSharedLimit(getDb(),digest,max,60000) : checkRateLimit(digest,max,60000).allowed;
  } catch {
    throw new AuthorizationError('Rate limit service unavailable.',503,'RATE_LIMIT_UNAVAILABLE');
  }
  if(!allowed)throw new AuthorizationError('Rate limit exceeded. Please retry later.',429,'RATE_LIMITED');
}

export function enforceRateLimit(request: Request, bucketPrefix = 'api'): void {
  const ip = getClientIp(request);
  const res = checkRateLimit(`${bucketPrefix}:${ip}`);
  if (!res.allowed) {
    throw new AuthorizationError('Rate limit exceeded. Please retry later.', 429, 'RATE_LIMITED');
  }
}

export function apiSuccess<T>(data: T, status = 200, correlationId?: string) {
  return NextResponse.json(
    {
      ok: true,
      correlationId: correlationId ?? crypto.randomUUID(),
      data,
    },
    {
      status,
      headers: correlationId ? { 'x-correlation-id': correlationId } : undefined,
    }
  );
}

export function apiError(err: unknown, correlationId?: string) {
  const corrId = correlationId ?? crypto.randomUUID();
  if (err instanceof AuthorizationError) {
    return NextResponse.json(
      {
        ok: false,
        correlationId: corrId,
        error: {
          code: err.errorCode,
          message: err.message,
        },
      },
      { status: err.statusCode, headers: { 'x-correlation-id': corrId } }
    );
  }
  if (err instanceof DomainValidationError) {
    return NextResponse.json(
      {
        ok: false,
        correlationId: corrId,
        error: {
          code: err.code,
          message: err.message,
        },
      },
      { status: err.statusCode, headers: { 'x-correlation-id': corrId } }
    );
  }
  const message = err instanceof Error ? err.message : 'Internal server error';
  logEvent('error', 'Unhandled API error', { correlationId: corrId, message });
  return NextResponse.json(
    {
      ok: false,
      correlationId: corrId,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
      },
    },
    { status: 500, headers: { 'x-correlation-id': corrId } }
  );
}

export class DomainValidationError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(message: string, code = 'VALIDATION_ERROR', statusCode = 400) {
    super(message);
    this.name = 'DomainValidationError';
    this.code = code;
    this.statusCode = statusCode;
  }
}
