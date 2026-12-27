import {DomainValidationError} from '@/lib/http/api';
export function assertPostingPeriod(code:string,periods:ReadonlyArray<{isLocked:boolean;startDate:Date;endDate:Date}>,production:boolean){
 if(!/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(code))throw new DomainValidationError('Valid accounting period code required.','ACCOUNTING_PERIOD_INVALID',409);
 if(periods.length>1)throw new DomainValidationError('Duplicate accounting period configuration.','ACCOUNTING_PERIOD_AMBIGUOUS',409);
 if(!periods.length){if(production)throw new DomainValidationError('Configured accounting period required.','ACCOUNTING_PERIOD_REQUIRED',423);return;}
 const p=periods[0]!;
 if(p.isLocked)throw new DomainValidationError('Accounting period is locked. Posting prohibited.','ACCOUNTING_PERIOD_LOCKED',423);
 if(!Number.isFinite(p.startDate.getTime())||!Number.isFinite(p.endDate.getTime())||p.startDate>p.endDate||p.startDate.toISOString().slice(0,7)!==code||p.endDate.toISOString().slice(0,7)!==code)throw new DomainValidationError('Invalid accounting period date configuration.','ACCOUNTING_PERIOD_INVALID',409);
}
