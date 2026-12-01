import {and,eq} from 'drizzle-orm';
import type {AppDatabase} from './client';
import {withAtomicDatabaseMutation} from './atomic';
import {setTenantContext} from './tenant-context';
import {accountingPeriods,chartOfAccounts,users,tenants,roles,tenantMemberships,rolePermissions,permissions} from './schema';
import {verifyPassword,verifyTotpCode} from '@/lib/security/auth';
import {recordAuditEvent} from '@/lib/security/audit';
import {accountingMasterInput,calendarPeriod,assertExistingAccount} from './accounting-master-policy';
export async function provisionAccountingMaster(db:AppDatabase,raw:unknown){
 const input=accountingMasterInput.parse(raw);
 return withAtomicDatabaseMutation(db,async tx=>{
  await setTenantContext(tx,input.tenantId);
  const [tenant]=await tx.select().from(tenants).where(and(eq(tenants.id,input.tenantId),eq(tenants.status,'active'),eq(tenants.isHeadquarters,true)));
  if(!tenant)throw new Error('Active HQ tenant required for global COA provisioning');
  for(const [actor,role,permission] of [[input.maker,'national_finance_staff','finance:post'],[input.checker,'national_finance_manager','finance:approve']] as const){
   const [u]=await tx.select().from(users).where(and(eq(users.id,actor.userId),eq(users.isActive,true)));
   if(!u?.mfaEnabled||!u.mfaSecret||!await verifyPassword(actor.password,u.passwordHash)||!verifyTotpCode(u.mfaSecret,actor.code))throw new Error('Finance approver authentication failed');
   const grants=await tx.select({id:permissions.id}).from(tenantMemberships).innerJoin(roles,eq(roles.id,tenantMemberships.roleId)).innerJoin(rolePermissions,eq(rolePermissions.roleId,roles.id)).innerJoin(permissions,eq(permissions.id,rolePermissions.permissionId)).where(and(eq(tenantMemberships.tenantId,input.tenantId),eq(tenantMemberships.userId,u.id),eq(tenantMemberships.isActive,true),eq(roles.code,role),eq(permissions.code,permission)));
   if(!grants.length)throw new Error('Finance approval entitlement required');
  }
  let createdAccounts=0;
  for(const account of input.accounts){
   const [existing]=await tx.select().from(chartOfAccounts).where(eq(chartOfAccounts.accountCode,account.accountCode));
   if(existing){assertExistingAccount(existing,account);continue;}
   await tx.insert(chartOfAccounts).values({...account,isActive:true});createdAccounts++;
  }
  const range=calendarPeriod(input.periodCode);
  const periods=await tx.select().from(accountingPeriods).where(and(eq(accountingPeriods.tenantId,input.tenantId),eq(accountingPeriods.periodCode,input.periodCode)));
  if(periods.length>1||periods.some(p=>p.isLocked||p.startDate.getTime()!==range.startDate.getTime()||p.endDate.getTime()!==range.endDate.getTime()))throw new Error('Existing accounting period conflicts; never reopen or overwrite');
  const createdPeriod=periods.length===0;
  if(createdPeriod)await tx.insert(accountingPeriods).values({tenantId:input.tenantId,periodCode:input.periodCode,...range,isLocked:false});
  if(createdAccounts||createdPeriod)await recordAuditEvent(tx,{tenantId:input.tenantId,actorUserId:input.checker.userId,actorRole:'national_finance_manager',action:'finance.master.provisioned',entityType:'accounting_master',payload:{makerId:input.maker.userId,approvalReference:input.approvalReference,periodCode:input.periodCode,accountCodes:input.accounts.map(a=>a.accountCode),createdAccounts,createdPeriod}});
  return {createdAccounts,createdPeriod};
 });
}
