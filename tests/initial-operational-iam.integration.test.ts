import {describe,it,expect} from 'vitest';
import {createDatabase,runSqlMigrations} from '@/db/client';
import {bootstrapProduction} from '@/db/production-bootstrap';
import {provisionInitialFinanceUsers} from '@/db/initial-finance-users';
import {provisionInitialAcademicUsers} from '@/db/initial-academic-users';
import {generateTotpSecret,generateCurrentTotpCode,verifyPassword} from '@/lib/security/auth';
import {users,roles,tenantMemberships,auditEvents,featureFlags} from '@/db/schema';

describe('Initial operational IAM acceptance (isolated PGlite)',()=>{
 it('provisions distinct finance and academic actors atomically after bootstrap; rejects partial or repeated onboarding',async()=>{
  const db=createDatabase('pglite://memory');
  try{
   await runSqlMigrations(db);
   const credentials=(email:string)=>{
    const {secret}=generateTotpSecret(email);
    return {email,fullName:'Fixture '+email.split('@')[0],password:crypto.randomUUID(),mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)};
   };
   const admin=credentials('admin@example.invalid');
   const {userId,tenantId}=await bootstrapProduction(db.db,{...admin,legalName:'Isolated test organization'});
   const account=(role:string)=>({...credentials(role+'@example.invalid'),role});
   const finance=[account('national_finance_staff'),account('national_finance_manager')];
   const academic=[account('national_academic_manager'),account('academy_director')];
   const input=(accounts:ReturnType<typeof account>[])=>({tenantId,approvalReference:'FIXTURE-IAM-2026',administrator:{userId,password:admin.password,code:generateCurrentTotpCode(admin.mfaSecret)},accounts:accounts.map(a=>({...a,mfaCode:generateCurrentTotpCode(a.mfaSecret)}))});
   const snapshot=async()=>({users:(await db.db.select().from(users)).length,memberships:(await db.db.select().from(tenantMemberships)).length,audit:(await db.db.select().from(auditEvents)).length});
   const initial=await snapshot();
   expect(initial.users).toBe(1);
   const invalidFinance=input(finance);
   invalidFinance.accounts[1]!.mfaCode='invalid';
   await expect(provisionInitialFinanceUsers(db.db,invalidFinance)).rejects.toThrow();
   expect(await snapshot()).toEqual(initial);
   const financeWrongSecret=input(finance);
   financeWrongSecret.accounts[1]!.mfaSecret=admin.mfaSecret;
   await expect(provisionInitialFinanceUsers(db.db,financeWrongSecret)).rejects.toThrow(/Distinct verified new identity/);
   expect(await snapshot()).toEqual(initial);
   const f=await provisionInitialFinanceUsers(db.db,input(finance));
   expect(f.created).toHaveLength(2);
   const afterFinance=await snapshot();
   expect(afterFinance).toEqual({users:3,memberships:3,audit:initial.audit+2});
   await expect(provisionInitialFinanceUsers(db.db,input(finance))).rejects.toThrow(/existing memberships/);
   expect(await snapshot()).toEqual(afterFinance);
   const wrongAcademic=input(academic);
   wrongAcademic.accounts[1]!.mfaSecret=admin.mfaSecret;
   await expect(provisionInitialAcademicUsers(db.db,wrongAcademic)).rejects.toThrow(/Distinct verified new identity/);
   expect(await snapshot()).toEqual(afterFinance);
   const a=await provisionInitialAcademicUsers(db.db,input(academic));
   expect(a.created).toHaveLength(2);
   expect(await snapshot()).toEqual({users:5,memberships:5,audit:initial.audit+4});
   await expect(provisionInitialAcademicUsers(db.db,input(academic))).rejects.toThrow(/existing memberships/);
   const all=await db.db.select().from(users);
   const memberships=await db.db.select().from(tenantMemberships);
   const catalog=await db.db.select().from(roles);
   for(const fixture of [...finance,...academic]){
    const user=all.find(u=>u.email===fixture.email);
    expect(user?.mfaEnabled).toBe(true);
    expect(user?.mfaSecret).toBe(fixture.mfaSecret);
    expect(await verifyPassword(fixture.password,user!.passwordHash)).toBe(true);
    const member=memberships.find(m=>m.userId===user!.id);
    expect(member?.tenantId).toBe(tenantId);
    expect(member?.roleId).toBe(catalog.find(r=>r.code===fixture.role)?.id);
   }
   expect((await db.db.select().from(featureFlags)).every(f=>!f.isEnabled)).toBe(true);
  }finally{await db.close();}
 },60000);
});
