export type PortalReadResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; message: string };

export function portalReadResult(status: number, body: unknown): PortalReadResult {
  if (status === 401) return { ok: false, message: 'Your session has expired. Sign in again to continue.' };
  if (status === 403) return { ok: false, message: 'This workspace is not available with your current access. Contact your CAMS administrator.' };
  if (status >= 200 && status < 300 && body && typeof body === 'object' && !Array.isArray(body)) {
    const payload = body as { ok?: unknown; data?: unknown };
    if (payload.ok === true && payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
      return { ok: true, data: payload.data as Record<string, unknown> };
    }
  }
  return { ok: false, message: 'Live workspace data could not be loaded. Please retry.' };
}
