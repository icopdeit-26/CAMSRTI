import { apiSuccess, getRequestSession, getCorrelationId } from '@/lib/http/api';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  const session = await getRequestSession(request);
  if (!session) {
    return NextResponse.json(
      { ok: false, correlationId: corrId, error: { code: 'UNAUTHORIZED', message: 'No active session' } },
      { status: 401 }
    );
  }
  return apiSuccess({ session }, 200, corrId);
}
