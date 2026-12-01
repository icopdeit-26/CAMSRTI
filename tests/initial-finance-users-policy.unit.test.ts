import {describe,it,expect} from 'vitest';
import {initialFinanceUsersInput} from '@/db/initial-finance-users-policy';
const staff={role:'national_finance_staff',email:'staff@example.invalid',fullName:'Fixture Staff',password:'fixture-only-staff-password',mfaSecret:'A'.repeat(32),mfaCode:'000000'};
const manager={role:'national_finance_manager',email:'manager@example.invalid',fullName:'Fixture Manager',password:'fixture-only-manager-password',mfaSecret:'B'.repeat(32),mfaCode:'000000'};
const input={tenantId:'11111111-1111-4111-8111-111111111111',approvalReference:'TEST-ONLY-APPROVAL',administrator:{userId:'22222222-2222-4222-8222-222222222222',password:'fixture-only-admin-password',code:'000000'},accounts:[staff,manager]};
describe('initial finance onboarding input',()=>{
 it('accepts exactly the two distinct finance roles',()=>expect(initialFinanceUsersInput.safeParse(input).success).toBe(true));
 it('rejects role elevation, repeated role, repeated email, shared passwords and shared MFA seeds',()=>{for(const patch of [{role:'super_admin'},{role:staff.role},{email:staff.email.toUpperCase()},{password:staff.password},{password:input.administrator.password},{mfaSecret:staff.mfaSecret}])expect(initialFinanceUsersInput.safeParse({...input,accounts:[staff,{...manager,...patch}]}).success).toBe(false);});
 it('rejects missing approval and unknown properties',()=>{expect(initialFinanceUsersInput.safeParse({...input,approvalReference:''}).success).toBe(false);expect(initialFinanceUsersInput.safeParse({...input,accounts:[staff,{...manager,canApproveFinance:true}]}).success).toBe(false);});
});
