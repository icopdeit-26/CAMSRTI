import {and,eq} from 'drizzle-orm';
import {createHash} from 'node:crypto';
import type {AppDatabase} from './client';
import {withAtomicDatabaseMutation} from './atomic';
import {setTenantContext} from './tenant-context';
import {users,roles,tenants,tenantMemberships,rolePermissions,permissions,specializations,competencyLevels,programs,curriculumVersions} from './schema';
import {verifyPassword,verifyTotpCode} from '@/lib/security/auth';
import {recordAuditEvent} from '@/lib/security/audit';
import {academicMasterInput} from './academic-master-policy';
export async function provisionAcademicMaster(db:AppDatabase,raw:unknown){
 const input=academicMasterInput.parse(raw);
 return withAtomicDatabaseMutation(db,async tx=>{
  await setTenantContext(tx,input.tenantId);
  const [tenant]=await tx.select().from(tenants).where(and(eq(tenants.id,input.tenantId),eq(tenants.isHeadquarters,true),eq(tenants.status,'active')));
  if(!tenant)throw new Error('Active HQ tenant required for global academic master');
  for(const [actor,role] of [[input.maker,'national_academic_manager'],[input.checker,'academy_director']] as const){
   const [u]=await tx.select().from(users).where(and(eq(users.id,actor.userId),eq(users.isActive,true)));
   if(!u?.mfaEnabled||!u.mfaSecret||!await verifyPassword(actor.password,u.passwordHash)||!verifyTotpCode(u.mfaSecret,actor.code))throw new Error('Academic approver authentication failed');
   const grants=await tx.select({id:permissions.id}).from(tenantMemberships).innerJoin(roles,eq(roles.id,tenantMemberships.roleId)).innerJoin(rolePermissions,eq(rolePermissions.roleId,roles.id)).innerJoin(permissions,eq(permissions.id,rolePermissions.permissionId)).where(and(eq(tenantMemberships.tenantId,tenant.id),eq(tenantMemberships.userId,u.id),eq(tenantMemberships.isActive,true),eq(roles.code,role),eq(roles.isPrivileged,true),eq(permissions.code,'academic:configure')));
   if(!grants.length)throw new Error('Explicit academic approval entitlement required');
  }
  const [prior]=await tx.select({id:programs.id}).from(programs).where(eq(programs.code,input.program.code));
  if(prior)throw new Error('Existing program requires separate governed revision; no overwrite');
  const [spec]=await tx.select().from(specializations).where(eq(specializations.code,input.specialization.code));
  if(spec&&(spec.name!==input.specialization.name||spec.description!==input.specialization.description||spec.displayOrder!==input.specialization.displayOrder))throw new Error('Specialization master conflict');
  const [level]=await tx.select().from(competencyLevels).where(eq(competencyLevels.code,input.level.code));
  if(level&&(level.name!==input.level.name||level.rankOrder!==input.level.rankOrder))throw new Error('Competency level master conflict');
  const specialization=spec??(await tx.insert(specializations).values(input.specialization).returning())[0];
  const competencyLevel=level??(await tx.insert(competencyLevels).values(input.level).returning())[0];
  if(!specialization||!competencyLevel)throw new Error('Academic master insert failed');
  const now=new Date();
  const [program]=await tx.insert(programs).values({...input.program,specializationId:specialization.id,competencyLevelId:competencyLevel.id,currency:'IDR',status:'published',approvedBy:input.checker.userId,approvedAt:now}).returning();
  if(!program)throw new Error('Program insert failed');
  const [curriculum]=await tx.insert(curriculumVersions).values({...input.curriculum,programId:program.id,version:program.currentVersion,status:'approved',approvedBy:input.checker.userId,approvedAt:now}).returning();
  if(!curriculum)throw new Error('Curriculum insert failed');
  const manifestHash=createHash('sha256').update(JSON.stringify({specialization:input.specialization,level:input.level,program:input.program,curriculum:input.curriculum})).digest('hex');
  await recordAuditEvent(tx,{tenantId:tenant.id,actorUserId:input.checker.userId,actorRole:'academy_director',action:'academic.master.published',entityType:'program',entityId:program.id,payload:{makerId:input.maker.userId,approvalReference:input.approvalReference,programCode:program.code,curriculumId:curriculum.id,version:curriculum.version,manifestHash}});
  return {programId:program.id,curriculumId:curriculum.id,manifestHash};
 });
}
