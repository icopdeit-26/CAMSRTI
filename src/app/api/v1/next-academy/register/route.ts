import { NextResponse } from 'next/server';
import { withAtomicMutation } from '@/db/atomic';
import { enforceRateLimit, DomainValidationError, apiError } from '@/lib/http/api';
import { AuthorizationError } from '@/lib/security/rbac';
import { nextAcademySchema } from '@/lib/next-academy';
import { registerNextAcademyInterest } from '@/engines/next-academy-intake';

const MAX_BYTES = 8192;
async function readBody(request: Request): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json' || !request.body)
    throw new DomainValidationError('Format formulir tidak valid.', 'INVALID_BODY');
  const reader = request.body.getReader();
  let size = 0;
  const decoder = new TextDecoder();
  let text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); throw new DomainValidationError('Formulir terlalu besar.', 'BODY_TOO_LARGE', 413); }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally { reader.releaseLock(); }
  try { return JSON.parse(text); } catch { throw new DomainValidationError('Format formulir tidak valid.', 'INVALID_BODY'); }
}

export async function POST(request: Request) {
  const correlationId = crypto.randomUUID();
  try {
    // A dedicated same-origin intake: no credentials or personal data cross domains.
    const origin = request.headers.get('origin');
    const expectedOrigin = process.env.NODE_ENV === 'production' ? 'https://cams.rtiinstitute.id' : new URL(request.url).origin;
    if (origin !== expectedOrigin) throw new DomainValidationError('Silakan gunakan formulir resmi.', 'ORIGIN_REQUIRED', 403);
    enforceRateLimit(request, 'crm:lead');
    const parsed = nextAcademySchema.safeParse(await readBody(request));
    if (!parsed.success) throw new DomainValidationError('Periksa data, usia dan persetujuan Anda.', 'INVALID_FORM');
    await withAtomicMutation(db => registerNextAcademyInterest(db, parsed.data, correlationId));
    return NextResponse.json({ ok: true, data: { received: true } }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    // Unknown database errors must not carry query parameters (PII) into API logs.
    return apiError((error instanceof DomainValidationError || error instanceof AuthorizationError) ? error : new DomainValidationError('Pra-pendaftaran belum berhasil. Silakan coba lagi.', 'REGISTRATION_UNAVAILABLE', 503), correlationId);
  }
}
