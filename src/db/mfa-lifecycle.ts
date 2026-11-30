import { and,eq,isNull,sql } from 'drizzle-orm';
import type { AppDatabase } from './client';
import { users,roles,tenants,tenantMemberships,userSessions } from './schema';
import { verifyPassword,verifyTotpCode } from '@/lib/security/auth';
import { recordAuditEvent } from '@/lib/security/audit';
import { setTenantContext } from './tenant-context';

type Approver={userId:string;password:string;code:string};
export type MfaChangeInput={targetUserId:string;tenantId:string;operation:'enroll'|'recover';approvalReference:string;newSecret:string;newCode:string;maker:Approver;checker:Approver};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validCode(secret:string,code:string){try{return /^[0-9]{6}$/.test(code)&&verifyTotpCode(secret,code);}catch{return false;}}
export async function changeMfaWithIndependentApproval(db:AppDatabase,input:MfaChangeInput){
 if(!['enroll','recover'].includes(input.operation)||![input.targetUserId,input.tenantId,input.maker.userId,input.checker.userId].every(id=>uuid.test(id))||new Set([input.targetUserId,input.maker.userId,input.checker.userId]).size!==3||!/^[A-Za-z0-9._/-]{8,120}$/.test(input.approvalReference)||!/^[A-Z2-7]{32,128}$/.test(input.newSecret)||!validCode(input.newSecret,input.newCode))throw new Error('Invalid MFA change or independent approval');
 return db.transaction(async transaction=>{
  const tx=transaction as unknown as AppDatabase;
  await tx.execute(sql`SELECT pg_advisory_xact_lock(20261127,1)`);
  // Account-wide recovery must inspect every membership before applying tenant scope.
  // A runtime subject to membership RLS could otherwise hide a second tenant.
  const visibility=await tx.execute(sql`SELECT row_security_active('public.tenant_memberships'::regclass) AS restricted`);
  const visibilityRows=(Array.isArray(visibility)?visibility:(visibility as {rows?:unknown[]}).rows??[]) as {restricted:boolean}[];
  if(visibilityRows.length!==1||visibilityRows[0]?.restricted!==false)throw new Error('Central identity review requires global membership visibility');
  const [target]=await tx.select().from(users).where(and(eq(users.id,input.targetUserId),eq(users.isActive,true)));
  if(!target||target.mfaEnabled!==(input.operation==='recover')||target.mfaSecret===input.newSecret)throw new Error('Target account or MFA state is invalid');
  const memberships=await tx.select({tenantId:tenantMemberships.tenantId}).from(tenantMemberships).where(and(eq(tenantMemberships.userId,target.id),eq(tenantMemberships.isActive,true)));
  // MFA is account-wide: a single-tenant operator cannot reset a multi-tenant identity.
  if(!memberships.length||memberships.some(m=>m.tenantId!==input.tenantId))throw new Error('Multi-tenant or unassigned target requires central identity review');
  const [tenant]=await tx.select().from(tenants).where(and(eq(tenants.id,input.tenantId),eq(tenants.status,'active')));
  if(!tenant)throw new Error('Active tenant required');
  for(const approver of [input.maker,input.checker]){
   const [actor]=await tx.select().from(users).where(and(eq(users.id,approver.userId),eq(users.isActive,true)));
   if(!actor?.mfaEnabled||!actor.mfaSecret||!await verifyPassword(approver.password,actor.passwordHash)||!validCode(actor.mfaSecret,approver.code))throw new Error('Approver authentication failed');
   const grants=await tx.select({role:roles.code}).from(tenantMemberships).innerJoin(roles,eq(roles.id,tenantMemberships.roleId)).where(and(eq(tenantMemberships.userId,actor.id),eq(tenantMemberships.tenantId,input.tenantId),eq(tenantMemberships.isActive,true)));
   if(!grants.some(g=>['super_admin','security_administrator'].includes(g.role)))throw new Error('Authorized security approver required');
  }
  // Set context only after target scope and both independent approvers are verified.
  await setTenantContext(tx,input.tenantId);
  const changed=await tx.update(users).set({mfaEnabled:true,mfaSecret:input.newSecret,updatedAt:new Date()}).where(and(eq(users.id,target.id),eq(users.mfaEnabled,target.mfaEnabled))).returning();
  if(changed.length!==1)throw new Error('Concurrent MFA state change');
  const revoked=await tx.update(userSessions).set({revokedAt:new Date()}).where(and(eq(userSessions.userId,target.id),isNull(userSessions.revokedAt))).returning();
  await recordAuditEvent(tx,{tenantId:input.tenantId,actorUserId:input.checker.userId,actorRole:'security_approver',action:'auth.mfa.'+input.operation,entityType:'user',entityId:target.id,payload:{makerId:input.maker.userId,approvalReference:input.approvalReference,revokedSessions:revoked.length}});
  return {userId:target.id,revokedSessions:revoked.length};
 });
}
