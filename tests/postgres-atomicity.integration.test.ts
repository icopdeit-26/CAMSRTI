import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { and, eq, inArray } from 'drizzle-orm';
import { createDatabase, runSqlMigrations } from '@/db/client';
import { selectDueRticoreWork } from '@/engines/rticore-scheduler-selection';
import { withAtomicMutation } from '@/db/atomic';
import { recordTuitionPaymentAndActivateEnrollment } from '@/engines/operations-service';
import { requestRefund } from '@/engines/refund-request-service';
import { seedEnterpriseDatabase } from '@/db/seed-data';
import { generatePartnerSettlement } from '@/engines/enterprise-workflows';
import { rejectTrainerTimesheet } from '@/engines/trainer-request-service';
import { organizations, auditEvents, partnerContracts, users, trainerTimesheets, trainerAssignments, invoices, refunds, enrollments, students, payments, journalEntries, journalLines, integrationOutbox, tenants } from '@/db/schema';
import { recordAuditEvent, verifyAuditChain } from '@/lib/security/audit';

const url=process.env.CAMS_CI_POSTGRES_URL;
describe.skipIf(!url)('Native PostgreSQL transaction and concurrency acceptance',()=>{
 let container:ReturnType<typeof createDatabase>;
 beforeAll(async()=>{
   const target=new URL(url!);
   if(!['localhost','127.0.0.1'].includes(target.hostname)||target.pathname!=='/cams_ci_test')throw new Error('Only an isolated local cams_ci_test database is accepted.');
   container=createDatabase(url);
   await runSqlMigrations(container);
   expect((await seedEnterpriseDatabase(container.db)).seeded).toBe(true);
 },60000);
 afterAll(async()=>{if(container)await container.close();});
 it('serializes concurrent partner settlement requests with one durable winner',async()=>{
   const [contract]=await container.db.select().from(partnerContracts).where(eq(partnerContracts.status,'active')).limit(1);
   const [actor]=await container.db.select().from(users).limit(1);
   const input={partnerId:contract!.partnerId,periodCode:'2099-01',eligibleCollectionAmount:1000000,studentCount:1,actorUserId:actor!.id,actorRole:'national_finance_manager'};
   const results=await Promise.allSettled([generatePartnerSettlement(container.db,input),generatePartnerSettlement(container.db,input)]);
   expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
   expect(results.filter(r=>r.status==='rejected').map(r=>r.reason.code)).toEqual(['DUPLICATE_SETTLEMENT']);
 },60000);
 it('serializes concurrent trainer timesheet rejections and prevents duplicate decision',async()=>{
   const [assignment]=await container.db.select().from(trainerAssignments).where(eq(trainerAssignments.assignmentCode,'TA-JKT-OFI01-01'));
   const actors=await container.db.select().from(users).limit(2);
   const maker=actors[0]!,checker=actors[1]!;
   expect(assignment).toBeDefined();
   const [sheet]=await container.db.insert(trainerTimesheets).values({tenantId:assignment!.tenantId,assignmentId:assignment!.id,trainerId:assignment!.trainerId,activityType:'mentoring',workDate:assignment!.startAt,rawActualHours:'1.00',eligibleHours:'0.00',computedMandays:'0.0000',status:'submitted',submittedBy:maker.id}).returning();
   const input={tenantId:assignment!.tenantId,timesheetId:sheet!.id,userId:checker.id,role:'academy_director'};
   const results=await Promise.allSettled([rejectTrainerTimesheet(container.db,input),rejectTrainerTimesheet(container.db,input)]);
   expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
   expect(results.filter(r=>r.status==='rejected').map(r=>r.reason.code)).toEqual(['TIMESHEET_NOT_REVIEWABLE']);
   expect((await container.db.select().from(trainerTimesheets).where(eq(trainerTimesheets.id,sheet!.id)))[0]?.status).toBe('rejected');
 },60000);
 it('serializes concurrent persisted refund requests for a paid deferred invoice',async()=>{
   const [invoice]=await container.db.select().from(invoices).where(eq(invoices.invoiceNumber,'INV-2026-0001'));
   const [actor]=await container.db.select().from(users).limit(1);
   expect(invoice).toBeDefined();
   await container.db.update(invoices).set({revenueRecognitionStatus:'deferred'}).where(eq(invoices.id,invoice!.id));
   try{
     const input={tenantId:invoice!.tenantId,invoiceId:invoice!.id,amount:Number(invoice!.totalAmount),reason:'Disposable concurrent refund fixture',actorId:actor!.id,role:'national_finance_manager'};
     const results=await Promise.allSettled([requestRefund(container.db,input),requestRefund(container.db,input)]);
     expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
     expect(results.filter(r=>r.status==='rejected').map(r=>r.reason.code)).toEqual(['REFUND_EXISTS']);
     expect(await container.db.select().from(refunds).where(eq(refunds.invoiceId,invoice!.id))).toHaveLength(1);
   }finally{await container.db.update(invoices).set({revenueRecognitionStatus:invoice!.revenueRecognitionStatus}).where(eq(invoices.id,invoice!.id));}
 },60000);
 it('prevents concurrent alternate-key receipt reuse with one payment, journal and outbox',async()=>{
   const db=container.db;
   const [seed]=await db.select().from(enrollments).where(eq(enrollments.enrollmentCode,'ENR-2026-0001'));
   const [actor]=await db.select().from(users).limit(1);
   expect(seed).toBeDefined();
   expect(actor).toBeDefined();
   const key=crypto.randomUUID();
   const [student]=await db.insert(students).values({tenantId:seed!.tenantId,studentNumber:'PG-'+key,fullName:'Disposable concurrency fixture',email:key+'@example.invalid'}).returning();
   const [enrollment]=await db.insert(enrollments).values({tenantId:seed!.tenantId,enrollmentCode:'PG-'+key,studentId:student!.id,cohortId:seed!.cohortId,programId:seed!.programId,contractedTuition:'10.00',netTuition:'10.00'}).returning();
   const [invoice]=await db.insert(invoices).values({tenantId:seed!.tenantId,invoiceNumber:'PG-'+key,enrollmentId:enrollment!.id,studentId:student!.id,cohortId:seed!.cohortId,billToName:'Disposable concurrency fixture',subtotalAmount:'10.00',totalAmount:'10.00',dueDate:new Date()}).returning();
   const receipt='PG-RECEIPT-'+key;
   const input={invoiceId:invoice!.id,amount:1,externalReference:receipt,actorUserId:actor!.id,actorRole:'national_finance_manager'};
   const requests=[{...input,idempotencyKey:key+'-A'},{...input,idempotencyKey:key+'-B',externalReference:' '+receipt+' '}];
   const outcomes=await Promise.allSettled(requests.map(p=>recordTuitionPaymentAndActivateEnrollment(db,p)));
   expect(outcomes.filter(r=>r.status==='fulfilled')).toHaveLength(1);
   expect(outcomes.filter(r=>r.status==='rejected').map(r=>r.reason.code)).toEqual(['DUPLICATE_PAYMENT_REFERENCE']);
   const winner=requests[outcomes.findIndex(r=>r.status==='fulfilled')]!;
   const replay=await recordTuitionPaymentAndActivateEnrollment(db,winner);
   expect(replay.deduplicated).toBe(true);
   const persisted=await db.select().from(payments).where(eq(payments.invoiceId,invoice!.id));
   expect(persisted).toHaveLength(1);
   expect(persisted[0]?.amount).toBe('1.00');
   expect(persisted[0]?.externalReference).toBe(receipt);
   const [partial]=await db.select().from(invoices).where(eq(invoices.id,invoice!.id));
   expect(partial?.paidAmount).toBe('1.00');
   expect(partial?.invoiceStatus).toBe('partially_paid');
   const [updatedEnrollment]=await db.select().from(enrollments).where(eq(enrollments.id,enrollment!.id));
   expect(updatedEnrollment?.paymentStatus).toBe('partial');
   expect(updatedEnrollment?.status).toBe('pending_payment');
   const journals=await db.select().from(journalEntries).where(and(eq(journalEntries.sourceType,'tuition_payment'),eq(journalEntries.sourceId,persisted[0]!.id)));
   expect(journals).toHaveLength(1);
   expect(journals[0]?.totalDebit).toBe('1.00');
   expect(journals[0]?.totalCredit).toBe('1.00');
   expect(await db.select().from(journalLines).where(eq(journalLines.journalEntryId,journals[0]!.id))).toHaveLength(2);
   expect(await db.select().from(integrationOutbox).where(eq(integrationOutbox.idempotencyKey,'OUTBOX-JRN-'+journals[0]!.id))).toHaveLength(1);
 },60000);
 it('selects only eligible RTICORE work, orders due retries, and excludes other tenants',async()=>{
   const now=new Date('2020-01-01T00:10:00Z');
   const at=(minutes:number)=>new Date(now.getTime()+minutes*60000);
   const ids=await container.db.select({id:tenants.id}).from(tenants).limit(2);
   expect(ids).toHaveLength(2);
   const tenantId=ids[0]!.id, other=ids[1]!.id;
   const key=crypto.randomUUID();
   const rollback=new Error('scheduler fixture rollback');
   await expect(container.db.transaction(async tx=>{
     const add=async(label:string,overrides:Partial<typeof integrationOutbox.$inferInsert>={})=>{
       const [row]=await tx.insert(integrationOutbox).values({tenantId,targetSystem:'rticore_finance',eventType:'journal.test',idempotencyKey:key+'-'+label,payload:{},status:'acknowledged',reconciliationStatus:'pending_review',createdAt:at(-30),processedAt:at(-10),...overrides}).returning({id:integrationOutbox.id});
       return row!.id;
     };
     const oldest=await add('oldest',{nextAttemptAt:at(-20)});
     await add('later',{nextAttemptAt:at(-3)});
     await add('future',{nextAttemptAt:at(1)});
     await add('recent',{processedAt:at(-0.5)});
     await add('leased',{leaseExpiresAt:at(1)});
     await add('terminal',{reconciliationStatus:'reconciled'});
     await add('other-tenant',{tenantId:other,nextAttemptAt:at(-29)});
     await add('other-system',{targetSystem:'trainlive',nextAttemptAt:at(-29)});
     const dispatch1=await add('dispatch-old',{status:'failed',nextAttemptAt:at(-25)});
     const dispatch2=await add('dispatch-new',{status:'pending',createdAt:at(-15)});
     await add('dispatch-future',{status:'failed',nextAttemptAt:at(1)});
     await add('dispatch-budget',{status:'failed',attemptCount:5});
     await add('dispatch-leased',{status:'dispatching',leaseExpiresAt:at(1)});
     const selected=await selectDueRticoreWork(tx as unknown as typeof container.db,tenantId,now);
     expect(selected.reconcile.map(r=>r.id)).toEqual([oldest]);
     expect(selected.dispatch.map(r=>r.id)).toEqual([dispatch1,dispatch2]);
     await tx.update(integrationOutbox).set({nextAttemptAt:at(5)}).where(eq(integrationOutbox.id,oldest));
     const next=await selectDueRticoreWork(tx as unknown as typeof container.db,tenantId,now);
     expect(next.reconcile).toHaveLength(1);
     expect(next.reconcile[0]?.id).not.toBe(oldest);
     throw rollback;
   })).rejects.toThrow(rollback.message);
 },60000);
 it('rolls back business data and audit event together',async()=>{
   const code='ROLLBACK-'+crypto.randomUUID();
   await expect(withAtomicMutation(async db=>{
     const [row]=await db.insert(organizations).values({code,name:'Rollback fixture',legalName:'Rollback fixture',orgType:'headquarters'}).returning();
     if (!row) throw new Error('Expected inserted organization row');
     await recordAuditEvent(db,{action:'test.pg.rollback',entityType:'organization',entityId:row.id,payload:{code}});
     throw new Error('Intentional failure');
   },container)).rejects.toThrow('Intentional failure');
   expect(await container.db.select().from(organizations).where(eq(organizations.code,code))).toHaveLength(0);
   const events=await container.db.select().from(auditEvents).where(eq(auditEvents.action,'test.pg.rollback'));
   expect(events.some(e=>e.payload.code===code)).toBe(false);
 });
 it('serializes simultaneous writers and preserves audit hash chain',async()=>{
   const codes=Array.from({length:8},()=> 'CONCURRENT-'+crypto.randomUUID());
   await Promise.all(codes.map(code=>withAtomicMutation(async db=>{
     const [row]=await db.insert(organizations).values({code,name:'Concurrent fixture',legalName:'Concurrent fixture',orgType:'headquarters'}).returning();
     if (!row) throw new Error('Expected inserted organization row');
     await recordAuditEvent(db,{action:'test.pg.concurrent',entityType:'organization',entityId:row.id,payload:{code}});
   },container)));
   expect(await container.db.select().from(organizations).where(inArray(organizations.code,codes))).toHaveLength(codes.length);
   const audit=await verifyAuditChain(container.db);
   expect(audit.valid).toBe(true);
   const events=await container.db.select().from(auditEvents).where(eq(auditEvents.action,'test.pg.concurrent'));
   expect(events.filter(e=>codes.includes(String(e.payload.code)))).toHaveLength(codes.length);
   expect(new Set(events.map(e=>e.sequenceNumber)).size).toBe(events.length);
 },60000);
 it('certifies read/write denial on a staging-only RLS policy using a non-owner role',async()=>{
   const pool=new Pool({connectionString:url});
   const c=await pool.connect();
   try {
     await c.query('BEGIN');
     // Disposable fixture table mirrors the tenant-scoped business columns.
     await c.query('CREATE TABLE cams_rls_probe (id integer PRIMARY KEY, tenant_id uuid NOT NULL)');
     const a=crypto.randomUUID(),b=crypto.randomUUID();
     await c.query('INSERT INTO cams_rls_probe VALUES (1,$1),(2,$2)',[a,b]);
     await c.query('CREATE ROLE cams_acceptance_rls NOLOGIN NOSUPERUSER NOBYPASSRLS');
     await c.query('GRANT USAGE ON SCHEMA public TO cams_acceptance_rls');
     await c.query('GRANT SELECT,UPDATE ON cams_rls_probe TO cams_acceptance_rls');
     const candidate=await readFile('ops/rls-staging-candidate.sql','utf8');
     const invoicePolicy=candidate.slice(candidate.indexOf('ALTER TABLE invoices'),candidate.indexOf('ALTER TABLE payments')).replaceAll('invoices','cams_rls_probe');
     await c.query(invoicePolicy);
     await c.query('SET LOCAL ROLE cams_acceptance_rls');
     await c.query("SELECT set_config('app.tenant_id',$1,true)",[a]);
     expect((await c.query('SELECT id FROM cams_rls_probe')).rows).toEqual([{id:1}]);
     expect((await c.query('UPDATE cams_rls_probe SET id=3 WHERE id=2')).rowCount).toBe(0);
     await c.query('SAVEPOINT forbidden');
     await expect(c.query('UPDATE cams_rls_probe SET tenant_id=$1 WHERE id=1',[b])).rejects.toThrow(/row-level security/i);
     await c.query('ROLLBACK TO SAVEPOINT forbidden');
     await c.query("SELECT set_config('app.tenant_id','',true)");
     expect((await c.query('SELECT id FROM cams_rls_probe')).rowCount).toBe(0);
   } finally {await c.query('ROLLBACK').catch(()=>undefined);c.release();await pool.end();}
 },60000);
 it('serializes standalone audit writers without the API mutation wrapper',async()=>{
   await Promise.all(Array.from({length:8},(_,i)=>recordAuditEvent(container.db,{action:'test.pg.direct_audit',entityType:'test',payload:{i}})));
   expect((await verifyAuditChain(container.db)).valid).toBe(true);
 });

});
