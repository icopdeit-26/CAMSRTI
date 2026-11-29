import { desc, sql } from 'drizzle-orm';
import type { AppDatabase } from '@/db/client';
import { auditEvents } from '@/db/schema';
import { sha256Hex } from './auth';
import { redactSensitiveData } from './logger';

const GENESIS_HASH = '0'.repeat(64);

export interface AuditInput {
  tenantId?: string | null;
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  correlationId?: string | null;
  ipAddress?: string | null;
  payload?: Record<string, unknown>;
}

function canonicalStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(',')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b)
    );
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalStringify(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function computeAuditHash(params: {
  sequenceNumber: number;
  tenantId: string | null;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  payloadJson: string;
  previousHash: string;
}): string {
  const canonical = [
    params.sequenceNumber,
    params.tenantId ?? '',
    params.actorUserId ?? '',
    params.action,
    params.entityType,
    params.entityId ?? '',
    params.payloadJson,
    params.previousHash,
  ].join('|');
  return sha256Hex(canonical);
}

/** The existing ledger is globally sequenced. A tenant-filtered subset cannot
 * establish its next sequence or prove its integrity. Fail closed until the
 * dedicated global audit append/verification design is independently certified.
 */
export async function assertGlobalAuditVisibility(db:AppDatabase):Promise<void>{
 const result=await db.execute(sql`SELECT row_security_active('public.audit_events'::regclass) AS restricted`);
 const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as {restricted:boolean}[];
 if(rows[0]?.restricted!==false)throw new Error('Global audit chain unavailable under tenant-filtered visibility');
}

export async function recordAuditEvent(db: AppDatabase, input: AuditInput) {
  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(79132602)`);
    await assertGlobalAuditVisibility(tx as unknown as AppDatabase);
    return appendAuditEvent(tx as unknown as AppDatabase, input);
  });
}

async function appendAuditEvent(db: AppDatabase, input: AuditInput) {
  const latest = await db
    .select({
      sequenceNumber: auditEvents.sequenceNumber,
      eventHash: auditEvents.eventHash,
    })
    .from(auditEvents)
    .orderBy(desc(auditEvents.sequenceNumber))
    .limit(1);

  const prev = latest[0];
  const sequenceNumber = prev ? prev.sequenceNumber + 1 : 1;
  const previousHash = prev ? prev.eventHash : GENESIS_HASH;
  const sanitizedPayload = (redactSensitiveData(input.payload ?? {}) ?? {}) as Record<
    string,
    unknown
  >;
  const payloadJson = canonicalStringify(sanitizedPayload);

  const eventHash = computeAuditHash({
    sequenceNumber,
    tenantId: input.tenantId ?? null,
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    payloadJson,
    previousHash,
  });

  const [created] = await db
    .insert(auditEvents)
    .values({
      sequenceNumber,
      tenantId: input.tenantId ?? null,
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      correlationId: input.correlationId ?? null,
      ipAddress: input.ipAddress ?? null,
      payload: sanitizedPayload,
      previousHash,
      eventHash,
    })
    .returning();

  return created;
}

export async function verifyAuditChain(
  db: AppDatabase
): Promise<{ valid: boolean; totalChecked: number; brokenAtSequence?: number }> {
  await assertGlobalAuditVisibility(db);
  const rows = await db
    .select()
    .from(auditEvents)
    .orderBy(auditEvents.sequenceNumber);

  let expectedPrevious = GENESIS_HASH;
  let expectedSequence = 1;
  for (const row of rows) {
    if (row.sequenceNumber !== expectedSequence++ || row.previousHash !== expectedPrevious) {
      return {
        valid: false,
        totalChecked: rows.length,
        brokenAtSequence: row.sequenceNumber,
      };
    }
    const recomputed = computeAuditHash({
      sequenceNumber: row.sequenceNumber,
      tenantId: row.tenantId,
      actorUserId: row.actorUserId,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      payloadJson: canonicalStringify(row.payload ?? {}),
      previousHash: row.previousHash,
    });
    if (recomputed !== row.eventHash) {
      return {
        valid: false,
        totalChecked: rows.length,
        brokenAtSequence: row.sequenceNumber,
      };
    }
    expectedPrevious = row.eventHash;
  }
  return { valid: true, totalChecked: rows.length };
}
