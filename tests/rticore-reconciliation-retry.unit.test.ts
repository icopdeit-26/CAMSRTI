import {describe,it,expect} from 'vitest';
import {reconciliationRetryAt,RECONCILIATION_FAILURE_COOLDOWN_MS,retryDelay} from '@/engines/rticore-dispatch-policy';
describe('RTICORE reconciliation retry policy',()=>{
 it('delays failed reconciliation separately from dispatch retry budget',()=>{const now=new Date('2026-12-03T00:00:00Z');expect(RECONCILIATION_FAILURE_COOLDOWN_MS).toBe(300000);expect(reconciliationRetryAt(now).toISOString()).toBe('2026-12-03T00:05:00.000Z');expect(now.toISOString()).toBe('2026-12-03T00:00:00.000Z');expect(retryDelay(1)).toBe(30000);expect(retryDelay(5)).toBe(480000);});
 it('rejects invalid retry timestamps',()=>{expect(()=>reconciliationRetryAt(new Date('invalid'))).toThrow('Invalid retry time');});
});
