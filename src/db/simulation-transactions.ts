// Local synthetic fixtures only; never invoke from production or an external database.
import {createHash,randomBytes} from 'node:crypto';
import {eq,and} from 'drizzle-orm';
import type {AppDatabase} from './client';
import {assertLocalSimulation} from './simulation-master';
import * as t from './schema';

export async function seedSimulationTransactions(db:AppDatabase,url:string){
 assertLocalSimulation(process.env,url);
 const [tenant]=await db.select().from(t.tenants).where(eq(t.tenants.slug,'rti-jakarta'));
 if(!tenant)throw new Error('Missing simulation tenant');
 const tenantId=tenant.id;
 const [enrollment]=await db.select().from(t.enrollments).where(eq(t.enrollments.tenantId,tenantId));
 if(!enrollment)throw new Error('Missing enrollment fixture');
 const [student]=await db.select().from(t.students).where(eq(t.students.id,enrollment.studentId));
 const [invoice]=await db.select().from(t.invoices).where(eq(t.invoices.enrollmentId,enrollment.id));
 const [partner]=await db.select().from(t.partners).where(eq(t.partners.tenantId,tenantId));
 const [costCenter]=await db.select().from(t.costCenters).where(eq(t.costCenters.tenantId,tenantId));
 const [module]=await db.select().from(t.learningModules).where(eq(t.learningModules.programId,enrollment.programId));
 const [lab]=await db.select().from(t.labTemplates);
 const [period]=await db.select().from(t.accountingPeriods).where(and(eq(t.accountingPeriods.tenantId,tenantId),eq(t.accountingPeriods.periodCode,new Date().toISOString().slice(0,7))));
 const users=await db.select().from(t.users);
 if(users.some(u=>!u.email.endsWith('@simulation.example.invalid')))throw new Error('Synthetic identities required');
 const actor=(role:string)=>{const u=users.find(x=>x.email.startsWith(role+'.'));if(!u)throw new Error('Missing synthetic actor');return u.id;};
 if(!student?.userId||!invoice||!partner||!costCenter||!module||!lab||!period)throw new Error('Simulation dependencies missing');
 const maker=actor('regional_finance_officer'),checker=actor('national_finance_manager');
 if(maker===checker)throw new Error('Independent actors required');
 await db.insert(t.refunds).values({tenantId,refundNumber:'SIM-REF-001',invoiceId:invoice.id,enrollmentId:enrollment.id,refundAmount:'500000.00',reason:'Synthetic partial tuition refund request',status:'requested',requestedBy:maker});
 await db.insert(t.classCosts).values({tenantId,cohortId:enrollment.cohortId,costCenterId:costCenter.id,costCategory:'learning_material',description:'SIM class materials',plannedAmount:'1000000.00',actualAmount:'750000.00',sourceReference:'SIM-COST-001'});
 await db.insert(t.partnerSettlements).values({tenantId,settlementNumber:'SIM-SET-001',partnerId:partner.id,cohortId:enrollment.cohortId,periodCode:period.periodCode,eligibleCollectionAmount:'15000000.00',schemeApplied:'eligible_net_collection_pct',rateApplied:'22.5000',grossShareAmount:'3375000.00',netPayableAmount:'3375000.00',status:'calculated'});
 // Historical illustrative journal only, not evidence that a real posting engine was executed.
 const [journal]=await db.insert(t.journalEntries).values({tenantId,journalNumber:'SIM-JRN-001',periodCode:period.periodCode,sourceType:'tuition_payment',sourceId:invoice.id,description:'SIM historical tuition receipt',totalDebit:'15000000.00',totalCredit:'15000000.00',status:'posted',createdBy:maker,approvedBy:checker}).returning();
 await db.insert(t.journalLines).values([{journalEntryId:journal!.id,accountCode:'1101-CASH-BANK',costCenterId:costCenter.id,debitAmount:'15000000.00',creditAmount:'0.00'},{journalEntryId:journal!.id,accountCode:'1201-AR-TUITION',costCenterId:costCenter.id,debitAmount:'0.00',creditAmount:'15000000.00'}]);
 await db.insert(t.learningProgress).values({tenantId,studentId:student.id,moduleId:module.id,status:'in_progress',progressPct:50});
 // No token usable by a real lab is retained or distributed.
 await db.insert(t.labSessions).values({tenantId,templateId:lab.id,studentId:student.id,cohortId:enrollment.cohortId,sessionCode:'SIM-LAB-001',networkSegment:'SIM-NO-NETWORK',egressPolicy:'deny_all_prod',ephemeralTokenHash:createHash('sha256').update(randomBytes(32)).digest('hex'),status:'terminated',expiresAt:new Date(Date.now()+3600000),terminatedAt:new Date(),terminationReason:'Synthetic fixture — no remote provisioning',estimatedCost:'0.00'});
 await db.insert(t.graduationRecords).values({tenantId,studentId:student.id,enrollmentId:enrollment.id,cohortId:enrollment.cohortId,programId:enrollment.programId,attendancePct:'90.00',finalScore:'85.00',capstonePassed:false,tuitionCleared:true,eligibilityStatus:'ineligible'});
 const snapshot={simulation:true,enrollmentId:enrollment.id,status:'draft'};
 await db.insert(t.lmsTranscripts).values({tenantId,enrollmentId:enrollment.id,studentId:student.id,cohortId:enrollment.cohortId,snapshot,digest:createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),verificationCode:'SIM-DRAFT-'+randomBytes(12).toString('hex'),createdBy:actor('national_academic_manager')});
 await db.insert(t.notifications).values({tenantId,recipientUserId:student.userId,channel:'in_app',eventType:'simulation_welcome',title:'SIMULATION ONLY',body:'Synthetic in-app notification; no email or WhatsApp sent.'});
 await db.insert(t.qualityFindings).values({tenantId,findingCode:'SIM-QA-001',category:'academic_quality',severity:'medium',summary:'Synthetic finding awaiting corrective action',status:'open',reportedBy:actor('quality_assurance_officer')});
 await db.insert(t.integrationOutbox).values([{tenantId,targetSystem:'rticore_finance',eventType:'simulation_fixture',idempotencyKey:['simulation','finance','001'].join(':'),payload:{simulation:true,journalId:journal!.id},status:'disabled_by_flag'},{tenantId,targetSystem:'trainlive',eventType:'simulation_fixture',idempotencyKey:['simulation','training','001'].join(':'),payload:{simulation:true,cohortId:enrollment.cohortId},status:'disabled_by_flag'}]);
 return {refunds:1,classCosts:1,settlements:1,journals:1,journalLines:2,learningProgress:1,labSessions:1,graduationRecords:1,transcriptDrafts:1,notifications:1,qualityFindings:1,disabledOutbox:2};
}
