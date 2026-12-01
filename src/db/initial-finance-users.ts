import {and,eq,inArray} from 'drizzle-orm';
import type {AppDatabase} from './client';
import {withAtomicDatabaseMutation} from './atomic';
import {setTenantContext} from './tenant-context';
import {users,roles,tenants,tenantMemberships,rolePermissions,permissions} from './schema';
import {hashPassword,verifyPassword,verifyTotpCode} from '@/lib/security/auth';
import {recordAuditEvent} from '@/lib/security/audit';
import {initialFinanceUsersInput} from './initial-finance-users-policy';
export async function provisionInitialFinanceUsers(db:AppDatabase,raw:unknown){
 const input=initialFinanceUsersInput.parse(raw);
 return withAtomicDatabaseMutation(db,async tx=>{
  await setTenantContext(tx,input.tenantId);
  const [tenant]=await tx.select().from(tenants).where(and(eq(tenants.id,input.tenantId),eq(tenants.isHeadquarters,true),eq(tenants.status,'active')));
  if(!tenant)throw new Error('Active HQ tenant required');
  const [admin]=await tx.select().from(users).where(and(eq(users.id,input.administrator.userId),eq(users.isActive,true)));
  if(!admin?.mfaEnabled||!admin.mfaSecret||!await verifyPassword(input.administrator.password,admin.passwordHash)||!verifyTotpCode(admin.mfaSecret,input.administrator.code))throw new Error('Administrator authentication failed');
  const adminGrant=await tx.select({id:roles.id}).from(tenantMemberships).innerJoin(roles,eq(roles.id,tenantMemberships.roleId)).innerJoin(rolePermissions,eq(rolePermissions.roleId,roles.id)).innerJoin(permissions,eq(permissions.id,rolePermissions.permissionId)).where(and(eq(tenantMemberships.tenantId,tenant.id),eq(tenantMemberships.userId,admin.id),eq(tenantMemberships.isActive,true),eq(roles.code,'super_admin'),eq(roles.isPrivileged,true),eq(roles.canApproveFinance,false),eq(permissions.code,'system:configure')));
  if(!adminGrant.length)throw new Error('Explicit technical administrator required');
  const codes=input.accounts.map(a=>a.role);
  const financeRoles=await tx.select().from(roles).where(inArray(roles.code,codes));
  if(financeRoles.length!==2)throw new Error('Finance role catalog missing');
  const prior=await tx.select({id:tenantMemberships.id}).from(tenantMemberships).where(and(eq(tenantMemberships.tenantId,tenant.id),inArray(tenantMemberships.roleId,financeRoles.map(r=>r.id))));
  if(prior.length)throw new Error('Initial finance onboarding only; existing memberships require separate workflow');
  const created=[];
  for(const a of input.accounts){
   const role=financeRoles.find(r=>r.code===a.role);
   if(!role||role.canApproveFinance!==(a.role==='national_finance_manager')||role.isPrivileged!==(a.role==='national_finance_manager'))throw new Error('Finance role catalog invalid');
   const grant=await tx.select({code:permissions.code}).from(rolePermissions).innerJoin(permissions,eq(permissions.id,rolePermissions.permissionId)).where(eq(rolePermissions.roleId,role.id));
   const entitlements=new Set(grant.map(g=>g.code));
   if(!entitlements.has('finance:post')||entitlements.has('finance:approve')!==(a.role==='national_finance_manager'))throw new Error('Finance permission catalog invalid');
   if(a.email===admin.email||a.mfaSecret===admin.mfaSecret||!verifyTotpCode(a.mfaSecret,a.mfaCode))throw new Error('Distinct verified new identity required');
   const [exists]=await tx.select({id:users.id}).from(users).where(eq(users.email,a.email));
   if(exists)throw new Error('Existing user cannot be reassigned');
   const [user]=await tx.insert(users).values({email:a.email,fullName:a.fullName,passwordHash:await hashPassword(a.password),mfaEnabled:true,mfaSecret:a.mfaSecret,defaultTenantId:tenant.id}).returning();
   if(!user)throw new Error('User insert failed');
   await tx.insert(tenantMemberships).values({userId:user.id,tenantId:tenant.id,roleId:role.id,isActive:true});
   await recordAuditEvent(tx,{tenantId:tenant.id,actorUserId:admin.id,actorRole:'super_admin',action:'auth.initial_finance_user.provisioned',entityType:'user',entityId:user.id,payload:{roleCode:a.role,approvalReference:input.approvalReference}});
   created.push({userId:user.id,roleCode:a.role});
  }
  return {created};
 });
}
