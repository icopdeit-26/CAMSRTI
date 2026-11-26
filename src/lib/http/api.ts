import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
  checkRateLimit,
  type SessionPayload,
} from '@/lib/security/auth';
import { AuthorizationError } from '@/lib/security/rbac';
import { logEvent } from '@/lib/security/logger';

export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function getRequestSession(request: Request): Promise<SessionPayload | null> {
  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const parsed = await verifySessionToken(token);
      if (parsed) return parsed;
    }
  }
  return getServerSession();
}

export function getCorrelationId(request: Request): string {
  return request.headers.get('x-correlation-id') ?? crypto.randomUUID();
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() ?? '127.0.0.1';
  }
  return request.headers.get('x-real-ip') ?? '127.0.0.1';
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
