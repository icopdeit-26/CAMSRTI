export type BusinessPrerequisites={admin:boolean;program:boolean;cohort:boolean;academic_users:boolean;finance_users:boolean;coa:boolean;period:boolean};
export function evaluateBusinessPrerequisites(checks:BusinessPrerequisites,technical:boolean,audit:boolean):boolean{
 return technical===true&&audit===true&&(['admin','program','cohort','academic_users','finance_users','coa','period'] as const).every(k=>checks[k]===true);
}
