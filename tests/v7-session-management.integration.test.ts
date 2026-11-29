import {describe,it,expect} from 'vitest';
import {createDatabase,runSqlMigrations} from '@/db/client';
import {bootstrapProduction} from '@/db/production-bootstrap';
import {generateTotpSecret,generateCurrentTotpCode,hashPassword,type SessionPayload} from '@/lib/security/auth';
import {listOwnSessions,revokeOwnSession} from '@/lib/security/session-management';
import {users,tenants,organizations,userSessions} from '@/db/schema';
import {verifyAuditChain} from '@/lib/security/audit';

describe('V7 self-service session management',()=>{
 it('limits listing and revocation to actor and tenant, records audit and rejects repeat',async()=>{
   const c=createDatabase('pglite://memory');
   try{
     await runSqlMigrations(c);
     const {secret}=generateTotpSecret('session-admin@example.invalid');
     const admin=await bootstrapProduction(c.db,{email:'session-admin@example.invalid',fullName:'Fixture admin',legalName:'Fixture org',
       password:crypto.randomUUID(),mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)});
     const [org]=await c.db.select().from(organizations);
     const [otherTenant]=await c.db.insert(tenants).values({organizationId:org!.id,slug:'other',name:'Other'}).returning();
     const [otherUser]=await c.db.insert(users).values({email:'other@example.invalid',fullName:'Other user',
       passwordHash:await hashPassword(crypto.randomUUID()),defaultTenantId:admin.tenantId}).returning();
     const now=new Date(), future=new Date(now.getTime()+3600000);
     const ids=await c.db.insert(userSessions).values([
       {userId:admin.userId,tenantId:admin.tenantId,tokenHash:'fixture-current',expiresAt:future,mfaVerified:true},
       {userId:admin.userId,tenantId:admin.tenantId,tokenHash:'fixture-own',expiresAt:future,mfaVerified:true},
       {userId:otherUser!.id,tenantId:admin.tenantId,tokenHash:'fixture-other-user',expiresAt:future},
       {userId:admin.userId,tenantId:otherTenant!.id,tokenHash:'fixture-other-tenant',expiresAt:future},
       {userId:admin.userId,tenantId:admin.tenantId,tokenHash:'fixture-expired',expiresAt:new Date(0)}
     ]).returning({id:userSessions.id});
     const actor:SessionPayload={sub:admin.userId,email:'session-admin@example.invalid',fullName:'Fixture admin',
       tenantId:admin.tenantId,tenantSlug:'rti-hq',isHeadquarters:true,roleCode:'super_admin',portalKey:'headquarters',
       isPrivileged:true,canApproveFinance:false,approvalAuthorityLimit:'0.00',mfaVerified:true,permissions:[],sessionId:ids[0]!.id};
     const listed=await listOwnSessions(c.db,actor);
     expect(listed).toHaveLength(2);expect(listed.find(s=>s.current)?.id).toBe(ids[0]!.id);
     expect(listed.every(s=>!('tokenHash' in s))).toBe(true);
     for(const i of [2,3,4])expect(await revokeOwnSession(c.db,actor,ids[i]!.id)).toBe(false);
     expect(await revokeOwnSession(c.db,actor,ids[1]!.id)).toBe(true);
     expect(await revokeOwnSession(c.db,actor,ids[1]!.id)).toBe(false);
     expect(await listOwnSessions(c.db,actor)).toHaveLength(1);
     expect((await verifyAuditChain(c.db)).valid).toBe(true);
   }finally{await c.close();}
 },30000);
});
