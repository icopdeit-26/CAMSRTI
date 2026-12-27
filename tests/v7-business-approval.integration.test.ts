import {describe,it,expect} from 'vitest';
import {createDatabase,runSqlMigrations} from '@/db/client';
import {bootstrapProduction} from '@/db/production-bootstrap';
import {generateTotpSecret,generateCurrentTotpCode,hashPassword,type SessionPayload} from '@/lib/security/auth';
import {campaigns,cohorts,users,tenants,organizations,specializations,competencyLevels,programs,curriculumVersions,approvalWorkflows} from '@/db/schema';
import {registerBusinessProposal,transitionBusinessProposal,readBusinessProposalOwners} from '@/engines/business-approval';
import {withTenantTransaction} from '@/db/tenant-context';
import {executiveReadScope} from '@/lib/security/rbac';
import {eq} from 'drizzle-orm';
import {verifyAuditChain} from '@/lib/security/audit';

describe('V7 campaign and cohort budget governance',()=>{
 it('enforces explicit MFA checker, amount, maker, tenant, state and persisted approval',async()=>{
  const c=createDatabase('pglite://memory');
  try{
   await runSqlMigrations(c);
   const {secret}=generateTotpSecret('approval-fixture@example.invalid');
   const admin=await bootstrapProduction(c.db,{email:'approval-fixture@example.invalid',fullName:'Fixture maker',legalName:'Synthetic HQ',password:crypto.randomUUID(),mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)});
   const [checkerUser]=await c.db.insert(users).values({email:'checker@example.invalid',fullName:'Fixture checker',passwordHash:await hashPassword(crypto.randomUUID()),defaultTenantId:admin.tenantId}).returning();
   const [org]=await c.db.select().from(organizations);
   const [other]=await c.db.insert(tenants).values({organizationId:org!.id,slug:'approval-other',name:'Other'}).returning();
   const maker:SessionPayload={sub:admin.userId,email:'approval-fixture@example.invalid',fullName:'Fixture maker',tenantId:admin.tenantId,tenantSlug:'rti-hq',isHeadquarters:true,roleCode:'national_academic_manager',portalKey:'academic_management',isPrivileged:true,canApproveFinance:false,approvalAuthorityLimit:'0.00',mfaVerified:true,permissions:['cohort:create','crm:create'],sessionId:crypto.randomUUID()};
   const checker:SessionPayload={...maker,sub:checkerUser!.id,roleCode:'academy_director',canApproveFinance:true,approvalAuthorityLimit:'500.00',permissions:['finance:approve','executive:view']};
   expect(executiveReadScope(checker)).toBe('national');expect(executiveReadScope({...checker,mfaVerified:false})).toBe('tenant');expect(executiveReadScope({...checker,roleCode:'partner_manager'})).toBe('tenant');expect(executiveReadScope({...checker,permissions:[]})).toBe('tenant');
   const [campaign]=await c.db.insert(campaigns).values({tenantId:admin.tenantId,code:'SYNTH-APPROVAL',name:'Synthetic campaign',channel:'digital',budgetAmount:'300.00',status:'draft'}).returning();
   await withTenantTransaction(c.db,maker.tenantId,tx=>registerBusinessProposal(tx,maker,'campaign',campaign!.id,'300.00'));
   await expect(transitionBusinessProposal(c.db,checker,'campaign',campaign!.id,'approve')).rejects.toThrow(/transition/);
   await transitionBusinessProposal(c.db,maker,'campaign',campaign!.id,'submit');
   await expect(transitionBusinessProposal(c.db,{...checker,sub:maker.sub},'campaign',campaign!.id,'approve')).rejects.toThrow(/Self-approval/);
   await expect(transitionBusinessProposal(c.db,{...checker,mfaVerified:false},'campaign',campaign!.id,'approve')).rejects.toThrow();
   await expect(transitionBusinessProposal(c.db,{...checker,tenantId:other!.id},'campaign',campaign!.id,'approve')).rejects.toThrow(/not found/);
   await expect(transitionBusinessProposal(c.db,{...checker,approvalAuthorityLimit:'200.00'},'campaign',campaign!.id,'approve')).rejects.toThrow(/exceeds/);
   await transitionBusinessProposal(c.db,checker,'campaign',campaign!.id,'approve');
   expect((await c.db.select().from(campaigns).where(eq(campaigns.id,campaign!.id)))[0]?.status).toBe('active');
   await expect(transitionBusinessProposal(c.db,checker,'campaign',campaign!.id,'approve')).rejects.toThrow(/transition/);
   const [s]=await c.db.insert(specializations).values({code:'V7',name:'Synthetic',description:'Test'}).returning();
   const [l]=await c.db.insert(competencyLevels).values({code:'V7',name:'Synthetic',rankOrder:1}).returning();
   const [p]=await c.db.insert(programs).values({code:'V7',name:'Synthetic',specializationId:s!.id,competencyLevelId:l!.id,summary:'Test',durationWeeks:1,academicCredits:'1',theoryHours:1,practicalHours:1,assessmentHours:1,tuitionFee:'0',status:'published'}).returning();
   const [cohort]=await c.db.insert(cohorts).values({tenantId:admin.tenantId,cohortCode:'V7-C',name:'Synthetic',programId:p!.id,curriculumVersion:'1.0.0',startDate:new Date(Date.now()+86400000),endDate:new Date(Date.now()+8*86400000),status:'proposed'}).returning();
   await withTenantTransaction(c.db,maker.tenantId,tx=>registerBusinessProposal(tx,maker,'cohort',cohort!.id,'400.00'));
   await expect(transitionBusinessProposal(c.db,maker,'cohort',cohort!.id,'open')).rejects.toThrow(/transition/);
   await transitionBusinessProposal(c.db,maker,'cohort',cohort!.id,'submit');
   await transitionBusinessProposal(c.db,checker,'cohort',cohort!.id,'approve');
   // A legacy published fixture without independent approval or curriculum must remain blocked.
   await expect(transitionBusinessProposal(c.db,maker,'cohort',cohort!.id,'open')).rejects.toMatchObject({code:'COHORT_CATALOG_REQUIRED'});
   expect((await c.db.select().from(cohorts).where(eq(cohorts.id,cohort!.id)))[0]?.status).toBe('budget_approved');
   expect((await readBusinessProposalOwners(c.db,maker,'cohort')).get(cohort!.id)?.approvalStatus).toBe('approved');
   await c.db.update(programs).set({approvedBy:checker.sub,approvedAt:new Date(),tuitionFee:'100.00'}).where(eq(programs.id,p!.id));
   await expect(transitionBusinessProposal(c.db,maker,'cohort',cohort!.id,'open')).rejects.toMatchObject({code:'COHORT_CATALOG_REQUIRED'});
   await c.db.insert(curriculumVersions).values({programId:p!.id,version:'1.0.0',syllabusSummary:'Synthetic approved curriculum',modules:[{code:'TEST-01',title:'Synthetic module',theoryHours:1,practicalHours:1}],status:'approved',approvedBy:checker.sub,approvedAt:new Date()});
   await c.db.update(cohorts).set({startDate:new Date(Date.now()-2*86400000),endDate:new Date(Date.now()-86400000)}).where(eq(cohorts.id,cohort!.id));
   await expect(transitionBusinessProposal(c.db,maker,'cohort',cohort!.id,'open')).rejects.toMatchObject({code:'COHORT_SCHEDULE_INVALID'});
   expect((await c.db.select().from(cohorts).where(eq(cohorts.id,cohort!.id)))[0]?.status).toBe('budget_approved');
   expect((await readBusinessProposalOwners(c.db,maker,'cohort')).get(cohort!.id)?.approvalStatus).toBe('approved');
   await c.db.update(cohorts).set({startDate:cohort!.startDate,endDate:cohort!.endDate}).where(eq(cohorts.id,cohort!.id));
   await transitionBusinessProposal(c.db,maker,'cohort',cohort!.id,'open');
   const [final]=await c.db.select().from(cohorts).where(eq(cohorts.id,cohort!.id));
   expect(final?.status).toBe('open');expect(final?.approvedBudgetAmount).toBe('400.00');expect(final?.approvedBy).toBe(checker.sub);
   expect((await readBusinessProposalOwners(c.db,maker,'cohort')).get(cohort!.id)).toEqual({isMaker:true,approvalStatus:'opened',requestedBudgetAmount:'400.00'});
   expect((await c.db.select().from(approvalWorkflows)).length).toBe(2);
   expect((await verifyAuditChain(c.db)).valid).toBe(true);
  }finally{await c.close();}
 },30000);
});
