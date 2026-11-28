import {describe,it,expect} from 'vitest';
import {createDatabase,runSqlMigrations} from '@/db/client';
import {seedEnterpriseDatabase} from '@/db/seed-data';
import {changeMfaWithIndependentApproval} from '@/db/mfa-lifecycle';
import {generateTotpSecret,generateCurrentTotpCode} from '@/lib/security/auth';
import {users} from '@/db/schema';
describe('MFA lifecycle separation of duties',()=>{
 it('rejects self-approval and preserves existing account state',async()=>{
  const c=createDatabase('pglite://memory');
  try{
   await runSqlMigrations(c);await seedEnterpriseDatabase(c.db);
   const all=await c.db.select().from(users);const target=all.find(u=>!u.mfaEnabled)!;
   const {secret}=generateTotpSecret(target.email);
   const actor={userId:target.id,password:'not-used',code:'000000'};
   await expect(changeMfaWithIndependentApproval(c.db,{targetUserId:target.id,tenantId:target.defaultTenantId!,operation:'enroll',approvalReference:'SEC-TEST-01',newSecret:secret,newCode:generateCurrentTotpCode(secret),maker:actor,checker:actor})).rejects.toThrow(/independent approval/);
   expect((await c.db.select().from(users)).find(u=>u.id===target.id)?.mfaEnabled).toBe(false);
  }finally{await c.close();}
 },60000);
});
