import {afterEach,describe,expect,it,vi} from 'vitest';
import {executeFinanceDispatch} from '@/engines/rticore-dispatch-service';
import {envelopeHash,journalEnvelope} from '@/engines/cams-journal-contract';
const mocks=vi.hoisted(()=>({atomic:vi.fn(),tenant:vi.fn(),audit:vi.fn()}));
vi.mock('@/db/atomic',()=>({withAtomicMutation:mocks.atomic}));
vi.mock('@/db/tenant-context',()=>({setTenantContext:mocks.tenant}));
vi.mock('@/lib/security/audit',()=>({recordAuditEvent:mocks.audit}));
const tenantId='11111111-1111-4111-8111-111111111111';
const journalId='22222222-2222-4222-8222-222222222222';
const outboxId='33333333-3333-4333-8333-333333333333';
const actor={tenantId,userId:null,role:'rticore_retry_scheduler',canReset:false};
const outbox={id:outboxId,idempotencyKey:'OUTBOX-JRN-'+journalId,status:'pending',attemptCount:0,payloadHash:null,leaseExpiresAt:null,nextAttemptAt:null,externalReference:null,remoteJournalId:null};
const journal={id:journalId,tenantId,periodCode:'2026-12',sourceType:'tuition_payment',journalNumber:'JRN-TEST',totalDebit:'100.00',totalCredit:'100.00'};
const lines=[{accountCode:'CASH',costCenterId:null,debitAmount:'100.00',creditAmount:'0.00'},{accountCode:'AR',costCenterId:null,debitAmount:'0.00',creditAmount:'100.00'}];
function configure(){
 vi.stubEnv('FEATURE_RTICORE_FINANCE_SYNC','true');
 vi.stubEnv('RTICORE_FINANCE_API_TOKEN','test-fixture-not-real-credential-000000000');
 vi.stubEnv('RTICORE_FINANCE_API_URL','https://example.invalid/api/finance/cams-docking');
}
function transaction(rows:unknown[][],events:string[]){
 const select=vi.fn(()=>{events.push('query');const result=rows.shift();if(!result)throw Error('Unexpected select');const promise=Promise.resolve(result);return {from:()=>({where:()=>Object.assign(promise,{orderBy:()=>promise})})};});
 const update=vi.fn(()=>{events.push('update');return {set:()=>({where:()=>Promise.resolve([])})};});
 return {select,update};
}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.resetAllMocks();});
describe('RTICORE dispatch tenant transaction boundary',()=>{
 it('sets the tenant before all reads and writes in both lease and acknowledgement transactions',async()=>{
  configure();const events:string[]=[];
  const tx1=transaction([[{isEnabled:true}],[outbox],[journal],lines],events);
  const tx2=transaction([[outbox]],events);
  const txs=[tx1,tx2];
  mocks.atomic.mockImplementation(async(work:(db:unknown)=>Promise<unknown>)=>{events.push('begin');return work(txs.shift());});
  mocks.tenant.mockImplementation(async()=>{events.push('tenant');});
  vi.stubGlobal('fetch',vi.fn(async(_url:unknown,init:RequestInit)=>{
   events.push('remote');const e=journalEnvelope(JSON.parse(String(init.body)));
   return Response.json({ok:true,tenantId:e.tenantId,journalId:e.journalId,idempotencyKey:e.idempotencyKey,payloadHash:envelopeHash(e),receiptId:'fixture-receipt',status:'pending_review',remoteJournalId:'fixture-draft'});
  }));
  const result=await executeFinanceDispatch(actor,{action:'dispatch',outboxId});
  expect(result.data.status).toBe('acknowledged');
  expect(mocks.tenant.mock.calls).toEqual([[tx1,tenantId],[tx2,tenantId]]);
  expect(events).toEqual(['begin','tenant','query','query','query','query','update','remote','begin','tenant','query','update']);
  expect(mocks.audit).toHaveBeenCalledOnce();
 });
 it('fails before any query or outbound request when the tenant context fails',async()=>{
  configure();const tx=transaction([],[]);
  mocks.atomic.mockImplementation(async(work:(db:unknown)=>Promise<unknown>)=>work(tx));
  mocks.tenant.mockRejectedValue(new Error('Invalid tenant context'));
  const remote=vi.fn();vi.stubGlobal('fetch',remote);
  await expect(executeFinanceDispatch(actor,{action:'dispatch',outboxId})).rejects.toThrow('Invalid tenant context');
  expect(tx.select).not.toHaveBeenCalled();expect(remote).not.toHaveBeenCalled();
 });
});
