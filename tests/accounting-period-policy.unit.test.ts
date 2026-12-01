import {describe,it,expect} from 'vitest';
import {assertPostingPeriod} from '@/engines/accounting-period-policy';
const p={isLocked:false,startDate:new Date('2026-12-01T00:00:00Z'),endDate:new Date('2026-12-31T23:59:59Z')};
describe('accounting period posting guard',()=>{
 it('allows a single valid open period',()=>expect(()=>assertPostingPeriod('2026-12',[p],true)).not.toThrow());
 it('rejects missing production periods while preserving disposable development fixtures',()=>{expect(()=>assertPostingPeriod('2026-12',[],true)).toThrow('Configured accounting period required');expect(()=>assertPostingPeriod('2026-12',[],false)).not.toThrow();});
 it('rejects ambiguous, locked or invalid periods',()=>{expect(()=>assertPostingPeriod('2026-12',[p,p],true)).toThrow('Duplicate accounting period');expect(()=>assertPostingPeriod('2026-12',[{...p,isLocked:true}],true)).toThrow('locked');expect(()=>assertPostingPeriod('2026-13',[p],true)).toThrow('Valid accounting period');expect(()=>assertPostingPeriod('2026-12',[{...p,endDate:new Date('2027-01-01')}],true)).toThrow('Invalid accounting period date');expect(()=>assertPostingPeriod('2026-12',[{...p,startDate:new Date('invalid')}],true)).toThrow('Invalid accounting period date');});
});
