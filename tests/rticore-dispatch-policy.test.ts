import {describe,it,expect} from 'vitest';
import {validateReceipt,validateReceiptContinuity,retryDelay,destination} from '@/engines/rticore-dispatch-policy';
const expected={tenantId:'tenant',journalId:'journal',idempotencyKey:'key',payloadHash:'hash'};
const received={ok:true,...expected,receiptId:'receipt',status:'received',remoteJournalId:null};
describe('RTICore docking policy',()=>{
 it('accepts bound acknowledgement',()=>expect(validateReceipt(received,expected).status).toBe('received'));
 it.each(['tenantId','journalId','idempotencyKey','payloadHash'] as const)('rejects mismatched %s',key=>expect(()=>validateReceipt({...received,[key]:'different'},expected)).toThrow());
 it('rejects false reconciliation without GL ID',()=>expect(()=>validateReceipt({...received,status:'reconciled'},expected)).toThrow());
 it('accepts reconciliation with GL ID',()=>expect(validateReceipt({...received,status:'reconciled',remoteJournalId:'GL-1'},expected).status).toBe('reconciled'));
 it.each(['pending_review','rejected','mismatch','reconciled'])('requires the remote journal for %s',status=>expect(()=>validateReceipt({...received,status},expected)).toThrow());
 it('rejects a received-only receipt claiming a journal',()=>expect(()=>validateReceipt({...received,remoteJournalId:'GL-1'},expected)).toThrow());
 it('accepts pending review with journal ID',()=>expect(validateReceipt({...received,status:'pending_review',remoteJournalId:'GL-1'},expected).status).toBe('pending_review'));
 it('backs off exponentially',()=>expect([1,2,3].map(retryDelay)).toEqual([30000,60000,120000]));
 it('caps delay',()=>expect(retryDelay(50)).toBe(3600000));
 it.each(['http://example.test/api/finance/cams-docking','https://user:pass@example.test/api/finance/cams-docking','https://example.test/wrong','https://example.test/api/finance/cams-docking?x=1'])('rejects invalid destination %s',url=>expect(()=>destination(url)).toThrow());
 it('accepts configured HTTPS endpoint',()=>expect(destination('https://rticore.example/api/finance/cams-docking').pathname).toBe('/api/finance/cams-docking'));
});

describe('receipt continuity across retries and reconciliation',()=>{
 const next={receiptId:'receipt',status:'pending_review',remoteJournalId:'GL-1'};
 it('permits first assigned GL and the same identity on subsequent readback',()=>{
  expect(validateReceiptContinuity({receiptId:'receipt',remoteJournalId:null},next)).toEqual(next);
  expect(validateReceiptContinuity({receiptId:'receipt',remoteJournalId:'GL-1'},{...next,status:'reconciled'}).status).toBe('reconciled');
 });
 it.each([{...next,receiptId:'other'},{...next,remoteJournalId:'GL-2'},{...next,status:'received',remoteJournalId:null}])('blocks receipt or journal identity drift',value=>expect(()=>validateReceiptContinuity({receiptId:'receipt',remoteJournalId:'GL-1'},value)).toThrow());
});
