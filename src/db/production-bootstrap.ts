import { count, sql } from 'drizzle-orm';
import type { AppDatabase } from './client';
import { organizations, tenants, users, roles, permissions, rolePermissions, tenantMemberships, featureFlags, userSessions } from './schema';
import { ROLE_DEFINITIONS, PERMISSION_DEFINITIONS, rolePermMap } from './rbac-catalog';
import { hashPassword, verifyTotpCode } from '../lib/security/auth';
import { externalIntegrationFlags } from '../lib/security/integration-gates';
import { recordAuditEvent } from '../lib/security/audit';
import { setTenantContext } from './tenant-context';
export interface BootstrapInput {email:string;fullName:string;legalName:string;password:string;mfaSecret:string;mfaCode:string}
export async function bootstrapProduction(db:AppDatabase,input:BootstrapInput){
 const email=input.email.trim().toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>180||!input.fullName.trim()||input.fullName.length>200||!input.legalName.trim()||input.legalName.length>250||input.password.length<16||Buffer.byteLength(input.password,'utf8')>72||!input.mfaSecret||!verifyTotpCode(input.mfaSecret,input.mfaCode))throw new Error('Invalid bootstrap input or MFA verification');
 const passwordHash=await hashPassword(input.password);
 return db.transaction(async transaction=>{
  await transaction.execute(sql`SELECT pg_advisory_xact_lock(79132601)`);
  const tx=transaction as unknown as AppDatabase;
  // Fail closed if RLS would hide existing records from the bootstrap operator.
  await transaction.execute(sql`SET LOCAL row_security = off`);
  for(const table of [organizations,tenants,users,roles,permissions,featureFlags,rolePermissions,tenantMemberships,userSessions]){
   const [row]=await tx.select({n:count()}).from(table);
   if(Number(row?.n)!==0)throw new Error('Bootstrap requires a clean migrated database; existing records will not be modified');
  }
  await transaction.execute(sql`SET LOCAL row_security = on`);
  const [org]=await tx.insert(organizations).values({code:'RTI-HQ',name:'RTI Institute Headquarters',legalName:input.legalName,orgType:'headquarters'}).returning();
  const [tenant]=await tx.insert(tenants).values({organizationId:org!.id,slug:'rti-hq',name:'RTI Institute National HQ',isHeadquarters:true}).returning();
  await setTenantContext(tx,tenant!.id);
  const roleList=await tx.insert(roles).values(ROLE_DEFINITIONS.map(r=>({code:r.code,name:r.name,portalKey:r.portalKey,isPrivileged:r.isPrivileged,canApproveFinance:r.canApproveFinance,approvalAuthorityLimit:r.limit}))).returning();
  const permList=await tx.insert(permissions).values(PERMISSION_DEFINITIONS.map(p=>({code:p.code,moduleCode:p.moduleCode,action:p.action}))).returning();
  for(const [code,grants] of Object.entries(rolePermMap)){
   const role=roleList.find(r=>r.code===code);if(!role)throw new Error('Unknown catalog role');
   for(const grant of grants){const permission=permList.find(p=>p.code===grant);if(!permission)throw new Error('Unknown catalog permission');await tx.insert(rolePermissions).values({roleId:role.id,permissionId:permission.id});}
  }
  const admin=roleList.find(r=>r.code==='super_admin');
  if(!admin||admin.canApproveFinance||!admin.isPrivileged)throw new Error('Invalid administrator role');
  const [user]=await tx.insert(users).values({email,fullName:input.fullName,passwordHash,mfaEnabled:true,mfaSecret:input.mfaSecret,defaultTenantId:tenant!.id}).returning();
  await tx.insert(tenantMemberships).values({userId:user!.id,tenantId:tenant!.id,roleId:admin.id});
  await tx.insert(featureFlags).values(externalIntegrationFlags.map(flagKey=>({flagKey,name:flagKey,isEnabled:false})));
  await recordAuditEvent(tx,{tenantId:tenant!.id,actorUserId:user!.id,actorRole:'super_admin',action:'system.production.bootstrap',entityType:'user',entityId:user!.id,payload:{catalogRoles:roleList.length,catalogPermissions:permList.length}});
  return {userId:user!.id,tenantId:tenant!.id};
 });
}
