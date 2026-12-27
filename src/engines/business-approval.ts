import {and,eq} from 'drizzle-orm';
import {assertApprovedCohortProgram,validateCohortSchedule} from './cohort-catalog-policy';
import type {AppDatabase} from '@/db/client';
import {approvalWorkflows,campaigns,cohorts} from '@/db/schema';
import {D,roundMoney} from '@/lib/money';
import {DomainValidationError} from '@/lib/http/api';
import {assertFinanceApprovalAuthority,assertNoSelfApproval,assertMfaIfPrivileged,AuthorizationError} from '@/lib/security/rbac';
import type {SessionPayload} from '@/lib/security/auth';
import {recordAuditEvent} from '@/lib/security/audit';
import {withAtomicDatabaseMutation} from '@/db/atomic';
import {setTenantContext} from '@/db/tenant-context';

type Kind='campaign'|'cohort';
type Action='submit'|'approve'|'reject'|'archive'|'open';
const keys={campaign:'marketing.campaign.budget',cohort:'academic.cohort.budget'} as const;
const requireGrant=(actor:SessionPayload,permission:string)=>{
 if(!actor.permissions.includes(permission))throw new AuthorizationError('Explicit permission required: '+permission);
 assertMfaIfPrivileged(actor);
};
export function canReviewBusinessBudget(actor:SessionPayload){
 return actor.isHeadquarters&&actor.mfaVerified&&actor.roleCode==='academy_director'&&actor.canApproveFinance&&actor.permissions.includes('finance:approve');
}
export function assertBusinessProposalMaker(actor:SessionPayload,kind:Kind){
 requireGrant(actor,kind==='campaign'?'crm:create':'cohort:create');
}
/** Called in the same atomic transaction that inserts a new draft entity. */
export async function registerBusinessProposal(db:AppDatabase,actor:SessionPayload,kind:Kind,id:string,amount:string){
 assertBusinessProposalMaker(actor,kind);
 if(!D(amount).isFinite()||D(amount).isNegative()||(kind==='cohort'&&!D(amount).gt(0)))throw new DomainValidationError('Invalid proposed budget','INVALID_BUDGET');
 const [row]=await db.insert(approvalWorkflows).values({tenantId:actor.tenantId,workflowKey:keys[kind],entityType:kind,entityId:id,
  currentStage:'draft',status:'draft',requestedBy:actor.sub,amount:roundMoney(amount),
  history:[{stage:'draft',action:'created',actorId:actor.sub,timestamp:new Date().toISOString()}]}).returning();
 if(!row)throw new Error('Proposal persistence failed');
 return row;
}
export async function readBusinessProposalOwners(db:AppDatabase,actor:SessionPayload,kind:Kind){
 const rows=await db.select({entityId:approvalWorkflows.entityId,requestedBy:approvalWorkflows.requestedBy,status:approvalWorkflows.status,amount:approvalWorkflows.amount})
  .from(approvalWorkflows).where(and(eq(approvalWorkflows.tenantId,actor.tenantId),eq(approvalWorkflows.workflowKey,keys[kind])));
 return new Map(rows.map(row=>[row.entityId,{isMaker:row.requestedBy===actor.sub,approvalStatus:row.status,requestedBudgetAmount:row.amount}]));
}
export async function transitionBusinessProposal(db:AppDatabase,actor:SessionPayload,kind:Kind,id:string,action:Action,reason?:string){
 return withAtomicDatabaseMutation(db,async tx=>{
  await setTenantContext(tx,actor.tenantId);
  assertMfaIfPrivileged(actor);
  if(action==='approve'||action==='reject'){
   if(!canReviewBusinessBudget(actor))throw new AuthorizationError('Verified HQ academy director with finance approval authority required');
  }else assertBusinessProposalMaker(actor,kind);
  const [workflow]=await tx.select().from(approvalWorkflows).where(and(eq(approvalWorkflows.tenantId,actor.tenantId),eq(approvalWorkflows.workflowKey,keys[kind]),eq(approvalWorkflows.entityId,id)));
  if(!workflow||workflow.amount===null)throw new DomainValidationError('Governed proposal not found in current scope','PROPOSAL_NOT_FOUND',404);
  const [entity]=kind==='campaign'?await tx.select().from(campaigns).where(and(eq(campaigns.id,id),eq(campaigns.tenantId,actor.tenantId))):
   await tx.select().from(cohorts).where(and(eq(cohorts.id,id),eq(cohorts.tenantId,actor.tenantId)));
  if(!entity)throw new DomainValidationError('Proposal entity not found','PROPOSAL_NOT_FOUND',404);
  const original=kind==='campaign'&&'budgetAmount' in entity?entity.budgetAmount:'approvedBudgetAmount' in entity?entity.approvedBudgetAmount:'';
  // Cohort budget is kept zero until approval; the requested amount lives in the workflow.
  if(kind==='campaign'&&!D(original).eq(workflow.amount))throw new DomainValidationError('Budget changed after proposal','BUDGET_CHANGED',409);
  let status:string,stage:string,entityStatus:string;
  if(action==='submit'&&workflow.status==='draft'&&entity.status===(kind==='campaign'?'draft':'proposed')){
   if(actor.sub!==workflow.requestedBy)throw new AuthorizationError('Only the original maker may submit');
   status='pending';stage='budget_review';entityStatus=kind==='campaign'?'submitted':'proposed';
  }else if((action==='approve'||action==='reject')&&workflow.status==='pending'&&entity.status===(kind==='campaign'?'submitted':'proposed')){
   assertNoSelfApproval(actor.sub,workflow.requestedBy,kind+' budget');
   assertFinanceApprovalAuthority(actor,workflow.amount);
   if(action==='reject'&&(!reason||reason.trim().length<5||reason.length>500))throw new DomainValidationError('Rejection reason required','REASON_REQUIRED');
   status=action==='approve'?'approved':'rejected';stage='completed';entityStatus=action==='approve'?(kind==='campaign'?'active':'budget_approved'):'rejected';
  }else if(action==='archive'&&kind==='campaign'&&workflow.status==='draft'&&entity.status==='draft'){
   if(actor.sub!==workflow.requestedBy)throw new AuthorizationError('Only the original maker may archive');
   status='cancelled';stage='completed';entityStatus='archived';
  }else if(action==='open'&&kind==='cohort'&&workflow.status==='approved'&&entity.status==='budget_approved'){
   if(actor.sub!==workflow.requestedBy)throw new AuthorizationError('Only the original maker may open an approved cohort');
   if(!('approvedBudgetAmount' in entity)||!D(entity.approvedBudgetAmount).eq(workflow.amount)||!entity.approvedBy)throw new DomainValidationError('Approved budget evidence mismatch','BUDGET_CHANGED',409);
   if(!('programId' in entity))throw new DomainValidationError('Cohort catalog evidence missing','COHORT_CATALOG_REQUIRED',409);
   validateCohortSchedule(entity);
   await assertApprovedCohortProgram(tx,entity.programId,entity.curriculumVersion,entity.deliveryMethod);
   status='opened';stage='completed';entityStatus='open';
  }else throw new DomainValidationError('Invalid proposal transition','INVALID_TRANSITION',409);
  const now=new Date();
  const updated=kind==='campaign'
   ?await tx.update(campaigns).set({status:entityStatus}).where(and(eq(campaigns.id,id),eq(campaigns.tenantId,actor.tenantId),eq(campaigns.status,entity.status))).returning()
   :await tx.update(cohorts).set({status:entityStatus,...(action==='approve'?{approvedBudgetAmount:workflow.amount,approvedBy:actor.sub}:{})}).where(and(eq(cohorts.id,id),eq(cohorts.tenantId,actor.tenantId),eq(cohorts.status,entity.status))).returning();
  if(updated.length!==1)throw new DomainValidationError('Concurrent entity change','STATE_CONFLICT',409);
  const changed=await tx.update(approvalWorkflows).set({status,currentStage:stage,updatedAt:now,
   history:[...workflow.history,{stage,action,actorId:actor.sub,timestamp:now.toISOString(),...(reason?{notes:reason.trim()}:{})}]})
   .where(and(eq(approvalWorkflows.id,workflow.id),eq(approvalWorkflows.tenantId,actor.tenantId),eq(approvalWorkflows.status,workflow.status))).returning();
  if(changed.length!==1)throw new DomainValidationError('Concurrent workflow change','STATE_CONFLICT',409);
  await recordAuditEvent(tx,{tenantId:actor.tenantId,actorUserId:actor.sub,actorRole:actor.roleCode,action:keys[kind]+'.'+action,
   entityType:kind,entityId:id,payload:{workflowId:workflow.id,previousStatus:entity.status,status:entityStatus,amount:workflow.amount}});
  return updated[0];
 });
}
