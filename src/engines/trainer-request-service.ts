import { withAtomicDatabaseMutation } from '@/db/atomic';
import { and, eq } from 'drizzle-orm';
import type { AppDatabase } from '@/db/client';
import { trainerAssignments, trainerTimesheets, trainers } from '@/db/schema';
import { DomainValidationError } from '@/lib/http/api';
import { recordAuditEvent } from '@/lib/security/audit';
import { calculateTrainerMandays } from './trainer-engine';

export async function submitTrainerTimesheet(db: AppDatabase, p: {tenantId:string; userId:string; role:string; assignmentId:string; activityType:string; workDate:Date; rawActualHours:number; evidenceNotes:string}) {
  return withAtomicDatabaseMutation(db, async db => {
  const [assignment] = await db.select().from(trainerAssignments).where(and(eq(trainerAssignments.id,p.assignmentId),eq(trainerAssignments.tenantId,p.tenantId)));
  if (!assignment || ['cancelled','substituted','draft'].includes(assignment.status)) throw new DomainValidationError('Eligible assignment not found.','ASSIGNMENT_NOT_FOUND',404);
  const [trainer] = await db.select().from(trainers).where(and(eq(trainers.id,assignment.trainerId),eq(trainers.userId,p.userId)));
  if (!trainer) throw new DomainValidationError('Only the assigned trainer may submit.','TRAINER_OWNERSHIP_REQUIRED',403);
  if (!Number.isFinite(p.workDate.getTime()) || p.workDate.toISOString().slice(0,10)<assignment.startAt.toISOString().slice(0,10) || p.workDate.toISOString().slice(0,10)>assignment.endAt.toISOString().slice(0,10) || p.workDate.toISOString().slice(0,10)>new Date().toISOString().slice(0,10)) throw new DomainValidationError('Work date outside assignment or in future.','INVALID_WORK_DATE');
  if (!Number.isFinite(p.rawActualHours) || p.rawActualHours<=0 || p.rawActualHours>24 || p.evidenceNotes.trim().length<5) throw new DomainValidationError('Hours and evidence required.','INVALID_TIMESHEET');
  const rows=await db.select().from(trainerTimesheets).where(and(eq(trainerTimesheets.assignmentId,assignment.id),eq(trainerTimesheets.activityType,p.activityType)));
  if(rows.some(r=>r.status!=='rejected'&&r.workDate.toISOString().slice(0,10)===p.workDate.toISOString().slice(0,10)))throw new DomainValidationError('Activity already submitted.','DUPLICATE_TIMESHEET',409);
  const hours=calculateTrainerMandays({rawActualHours:p.rawActualHours,eligibleHours:p.rawActualHours,hoursPerManday:assignment.hoursPerManday,roundingRule:'exact'});
  const [created]=await db.insert(trainerTimesheets).values({tenantId:p.tenantId,assignmentId:assignment.id,trainerId:trainer.id,activityType:p.activityType,workDate:p.workDate,rawActualHours:hours.rawActualHours,eligibleHours:'0.00',computedMandays:'0.0000',evidenceNotes:p.evidenceNotes,status:'submitted',submittedBy:p.userId}).returning();
  await recordAuditEvent(db,{tenantId:p.tenantId,actorUserId:p.userId,actorRole:p.role,action:'trainer.timesheet.submitted',entityType:'trainer_timesheet',entityId:created?.id,payload:{assignmentId:assignment.id}});
  return created;
  });
}

export async function rejectTrainerTimesheet(db:AppDatabase,p:{tenantId:string;timesheetId:string;userId:string;role:string}) {
  return withAtomicDatabaseMutation(db, async db => {
 const [sheet]=await db.select().from(trainerTimesheets).where(and(eq(trainerTimesheets.id,p.timesheetId),eq(trainerTimesheets.tenantId,p.tenantId)));
 if(!sheet||sheet.status!=='submitted'||!sheet.submittedBy)throw new DomainValidationError('Persisted submitted timesheet required.','TIMESHEET_NOT_REVIEWABLE',409);
 if(sheet.submittedBy===p.userId)throw new DomainValidationError('Independent checker required.','SELF_APPROVAL_BLOCKED',403);
 const [updated]=await db.update(trainerTimesheets).set({status:'rejected',verifiedBy:p.userId,verifiedAt:new Date()}).where(and(eq(trainerTimesheets.id,sheet.id),eq(trainerTimesheets.tenantId,p.tenantId),eq(trainerTimesheets.status,'submitted'))).returning();
 if(!updated)throw new DomainValidationError('Timesheet changed.','TIMESHEET_NOT_REVIEWABLE',409);
 await recordAuditEvent(db,{tenantId:p.tenantId,actorUserId:p.userId,actorRole:p.role,action:'trainer.timesheet.rejected',entityType:'trainer_timesheet',entityId:sheet.id,payload:{assignmentId:sheet.assignmentId}});
 return updated;
  });
}
