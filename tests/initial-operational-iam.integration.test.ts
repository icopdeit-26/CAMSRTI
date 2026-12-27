import {describe,it,expect} from 'vitest';
import {eq} from 'drizzle-orm';
import {readBusinessPrerequisites} from '@/engines/business-readiness-checks';
import {convertAdmissionToEnrollment} from '@/engines/enterprise-workflows';
import {createDatabase,runSqlMigrations} from '@/db/client';
import {bootstrapProduction} from '@/db/production-bootstrap';
import {provisionInitialFinanceUsers} from '@/db/initial-finance-users';
import {provisionInitialAcademicUsers} from '@/db/initial-academic-users';
import {generateTotpSecret,generateCurrentTotpCode,verifyPassword} from '@/lib/security/auth';
import {users,roles,tenantMemberships,auditEvents,featureFlags,chartOfAccounts,accountingPeriods,programs,curriculumVersions,specializations,competencyLevels,journalEntries,cohorts,admissionApplications,students,enrollments,invoices} from '@/db/schema';
import {provisionAccountingMaster} from '@/db/accounting-master-provision';
import {provisionAcademicMaster} from '@/db/academic-master-provision';

describe('Initial operational IAM acceptance (isolated PGlite)',()=>{
 it('provisions distinct finance and academic actors atomically after bootstrap; rejects partial or repeated onboarding',async()=>{
  const db=createDatabase('pglite://memory');
  try{
   await runSqlMigrations(db);
   const credentials=(email:string)=>{
    const {secret}=generateTotpSecret(email);
    return {email,fullName:'Fixture '+email.split('@')[0],password:crypto.randomUUID(),mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)};
   };
   const admin=credentials('admin@example.invalid');
   const {userId,tenantId}=await bootstrapProduction(db.db,{...admin,legalName:'Isolated test organization'});
   const account=(role:string)=>({...credentials(role+'@example.invalid'),role});
   const finance=[account('national_finance_staff'),account('national_finance_manager')];
   const academic=[account('national_academic_manager'),account('academy_director')];
   const input=(accounts:ReturnType<typeof account>[])=>({tenantId,approvalReference:'FIXTURE-IAM-2026',administrator:{userId,password:admin.password,code:generateCurrentTotpCode(admin.mfaSecret)},accounts:accounts.map(a=>({...a,mfaCode:generateCurrentTotpCode(a.mfaSecret)}))});
   const snapshot=async()=>({users:(await db.db.select().from(users)).length,memberships:(await db.db.select().from(tenantMemberships)).length,audit:(await db.db.select().from(auditEvents)).length});
   const initial=await snapshot();
   expect(initial.users).toBe(1);
   const invalidFinance=input(finance);
   invalidFinance.accounts[1]!.mfaCode='invalid';
   await expect(provisionInitialFinanceUsers(db.db,invalidFinance)).rejects.toThrow();
   expect(await snapshot()).toEqual(initial);
   const financeWrongSecret=input(finance);
   financeWrongSecret.accounts[1]!.mfaSecret=admin.mfaSecret;
   await expect(provisionInitialFinanceUsers(db.db,financeWrongSecret)).rejects.toThrow(/Distinct verified new identity/);
   expect(await snapshot()).toEqual(initial);
   const f=await provisionInitialFinanceUsers(db.db,input(finance));
   expect(f.created).toHaveLength(2);
   const afterFinance=await snapshot();
   expect(afterFinance).toEqual({users:3,memberships:3,audit:initial.audit+2});
   await expect(provisionInitialFinanceUsers(db.db,input(finance))).rejects.toThrow(/existing memberships/);
   expect(await snapshot()).toEqual(afterFinance);
   const wrongAcademic=input(academic);
   wrongAcademic.accounts[1]!.mfaSecret=admin.mfaSecret;
   await expect(provisionInitialAcademicUsers(db.db,wrongAcademic)).rejects.toThrow(/Distinct verified new identity/);
   expect(await snapshot()).toEqual(afterFinance);
   const a=await provisionInitialAcademicUsers(db.db,input(academic));
   expect(a.created).toHaveLength(2);
   expect(await snapshot()).toEqual({users:5,memberships:5,audit:initial.audit+4});
   await expect(provisionInitialAcademicUsers(db.db,input(academic))).rejects.toThrow(/existing memberships/);
   const all=await db.db.select().from(users);
   const memberships=await db.db.select().from(tenantMemberships);
   const catalog=await db.db.select().from(roles);
   for(const fixture of [...finance,...academic]){
    const user=all.find(u=>u.email===fixture.email);
    expect(user?.mfaEnabled).toBe(true);
    expect(user?.mfaSecret).toBe(fixture.mfaSecret);
    expect(await verifyPassword(fixture.password,user!.passwordHash)).toBe(true);
    const member=memberships.find(m=>m.userId===user!.id);
    expect(member?.tenantId).toBe(tenantId);
    expect(member?.roleId).toBe(catalog.find(r=>r.code===fixture.role)?.id);
   }
   const ready=()=>readBusinessPrerequisites(db.db,tenantId);
   expect(await ready()).toMatchObject({admin:true,academic_users:true,finance_users:true,cohort:false});
   for(const fixture of [finance[0]!,academic[0]!]){
    const id=all.find(u=>u.email===fixture.email)!.id;
    await db.db.update(users).set({mfaSecret:null}).where(eq(users.id,id));
    expect((await ready())[fixture.role==='national_finance_staff'?'finance_users':'academic_users']).toBe(false);
    await db.db.update(users).set({mfaSecret:fixture.role==='national_finance_staff'?finance[1]!.mfaSecret:academic[1]!.mfaSecret}).where(eq(users.id,id));
    expect((await ready())[fixture.role==='national_finance_staff'?'finance_users':'academic_users']).toBe(false);
    await db.db.update(users).set({mfaSecret:fixture.mfaSecret}).where(eq(users.id,id));
   }
   await db.db.update(users).set({mfaSecret:null}).where(eq(users.id,userId));
   expect((await ready()).admin).toBe(false);
   await db.db.update(users).set({mfaSecret:admin.mfaSecret}).where(eq(users.id,userId));
   expect(await ready()).toMatchObject({admin:true,academic_users:true,finance_users:true});
   const actor=(fixture:ReturnType<typeof account>)=>({userId:all.find(u=>u.email===fixture.email)!.id,password:fixture.password,code:generateCurrentTotpCode(fixture.mfaSecret)});
   const accounts=[
    {accountCode:'1101-CASH-BANK',accountName:'Fixture Cash Bank',accountType:'asset',normalBalance:'debit'},
    {accountCode:'1201-AR-TUITION',accountName:'Fixture Receivable',accountType:'asset',normalBalance:'debit'},
    {accountCode:'2101-TRAINER-PAYABLE',accountName:'Fixture Trainer Payable',accountType:'liability',normalBalance:'credit'},
    {accountCode:'2301-DEFERRED-REVENUE',accountName:'Fixture Deferred Revenue',accountType:'liability',normalBalance:'credit'},
    {accountCode:'4101-TUITION-REVENUE',accountName:'Fixture Tuition Revenue',accountType:'revenue',normalBalance:'credit'},
    {accountCode:'5101-TRAINER-EXPENSE',accountName:'Fixture Trainer Expense',accountType:'expense',normalBalance:'debit'},
   ];
   const financeMaster=()=>({tenantId,approvalReference:'FIXTURE-COA-2026',periodCode:'2026-12',maker:actor(finance[0]!),checker:actor(finance[1]!),accounts});
   const reversed=financeMaster();
   await expect(provisionAccountingMaster(db.db,{...reversed,maker:reversed.checker,checker:reversed.maker})).rejects.toThrow(/Finance approval entitlement/);
   expect(await db.db.select().from(chartOfAccounts)).toHaveLength(0);
   expect(await provisionAccountingMaster(db.db,financeMaster())).toEqual({createdAccounts:6,createdPeriod:true});
   const afterCoaAudit=(await db.db.select().from(auditEvents)).length;
   expect(await provisionAccountingMaster(db.db,financeMaster())).toEqual({createdAccounts:0,createdPeriod:false});
   const conflict=financeMaster();
   await expect(provisionAccountingMaster(db.db,{...conflict,accounts:[{accountCode:'9999-FIXTURE',accountName:'Fixture extra',accountType:'expense',normalBalance:'debit'},...accounts.map((row,i)=>i===0?{...row,accountName:'Conflicting name'}:row)]})).rejects.toThrow(/Existing account conflicts/);
   expect(await db.db.select().from(chartOfAccounts)).toHaveLength(6);
   const periods=await db.db.select().from(accountingPeriods);
   expect(periods).toHaveLength(1);
   expect(periods[0]?.tenantId).toBe(tenantId);
   expect(periods[0]?.isLocked).toBe(false);
   expect(periods[0]?.periodCode).toBe('2026-12');
   expect(await db.db.select().from(auditEvents)).toHaveLength(afterCoaAudit);
   const academicMaster=()=>({tenantId,approvalReference:'FIXTURE-ACADEMIC-2026',maker:actor(academic[0]!),checker:actor(academic[1]!),specialization:{code:'FIXTURE',name:'Fixture specialization',description:'Isolated acceptance data',displayOrder:1},level:{code:'BASIC',name:'Basic',rankOrder:1},program:{code:'FIXTURE-01',name:'Fixture program',currentVersion:'1.0.0',summary:'Isolated acceptance only',prerequisites:[],learningObjectives:['Fixture objective'],requiredCompetencies:['Fixture competency'],durationWeeks:1,academicCredits:'1.00',theoryHours:2,practicalHours:4,assessmentHours:1,minAttendancePct:'80.00',minCompetencyScore:'75.00',requiresCapstone:false,deliveryMethods:['online'],tuitionFee:'100000.00'},curriculum:{syllabusSummary:'Fixture syllabus',modules:[{code:'MOD-01',title:'Fixture module',theoryHours:2,practicalHours:4}]}});
   const bad=academicMaster();
   await expect(provisionAcademicMaster(db.db,{...bad,curriculum:{...bad.curriculum,modules:[{...bad.curriculum.modules[0]!,practicalHours:3}]}})).rejects.toThrow();
   expect(await db.db.select().from(programs)).toHaveLength(0);
   const approved=await provisionAcademicMaster(db.db,academicMaster());
   expect(approved.manifestHash).toMatch(/^[0-9a-f]{64}$/);
   const published=await db.db.select().from(programs);
   expect(published).toHaveLength(1);
   expect(published[0]?.status).toBe('published');
   expect(published[0]?.approvedBy).toBe(actor(academic[1]!).userId);
   const versions=await db.db.select().from(curriculumVersions);
   expect(versions).toHaveLength(1);
   expect(versions[0]?.programId).toBe(approved.programId);
   expect(versions[0]?.status).toBe('approved');
   await expect(provisionAcademicMaster(db.db,academicMaster())).rejects.toThrow(/Existing program/);
   const next=academicMaster();
   await provisionAcademicMaster(db.db,{...next,program:{...next.program,code:'FIXTURE-02'}});
   expect(await db.db.select().from(programs)).toHaveLength(2);
   expect(await db.db.select().from(curriculumVersions)).toHaveLength(2);
   expect(await db.db.select().from(specializations)).toHaveLength(1);
   expect(await db.db.select().from(competencyLevels)).toHaveLength(1);
   expect(await db.db.select().from(journalEntries)).toHaveLength(0);
   expect(await db.db.select().from(cohorts)).toHaveLength(0);
   // Isolated legacy/stale open cohort: enrollment must still fail before any writes.
   const [expired]=await db.db.insert(cohorts).values({tenantId,cohortCode:'FIXTURE-EXPIRED',name:'Expired fixture',programId:approved.programId,curriculumVersion:'1.0.0',startDate:new Date(Date.now()-8*86400000),endDate:new Date(Date.now()-86400000),deliveryMethod:'online',approvedBudgetAmount:'100000.00',approvedBy:actor(academic[1]!).userId,status:'open'}).returning();
   const [application]=await db.db.insert(admissionApplications).values({tenantId,applicationNumber:'FIXTURE-EXPIRED-ADM',applicantName:'Fixture applicant',applicantEmail:'student@example.invalid',applicantPhone:'0000000000',programCode:'FIXTURE-01',documentsVerified:'verified',status:'approved',reviewedBy:actor(academic[1]!).userId,reviewedAt:new Date()}).returning();
   const auditBeforeEnrollment=(await db.db.select().from(auditEvents)).length;
   await expect(convertAdmissionToEnrollment(db.db,{admissionId:application!.id,cohortId:expired!.id,actorUserId:actor(academic[0]!).userId,actorRole:'national_academic_manager'})).rejects.toMatchObject({code:'COHORT_SCHEDULE_INVALID'});
   expect(await db.db.select().from(students)).toHaveLength(0);
   expect(await db.db.select().from(enrollments)).toHaveLength(0);
   expect(await db.db.select().from(invoices)).toHaveLength(0);
   expect(await db.db.select().from(journalEntries)).toHaveLength(0);
   expect((await db.db.select().from(admissionApplications).where(eq(admissionApplications.id,application!.id)))[0]?.status).toBe('approved');
   expect((await db.db.select().from(auditEvents)).length).toBe(auditBeforeEnrollment);

   expect((await db.db.select().from(featureFlags)).every(f=>!f.isEnabled)).toBe(true);
  }finally{await db.close();}
 },90000);
});
