import {z} from 'zod';
const credential=z.string().min(16).refine(s=>Buffer.byteLength(s,'utf8')<=72,'Password exceeds bcrypt byte limit');
const otp=z.string().regex(/^\d{6}$/);
const account=z.object({role:z.enum(['national_finance_staff','national_finance_manager']),email:z.string().trim().toLowerCase().email().max(180),fullName:z.string().trim().min(3).max(200),password:credential,mfaSecret:z.string().regex(/^[A-Z2-7]{32,128}$/),mfaCode:otp}).strict();
export const initialFinanceUsersInput=z.object({tenantId:z.string().uuid(),approvalReference:z.string().regex(/^[A-Za-z0-9._/-]{8,120}$/),administrator:z.object({userId:z.string().uuid(),password:credential,code:otp}).strict(),accounts:z.array(account).length(2)}).strict().superRefine((d,ctx)=>{
 for(const key of ['role','email','password','mfaSecret'] as const){if(new Set(d.accounts.map(a=>a[key])).size!==2)ctx.addIssue({code:'custom',message:'Distinct finance identities and credentials required'});}
 if(d.accounts.some(a=>a.password===d.administrator.password))ctx.addIssue({code:'custom',message:'Administrator credential reuse prohibited'});
});
