import {describe,it,expect} from 'vitest';
import {createDatabase,runSqlMigrations} from '@/db/client';
import {seedEnterpriseDatabase} from '@/db/seed-data';
import {changeMfaWithIndependentApproval} from '@/db/mfa-lifecycle';
import {generateTotpSecret,generateCurrentTotpCode,hashPassword} from '@/lib/security/auth';
import {users,roles,tenantMemberships,userSessions,tenants,organizations} from '@/db/schema';
import {bootstrapProduction} from '@/db/production-bootstrap';
import {eq,sql} from 'drizzle-orm';
import {verifyAuditChain} from '@/lib/security/audit';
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

describe('MFA central identity operations',()=>{
 it('authenticates independent approvers, applies tenant context, revokes sessions and rejects multi-tenant recovery',async()=>{
  const c=createDatabase('pglite://memory');
  try{
   await runSqlMigrations(c);
   const password=crypto.randomUUID();
   const makerSecret=generateTotpSecret('maker@example.invalid').secret;
   const checkerSecret=generateTotpSecret('checker@example.invalid').secret;
   const admin=await bootstrapProduction(c.db,{email:'maker@example.invalid',fullName:'Maker',legalName:'Test academy',
     password,mfaSecret:makerSecret,mfaCode:generateCurrentTotpCode(makerSecret)});
   const catalog=await c.db.select().from(roles);
   const security=catalog.find(r=>r.code==='security_administrator')!;
   const learner=catalog.find(r=>r.code==='student')!;
   expect(security).toBeDefined();expect(learner).toBeDefined();
   const [checker]=await c.db.insert(users).values({email:'checker@example.invalid',fullName:'Checker',
     passwordHash:await hashPassword(password),mfaEnabled:true,mfaSecret:checkerSecret,defaultTenantId:admin.tenantId}).returning();
   const [target]=await c.db.insert(users).values({email:'target@example.invalid',fullName:'Target',
     passwordHash:await hashPassword(crypto.randomUUID()),defaultTenantId:admin.tenantId}).returning();
   await c.db.insert(tenantMemberships).values([
     {userId:checker!.id,tenantId:admin.tenantId,roleId:security.id},
     {userId:target!.id,tenantId:admin.tenantId,roleId:learner.id}
   ]);
   await c.db.insert(userSessions).values({userId:target!.id,tenantId:admin.tenantId,
     tokenHash:'mfa-fixture-session',expiresAt:new Date(Date.now()+3600000)});
   // A real database trigger asserts the tenant context at the sensitive mutation.
   await c.db.execute(sql`
     CREATE FUNCTION cams_test_mfa_context() RETURNS trigger LANGUAGE plpgsql AS $body$
     BEGIN
      IF NEW.mfa_secret IS DISTINCT FROM OLD.mfa_secret AND
         NULLIF(current_setting('app.tenant_id',true),'') IS DISTINCT FROM NEW.default_tenant_id::text
      THEN RAISE EXCEPTION 'MFA tenant context missing'; END IF;
      RETURN NEW;
     END $body$
   `);
   await c.db.execute(sql`CREATE TRIGGER cams_test_mfa_context BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION cams_test_mfa_context()`);
   const fresh=generateTotpSecret('target@example.invalid').secret;
   const input={targetUserId:target!.id,tenantId:admin.tenantId,operation:'enroll' as const,
     approvalReference:'TEST-MFA-APPROVAL-01',newSecret:fresh,newCode:generateCurrentTotpCode(fresh),
     maker:{userId:admin.userId,password,code:generateCurrentTotpCode(makerSecret)},
     checker:{userId:checker!.id,password,code:generateCurrentTotpCode(checkerSecret)}};
   await expect(changeMfaWithIndependentApproval(c.db,{...input,checker:{...input.checker,password:'incorrect'}})).rejects.toThrow(/authentication/);
   expect((await c.db.select().from(users).where(eq(users.id,target!.id)))[0]?.mfaEnabled).toBe(false);
   expect((await c.db.select().from(userSessions).where(eq(userSessions.userId,target!.id)))[0]?.revokedAt).toBeNull();
   const changed=await changeMfaWithIndependentApproval(c.db,input);
   expect(changed.revokedSessions).toBe(1);
   expect((await c.db.select().from(users).where(eq(users.id,target!.id)))[0]?.mfaEnabled).toBe(true);
   expect((await c.db.select().from(userSessions).where(eq(userSessions.userId,target!.id)))[0]?.revokedAt).toBeInstanceOf(Date);
   const recovery=generateTotpSecret('target@example.invalid').secret;
   const recovered=await changeMfaWithIndependentApproval(c.db,{...input,operation:'recover',
     newSecret:recovery,newCode:generateCurrentTotpCode(recovery)});
   expect(recovered.revokedSessions).toBe(0);
   expect((await c.db.select().from(users).where(eq(users.id,target!.id)))[0]?.mfaSecret).toBe(recovery);
   const [org]=await c.db.select().from(organizations);
   const [other]=await c.db.insert(tenants).values({organizationId:org!.id,slug:'other-mfa-tenant',name:'Other'}).returning();
   await c.db.insert(tenantMemberships).values({userId:target!.id,tenantId:other!.id,roleId:learner.id});
   const denied=generateTotpSecret('target@example.invalid').secret;
   await expect(changeMfaWithIndependentApproval(c.db,{...input,operation:'recover',
     newSecret:denied,newCode:generateCurrentTotpCode(denied)})).rejects.toThrow(/Multi-tenant/);
   expect((await c.db.select().from(users).where(eq(users.id,target!.id)))[0]?.mfaSecret).toBe(recovery);
   expect((await verifyAuditChain(c.db)).valid).toBe(true);
  }finally{await c.close();}
 },30000);
});
