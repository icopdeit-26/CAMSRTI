import { desc, eq, sql } from 'drizzle-orm';
import { createDatabase, type AppDatabase } from '@/db/client';
import { auditEvents } from '@/db/schema';
import { sha256Hex, type SessionPayload } from './auth';
import { AuthorizationError } from './rbac';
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
 * dedicated global read verifier is independently certified.
 */
function resultRows<T>(result:unknown):T[]{
  return (Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as T[];
}
async function hasRestrictedAuditVisibility(db:AppDatabase):Promise<boolean>{
  const rows=resultRows<{restricted:boolean}>(await db.execute(sql`SELECT row_security_active('public.audit_events'::regclass) AS restricted`));
  if(rows.length!==1 || typeof rows[0]?.restricted!=='boolean')throw new Error('Audit visibility could not be established');
  return rows[0].restricted;
}
export async function assertGlobalAuditVisibility(db:AppDatabase):Promise<void>{
  if(await hasRestrictedAuditVisibility(db))throw new Error('Global audit chain unavailable under tenant-filtered visibility');
}

export async function recordAuditEvent(db: AppDatabase, input: AuditInput) {
  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(79132602)`);
    const scoped=tx as unknown as AppDatabase;
    return appendAuditEvent(scoped, input, await hasRestrictedAuditVisibility(scoped));
  });
}

async function appendAuditEvent(db: AppDatabase, input: AuditInput, restricted:boolean) {
  // The restricted gateway has no global payload read API. Its owner is a
  // dedicated NOLOGIN/NOBYPASSRLS role with an explicit table policy.
  const latest = restricted
    ? resultRows<{sequenceNumber:number;eventHash:string}>(await db.execute(sql`SELECT sequence_number AS "sequenceNumber", event_hash AS "eventHash" FROM cams_audit_private.chain_head()`))
    : await db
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

  if(restricted){
    // No tenant context is manufactured from input; the SQL gateway checks
    // the tenant already established by the authorized business transaction.
    const rows=resultRows<{id:string}>(await db.execute(sql`SELECT cams_audit_private.append_event(${JSON.stringify({
      sequence_number:sequenceNumber,tenant_id:input.tenantId??null,actor_user_id:input.actorUserId??null,
      actor_role:input.actorRole??null,action:input.action,entity_type:input.entityType,entity_id:input.entityId??null,
      correlation_id:input.correlationId??null,ip_address:input.ipAddress??null,payload:sanitizedPayload,
      previous_hash:previousHash,event_hash:eventHash,
    })}::jsonb) AS id`));
    if(!rows[0]?.id)throw new Error('Audit append failed');
    const [created]=await db.select().from(auditEvents).where(eq(auditEvents.id,rows[0].id));
    if(!created)throw new Error('Audit append result not visible in tenant scope');
    return created;
  }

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

  return verifyAuditRows(rows);
}

function verifyAuditRows(rows: (typeof auditEvents.$inferSelect)[]): { valid: boolean; totalChecked: number; brokenAtSequence?: number } {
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

/** Isolated global verifier; the normal runtime never gains a global audit SELECT policy. */
async function assertAuditReaderIdentity(db:AppDatabase){
  const rows=resultRows<{safe:boolean}>(await db.execute(sql`
    SELECT current_user='cams_audit_reader'
      AND NOT (r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication)
      AND NOT has_schema_privilege(current_user,'public','CREATE')
      AND NOT pg_has_role(current_user,'cams_audit_gateway','MEMBER')
      AND NOT has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE')
      AND NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind IN ('r','p')
        AND (pg_has_role(current_user,c.relowner,'MEMBER') OR
          (c.relname<>'audit_events' AND has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))))
      AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='audit_events'
        AND policyname='cams_audit_reader_global' AND cmd='SELECT' AND roles=ARRAY['cams_audit_reader'::name] AND qual='true')
      AND has_table_privilege(current_user,'public.audit_events','SELECT') AS safe
    FROM pg_roles r WHERE r.rolname=current_user
  `));
  if(rows.length!==1 || rows[0]?.safe!==true)throw new Error('Independent audit reader privilege validation failed');
}
function auditReaderUrl(){
  const raw=process.env.CAMS_AUDIT_READER_DATABASE_URL;
  const runtime=process.env.DATABASE_URL;
  if(!raw||!runtime)throw new Error('Independent audit reader connection required');
  const readerUrl=new URL(raw),runtimeUrl=new URL(runtime);
  if(readerUrl.username!=='cams_audit_reader'||readerUrl.username===runtimeUrl.username||readerUrl.hostname!==runtimeUrl.hostname||readerUrl.port!==runtimeUrl.port||readerUrl.pathname!==runtimeUrl.pathname)throw new Error('Audit reader must use a separate identity on the same database endpoint');
  return raw;
}
export async function verifyAuditReaderConnection(){
  const reader=createDatabase(auditReaderUrl());
  try{await assertAuditReaderIdentity(reader.db);}finally{await reader.close();}
}
export async function readGovernanceAudit(db:AppDatabase,session:SessionPayload){
  if(!session.isHeadquarters||!session.mfaVerified||!session.permissions.includes('governance:audit')||
    !['super_admin','academy_director','internal_auditor','quality_assurance_officer','compliance_officer','security_administrator'].includes(session.roleCode)){
    throw new AuthorizationError('Explicit verified HQ audit entitlement required.');
  }
  if(!await hasRestrictedAuditVisibility(db)){
    const rows=await db.select().from(auditEvents).orderBy(auditEvents.sequenceNumber);
    return {chainStatus:verifyAuditRows(rows),audits:rows.slice(-50).reverse()};
  }
  const reader=createDatabase(auditReaderUrl());
  try{
    await assertAuditReaderIdentity(reader.db);
    const rows=await reader.db.select().from(auditEvents).orderBy(auditEvents.sequenceNumber);
    return {chainStatus:verifyAuditRows(rows),audits:rows.slice(-50).reverse()};
  }finally{await reader.close();}
}
