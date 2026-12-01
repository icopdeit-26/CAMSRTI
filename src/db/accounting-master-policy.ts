import { z } from 'zod';
const account=z.object({accountCode:z.string().regex(/^[A-Za-z0-9_.-]{1,32}$/),accountName:z.string().trim().min(3).max(180),accountType:z.enum(['asset','liability','equity','revenue','expense']),normalBalance:z.enum(['debit','credit'])}).strict();
const approver=z.object({userId:z.string().uuid(),password:z.string().min(1).max(72),code:z.string().regex(/^\d{6}$/)}).strict();
export const accountingMasterInput=z.object({tenantId:z.string().uuid(),approvalReference:z.string().regex(/^[A-Za-z0-9._/-]{8,120}$/),periodCode:z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),accounts:z.array(account).min(1).max(100),maker:approver,checker:approver}).strict().superRefine((d,ctx)=>{
 if(d.maker.userId===d.checker.userId)ctx.addIssue({code:'custom',message:'Independent finance maker and checker required'});
 if(new Set(d.accounts.map(a=>a.accountCode)).size!==d.accounts.length)ctx.addIssue({code:'custom',message:'Duplicate account codes prohibited'});
 const required:Record<string,string>={'1101-CASH-BANK':'asset','1201-AR-TUITION':'asset','2101-TRAINER-PAYABLE':'liability','2301-DEFERRED-REVENUE':'liability','4101-TUITION-REVENUE':'revenue','5101-TRAINER-EXPENSE':'expense'};
 for(const [code,type] of Object.entries(required)){const a=d.accounts.find(x=>x.accountCode===code);if(!a||a.accountType!==type||a.normalBalance!==(['asset','expense'].includes(type)?'debit':'credit'))ctx.addIssue({code:'custom',message:'Required account mapping missing or invalid: '+code});}
});
export type AccountingMasterInput=z.infer<typeof accountingMasterInput>;
export function calendarPeriod(code:string){
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(code))throw new Error('Invalid period');
 const [year,month]=code.split('-').map(Number);
 return {startDate:new Date(Date.UTC(year!,month!-1,1)),endDate:new Date(Date.UTC(year!,month!,1)-1)};
}
export function assertExistingAccount(existing:{accountName:string;accountType:string;normalBalance:string;isActive:boolean},approved:{accountName:string;accountType:string;normalBalance:string}){
 if(!existing.isActive||existing.accountName!==approved.accountName||existing.accountType!==approved.accountType||existing.normalBalance!==approved.normalBalance)throw new Error('Existing account conflicts with approved manifest; separate remediation required');
}
