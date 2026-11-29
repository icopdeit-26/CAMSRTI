import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createDatabase, runSqlMigrations, type AppDatabase } from '@/db/client';
import { seedEnterpriseDatabase } from '@/db/seed-data';
import {
  assertPermission,
  assertTenantAccess,
  assertFinanceApprovalAuthority,
  assertMfaIfPrivileged,
  assertNoSelfApproval,
  sanitizeTrainerForSession,
  trainerReadScope,
  financeReadScope,
  businessReadScope,
} from '@/lib/security/rbac';
import { verifyAuditChain, recordAuditEvent } from '@/lib/security/audit';
import { auditEvents, trainers, tenants } from '@/db/schema';
import { eq,sql } from 'drizzle-orm';
import {readAuthorizedTenantScopes} from '@/db/tenant-context';
import type { SessionPayload } from '@/lib/security/auth';

describe('Security, RBAC, SoD, Tenant Isolation & Audit Integrity', () => {
  let closeDb: () => Promise<void>;
  let db: AppDatabase;
  let hqTenantId: string;
  let jktTenantId: string;
  let sbyTenantId: string;

  beforeAll(async () => {
    const container = createDatabase('pglite://memory');
    db = container.db;
    closeDb = container.close;
    await runSqlMigrations(container);
    await seedEnterpriseDatabase(db);

    const allTenants = await db.select().from(tenants);
    hqTenantId = allTenants.find((t) => t.slug === 'rti-hq')!.id;
    jktTenantId = allTenants.find((t) => t.slug === 'rti-jakarta')!.id;
    sbyTenantId = allTenants.find((t) => t.slug === 'rti-surabaya')!.id;
  });

  afterAll(async () => {
    await closeDb();
  });

  const makeSession = (overrides: Partial<SessionPayload>): SessionPayload => ({
    sub: 'user-1',
    email: 'user@rtiinstitute.id',
    fullName: 'Test User',
    tenantId: jktTenantId,
    tenantSlug: 'rti-jakarta',
    isHeadquarters: false,
    roleCode: 'partner_administrator',
    portalKey: 'regional_partner',
    isPrivileged: false,
    canApproveFinance: false,
    approvalAuthorityLimit: '0.00',
    mfaVerified: true,
    permissions: [],
    sessionId: 'sess-1',
    ...overrides,
  });

  it('blocks cross-tenant access between Jakarta Partner and Surabaya Partner', () => {
    const jktSession = makeSession({ tenantId: jktTenantId, isHeadquarters: false });
    expect(() => assertTenantAccess(jktSession, jktTenantId)).not.toThrow();
    expect(() => assertTenantAccess(jktSession, sbyTenantId)).toThrow(/Cross-tenant access denied/);
  });

  it('allows HQ consolidation read access for authorized HQ managers', () => {
    const hqDirector = makeSession({
      tenantId: hqTenantId,
      isHeadquarters: true,
      roleCode: 'academy_director',
    });
    expect(() =>
      assertTenantAccess(hqDirector, sbyTenantId, { allowHqReadConsolidation: true })
    ).not.toThrow();
  });

  it('enforces Segregation of Duties: Technical Super Admin CANNOT approve finance transactions', () => {
    const superAdmin = makeSession({
      tenantId: hqTenantId,
      isHeadquarters: true,
      roleCode: 'super_admin',
      isPrivileged: true,
      canApproveFinance: false,
      approvalAuthorityLimit: '999999999.00',
    });
    expect(() => assertFinanceApprovalAuthority(superAdmin, 100000)).toThrow(
      /Technical Super Admin cannot approve financial transactions/
    );
  });

  it('enforces Approval Authority Limits on Finance Managers', () => {
    const regionalFinance = makeSession({
      roleCode: 'regional_finance_officer',
      canApproveFinance: true,
      approvalAuthorityLimit: '25000000.00',
    });
    expect(() => assertFinanceApprovalAuthority(regionalFinance, 20000000)).not.toThrow();
    expect(() => assertFinanceApprovalAuthority(regionalFinance, 30000000)).toThrow(
      /exceeds role approval authority limit/
    );
  });

  it('enforces MFA for privileged roles and blocks self-approval', () => {
    const unverifiedPrivileged = makeSession({
      roleCode: 'academy_director',
      isPrivileged: true,
      mfaVerified: false,
    });
    expect(() => assertMfaIfPrivileged(unverifiedPrivileged)).toThrow(/MFA/);
    expect(() => assertNoSelfApproval('user-1', 'user-1', 'trainer fee')).toThrow(
      /Self-approval violation/
    );
  });

  it('redacts sensitive Trainer bank & NPWP fields from unauthorized roles', async () => {
    const [trainer] = await db.select().from(trainers).limit(1);
    expect(trainer?.bankAccountNumber).toBeTruthy();

    const partnerAdmin = makeSession({ roleCode: 'partner_administrator' });
    const redacted = sanitizeTrainerForSession(partnerAdmin, trainer!);
    expect(redacted.bankAccountNumber).toBeNull();
    expect(redacted.taxIdNpwp).toBeNull();

    const financeMgr = makeSession({
      tenantId: hqTenantId,
      isHeadquarters: true,
      roleCode: 'national_finance_manager',
    });
    const visible = sanitizeTrainerForSession(financeMgr, trainer!);
    expect(visible.bankAccountNumber).toBe(trainer!.bankAccountNumber);
  });

  it('restricts national trainer consolidation to explicitly authorized MFA roles',()=>{
    expect(trainerReadScope(makeSession({isHeadquarters:true,roleCode:'partner_administrator'}))).toBe('tenant');
    expect(trainerReadScope(makeSession({isHeadquarters:true,roleCode:'faculty_manager',mfaVerified:false}))).toBe('tenant');
    expect(trainerReadScope(makeSession({isHeadquarters:true,roleCode:'faculty_manager',mfaVerified:true}))).toBe('national');
    expect(trainerReadScope(makeSession({isHeadquarters:true,roleCode:'trainer',mfaVerified:true}))).toBe('personal');
  });

  it('requires explicit finance permission, HQ role and MFA for national finance reads',async()=>{
    const session=makeSession({tenantId:hqTenantId,isHeadquarters:true,roleCode:'national_finance_manager',permissions:['finance:view']});
    expect(financeReadScope(session)).toBe('national');
    expect(financeReadScope({...session,mfaVerified:false})).toBe('tenant');
    expect(financeReadScope({...session,roleCode:'regional_finance_officer'})).toBe('tenant');
    expect(financeReadScope({...session,permissions:[]})).toBe('tenant');
    const actual=await readAuthorizedTenantScopes(db,session,'finance',async(tx,id)=>{
      const result=await tx.execute(sql`SELECT current_setting('app.tenant_id',true) AS tenant`);
      const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as {tenant:string}[];
      expect(rows[0]?.tenant).toBe(id);return id;
    });
    expect(actual).toContain(jktTenantId);expect(actual).toContain(sbyTenantId);
    expect(await readAuthorizedTenantScopes(db,{...session,roleCode:'regional_finance_officer'},'finance',async(_tx,id)=>id)).toEqual([hqTenantId]);
  });

  it('restricts national CRM, admission and academic scope by domain-specific role and verified MFA',()=>{
    const hq=makeSession({tenantId:hqTenantId,isHeadquarters:true,roleCode:'academy_director',permissions:['crm:view','admission:view','academic:view']});
    for(const domain of ['crm','admission','academic'] as const){
      expect(businessReadScope(hq,domain)).toBe('national');
      expect(businessReadScope({...hq,mfaVerified:false},domain)).toBe('tenant');
      expect(businessReadScope({...hq,isHeadquarters:false},domain)).toBe('tenant');
      expect(businessReadScope({...hq,roleCode:'partner_administrator'},domain)).toBe('tenant');
      expect(businessReadScope({...hq,permissions:[]},domain)).toBe('tenant');
    }
  });

  it('requires a dedicated AI advisory permission beyond audit access',()=>{
    expect(()=>assertPermission(makeSession({permissions:['governance:audit']}),'ai:advisory')).toThrow();
    expect(()=>assertPermission(makeSession({permissions:['governance:audit','ai:advisory']}),'ai:advisory')).not.toThrow();
  });

  it('serializes concurrent audit append operations', async () => {
    await Promise.all(Array.from({length:8},(_,i)=>recordAuditEvent(db,{tenantId:hqTenantId,action:'test.concurrent',entityType:'test',payload:{i}})));
    expect((await verifyAuditChain(db)).valid).toBe(true);
  });

  it('maintains tamper-evident SHA-256 audit log chain and detects tampering', async () => {
    await recordAuditEvent(db, {
      tenantId: hqTenantId,
      actorUserId: '00000000-0000-4000-8000-000000000001',
      actorRole: 'academy_director',
      action: 'test.audit.probe',
      entityType: 'system',
      payload: { check: 'ok' },
    });

    const initialCheck = await verifyAuditChain(db);
    expect(initialCheck.valid).toBe(true);
    expect(initialCheck.totalChecked).toBeGreaterThan(0);

    // Simulate tampering on sequence 1
    await db
      .update(auditEvents)
      .set({ action: 'tampered.action' })
      .where(eq(auditEvents.sequenceNumber, 1));

    const tamperedCheck = await verifyAuditChain(db);
    expect(tamperedCheck.valid).toBe(false);
    expect(tamperedCheck.brokenAtSequence).toBe(1);
  });
});
