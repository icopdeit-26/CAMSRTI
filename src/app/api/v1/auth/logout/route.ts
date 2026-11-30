import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/security/auth';
import { getRequestSession, getCorrelationId, apiSuccess } from '@/lib/http/api';
import { getDb } from '@/db/client';
import {withTenantTransaction} from '@/db/tenant-context';
import { userSessions } from '@/db/schema';
import { eq } from 'drizzle-orm';

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  const session = await getRequestSession(request);
  if (session?.sessionId) {
    await withTenantTransaction(getDb(),session.tenantId,async db=>{await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(eq(userSessions.id, session.sessionId));});
  }

  const res = apiSuccess({ loggedOut: true }, 200, corrId);
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  const session = await getRequestSession(request);
  if (!session) {
    return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } }, { status: 401 });
  }
  return apiSuccess({ session }, 200, corrId);
}
