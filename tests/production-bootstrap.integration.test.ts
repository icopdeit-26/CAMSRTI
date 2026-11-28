import {describe,it,expect} from 'vitest';
import {createDatabase,runSqlMigrations} from '@/db/client';
import {bootstrapProduction} from '@/db/production-bootstrap';
import {generateTotpSecret,generateCurrentTotpCode,verifyPassword} from '@/lib/security/auth';
import {users,featureFlags,roles,rolePermissions,tenantMemberships,permissions} from '@/db/schema';
describe('Production bootstrap',()=>{it('creates only an MFA administrator and rejects repeat bootstrap',async()=>{
 const db=createDatabase('pglite://memory');
 try{
 await runSqlMigrations(db);
 const {secret}=generateTotpSecret('initial@example.invalid');
 const input={email:'initial@example.invalid',fullName:'Initial administrator',legalName:'Test organization',password:crypto.randomUUID(),mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)};
 await expect(bootstrapProduction(db.db,{...input,mfaCode:'invalid'})).rejects.toThrow();
 expect(await db.db.select().from(users)).toHaveLength(0);
 await bootstrapProduction(db.db,input);
 const rows=await db.db.select().from(users);
 expect(rows).toHaveLength(1);expect(rows[0]?.mfaEnabled).toBe(true);expect(rows[0]?.passwordHash).not.toBe(input.password);
 expect(await verifyPassword(input.password,rows[0]!.passwordHash)).toBe(true);
 const flags=await db.db.select().from(featureFlags);expect(flags).toHaveLength(13);expect(flags.every(f=>!f.isEnabled)).toBe(true);
 const admin=(await db.db.select().from(roles)).find(r=>r.code==='super_admin');expect(admin?.canApproveFinance).toBe(false);
 const memberships=await db.db.select().from(tenantMemberships);expect(memberships).toHaveLength(1);expect(memberships[0]?.roleId).toBe(admin?.id);
 const grants=(await db.db.select().from(rolePermissions)).filter(r=>r.roleId===admin?.id);const codes=(await db.db.select().from(permissions)).filter(p=>grants.some(g=>g.permissionId===p.id)).map(p=>p.code);expect(codes).not.toContain('refund:approve');expect(codes).not.toContain('finance:approve');
 await expect(bootstrapProduction(db.db,input)).rejects.toThrow(/clean migrated database/);
 }finally{await db.close();}
},30000);});
