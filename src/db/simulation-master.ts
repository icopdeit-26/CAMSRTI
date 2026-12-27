// Synthetic local simulation only. Never use the production or hosted database.
import {randomBytes} from 'node:crypto';
import {eq,and,sql} from 'drizzle-orm';
import {createDatabase,runSqlMigrations,type AppDatabase} from './client';
import {seedEnterpriseDatabase} from './seed-data';
import {ROLE_DEFINITIONS,PERMISSION_DEFINITIONS,rolePermMap} from './rbac-catalog';
import {externalIntegrationFlags} from '@/lib/security/integration-gates';
import {generateTotpSecret,hashPassword} from '@/lib/security/auth';
import {calendarPeriod} from './accounting-master-policy';
import * as t from './schema';
import {seedSimulationTransactions} from './simulation-transactions';

// Draft permissions for simulation only. No new finance approval or system
// administration grant; production catalogue remains unchanged.
export const simulationRoleGrants:Record<string,string[]>={
 national_sales_manager:['crm:view','crm:create'],
 partner_manager:['partner:view','partner:create'],
 regional_head:['partner:view','crm:view','academic:view','finance:view'],
 regional_finance_officer:['finance:view'],
 academic_administrator:['academic:view','cohort:create'],
 class_coordinator:['academic:view','trainer:view','learning:view'],
 lab_instructor:['learning:view','cyberlab:view','trainer_timesheet:submit'],
 teaching_assistant:['learning:view','trainer_timesheet:submit'],
 mentor:['learning:view','career:view'],
 assessor:['learning:view','assessment:grade'],
 examination_proctor:['learning:view'],
 alumni:['career:view'],
 compliance_officer:['governance:audit'],
 system_operator:['executive:view'],
};
const regional=new Set(['regional_head','regional_finance_officer','partner_administrator','admission_officer','sales_executive','academic_administrator','class_coordinator','lead_trainer','trainer','lab_instructor','teaching_assistant','mentor','assessor','examination_proctor','student','alumni']);
const faculty=new Set(['lead_trainer','trainer','lab_instructor','teaching_assistant','mentor','assessor','examination_proctor']);
export function assertLocalSimulation(env:NodeJS.ProcessEnv,url:string){
 if(env.NODE_ENV==='production'||env.CAMS_DEPLOYMENT_STAGE==='production'||env.CAMS_HOSTING_PROFILE==='hostinger-business'||env.CAMS_SIMULATION_CONFIRM!=='LOCAL_SYNTHETIC_ONLY'||(env.DATABASE_URL&&!env.DATABASE_URL.startsWith('pglite://'))||!url.startsWith('pglite://'))throw new Error('Local synthetic simulation only');
}
export async function createSimulationMaster(url:string){
 assertLocalSimulation(process.env,url);
 const container=createDatabase(url);
 try{
  if(container.dialect!=='pglite')throw new Error('Embedded PostgreSQL only');
  await runSqlMigrations(container);
  const result=await container.db.transaction(async transaction=>{
   const db=transaction as unknown as AppDatabase;
   if((await db.select().from(t.organizations)).length||(await db.select().from(t.users)).length)throw new Error('Fresh simulation database required');
   const base=await seedEnterpriseDatabase(db);
   if(!base.seeded)throw new Error('Initial fixture not created');
   const tenants=await db.select().from(t.tenants);
   const hq=tenants.find(x=>x.isHeadquarters)!,jkt=tenants.find(x=>x.slug==='rti-jakarta')!;
   if(!hq||!jkt)throw new Error('Missing simulation tenants');
   const roles=await db.select().from(t.roles), perms=await db.select().from(t.permissions);
   const existing=await db.select().from(t.tenantMemberships);
   if(roles.length!==ROLE_DEFINITIONS.length||perms.length!==PERMISSION_DEFINITIONS.length)throw new Error('Role catalogue mismatch');
   for(const role of roles){
    if(rolePermMap[role.code])continue;
    const codes=simulationRoleGrants[role.code];
    if(!codes?.length)throw new Error('Missing simulation permission proposal: '+role.code);
    for(const code of codes){
     const permission=perms.find(p=>p.code===code);
     if(!permission)throw new Error('Unknown simulation permission');
     await db.insert(t.rolePermissions).values({roleId:role.id,permissionId:permission.id});
    }
   }
   // Remove the legacy demonstration identities before the transaction commits.
   const credentials:Array<{role:string;tenant:string;email:string;password:string;totpSecret:string;totpUri:string}>=[];
   const userByRole=new Map<string,{id:string;email:string;tenantId:string}>();
   for(const role of roles){
    const members=existing.filter(m=>m.roleId===role.id);
    const targets=members.length?members:[null];
    for(const member of targets){
     const tenant=role.code==='lead_trainer'?jkt:member?tenants.find(x=>x.id===member.tenantId)!:regional.has(role.code)?jkt:hq;
     const email=role.code+'.'+tenant.regionCode.toLowerCase()+'@simulation.example.invalid';
     const password=randomBytes(24).toString('base64url'),mfa=generateTotpSecret(email);
     const fullName='SIM '+role.name+' '+tenant.regionCode;
     const values={email,fullName,passwordHash:await hashPassword(password),mfaEnabled:true,mfaSecret:mfa.secret,defaultTenantId:tenant.id,isActive:true};
     let id:string;
     if(member){
      id=member.userId;
      await db.update(t.users).set(values).where(eq(t.users.id,id));
      await db.update(t.tenantMemberships).set({tenantId:tenant.id}).where(eq(t.tenantMemberships.id,member.id));
     }else{
      const [u]=await db.insert(t.users).values(values).returning();
      id=u!.id;
      await db.insert(t.tenantMemberships).values({userId:id,tenantId:tenant.id,roleId:role.id});
     }
     userByRole.set(role.code,{id,email,tenantId:tenant.id});
     credentials.push({role:role.code,tenant:tenant.slug,email,password,totpSecret:mfa.secret,totpUri:mfa.uri});
     if(faculty.has(role.code)){
      const [trainer]=await db.select().from(t.trainers).where(eq(t.trainers.userId,id));
      const safe={fullName,email,phone:null,bankName:null,bankAccountNumber:null,bankAccountHolder:null,taxIdNpwp:null};
      if(trainer)await db.update(t.trainers).set(safe).where(eq(t.trainers.id,trainer.id));
      else await db.insert(t.trainers).values({...safe,userId:id,tenantId:tenant.id,trainerCode:'SIM-'+role.code.toUpperCase(),engagementType:role.code==='trainer'?'internal_trainer':role.code==='assessor'?'independent_assessor':role.code,grade:'T2',specializations:['OF','DF','GV'],authorizedPrograms:['CF-001'],authorizedLevels:['FOUNDATION'],status:'active'});
     }
    }
   }
   const student=userByRole.get('student')!,alumni=userByRole.get('alumni')!,director=userByRole.get('academy_director')!;
   await db.update(t.students).set({fullName:'SIM Student',email:student.email,phone:null,employerConsentGranted:false}).where(eq(t.students.userId,student.id));
   await db.update(t.leads).set({fullName:'SIM Student',email:student.email,phone:'SIM-NOT-A-PHONE'});
   await db.update(t.admissionApplications).set({applicantName:'SIM Student',applicantEmail:student.email,applicantPhone:'SIM-NOT-A-PHONE'});
   await db.update(t.invoices).set({billToName:'SIM Student'});
   await db.update(t.assessmentResults).set({evidenceUri:null});
   await db.update(t.trainerCertifications).set({credentialNumber:'SIM-CREDENTIAL'});
   for(const org of await db.select().from(t.organizations))await db.update(t.organizations).set({name:'SIM '+org.code,legalName:'SIMULASI — '+org.code,address:'Synthetic training address',taxId:null}).where(eq(t.organizations.id,org.id));
   for(const partner of await db.select().from(t.partners))await db.update(t.partners).set({legalEntityName:'SIM '+partner.partnerCode,brandName:'SIM '+partner.partnerCode,contactName:'SIM Contact',contactEmail:partner.partnerCode.toLowerCase()+'@simulation.example.invalid',contactPhone:null}).where(eq(t.partners.id,partner.id));
   await db.update(t.regionalOffices).set({address:'Synthetic campus address'});
   await db.update(t.employers).set({companyName:'SIM Employer',contactEmail:userByRole.get('employer')!.email});
   const [alumniStudent]=await db.insert(t.students).values({tenantId:alumni.tenantId,userId:alumni.id,studentNumber:'SIM-ALUMNI-001',fullName:'SIM Alumni',email:alumni.email,academicStatus:'alumni'}).returning();
   await db.insert(t.alumniProfiles).values({tenantId:alumni.tenantId,studentId:alumniStudent!.id,graduationYear:String(new Date().getUTCFullYear()),employmentStatus:'seeking'});
   // Complete programme/curriculum pairing and create open cohorts for each tenant.
   const programs=await db.select().from(t.programs),now=new Date();
   for(const p of programs){
    const [cv]=await db.select().from(t.curriculumVersions).where(and(eq(t.curriculumVersions.programId,p.id),eq(t.curriculumVersions.version,p.currentVersion)));
    if(!cv)await db.insert(t.curriculumVersions).values({programId:p.id,version:p.currentVersion,syllabusSummary:'SIMULATION curriculum — not approved for real delivery',modules:[{code:'SIM-01',title:'Theory and supervised practice',theoryHours:p.theoryHours,practicalHours:p.practicalHours}],status:'approved',approvedBy:director.id,approvedAt:now});
    for(const tenant of tenants){
     await db.insert(t.cohorts).values({tenantId:tenant.id,cohortCode:'SIM-'+tenant.regionCode+'-'+p.code,name:'SIM '+p.name+' '+tenant.regionCode,programId:p.id,curriculumVersion:p.currentVersion,startDate:new Date(now.getTime()+7*86400000),endDate:new Date(now.getTime()+(7+7*p.durationWeeks)*86400000),minEnrollment:1,maxCapacity:25,deliveryMethod:'hybrid',approvedBudgetAmount:'10000000.00',status:'open',approvedBy:director.id});
    }
   }
   const periodCode=now.toISOString().slice(0,7),range=calendarPeriod(periodCode);
   for(const tenant of tenants){
    const [period]=await db.select().from(t.accountingPeriods).where(and(eq(t.accountingPeriods.tenantId,tenant.id),eq(t.accountingPeriods.periodCode,periodCode)));
    if(period)await db.update(t.accountingPeriods).set(range).where(eq(t.accountingPeriods.id,period.id));
    else await db.insert(t.accountingPeriods).values({tenantId:tenant.id,periodCode,...range,isLocked:false});
    const existingCosts=await db.select().from(t.costCenters).where(eq(t.costCenters.tenantId,tenant.id));
    if(!existingCosts.length)await db.insert(t.costCenters).values({tenantId:tenant.id,code:'SIM-CC-'+tenant.regionCode,name:'SIM Operations '+tenant.regionCode,status:'active'});
   }
   for(const flagKey of externalIntegrationFlags){
    const [flag]=await db.select().from(t.featureFlags).where(eq(t.featureFlags.flagKey,flagKey));
    if(flag)await db.update(t.featureFlags).set({isEnabled:false}).where(eq(t.featureFlags.id,flag.id));
    else await db.insert(t.featureFlags).values({flagKey,name:flagKey,isEnabled:false});
   }
   const flags=await db.select().from(t.featureFlags);
   if(flags.some(f=>f.isEnabled))throw new Error('Simulation integrations must stay disabled');
   const coverage=(await db.select().from(t.rolePermissions)).map(x=>x.roleId);
   if(roles.some(r=>!coverage.includes(r.id))||new Set(credentials.map(c=>c.role)).size!==roles.length)throw new Error('Incomplete simulation role coverage');
   const transactions=await seedSimulationTransactions(db,url);
   const {rows}=await db.execute(sql`SELECT count(*)::int AS n FROM public.chart_of_accounts`) as {rows:{n:number}[]};
   return {credentials,summary:{transactions,roles:roles.length,permissions:perms.length,users:credentials.length,tenants:tenants.length,programs:programs.length,curricula:(await db.select().from(t.curriculumVersions)).length,cohorts:(await db.select().from(t.cohorts)).length,periods:(await db.select().from(t.accountingPeriods)).length,coa:rows[0]?.n,externalFlags:externalIntegrationFlags.length,externalEnabled:0}};
  });
  return result;
 }finally{await container.close();}
}
