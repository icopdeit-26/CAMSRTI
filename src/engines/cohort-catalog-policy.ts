import {and,eq} from 'drizzle-orm';
import type {AppDatabase} from '@/db/client';
import {programs,curriculumVersions} from '@/db/schema';
import {DomainValidationError} from '@/lib/http/api';
export function validateCohortCatalog(program:{status:string;currentVersion:string;approvedBy:string|null;approvedAt:Date|null;deliveryMethods:string[]}|undefined,versions:ReadonlyArray<{status:string;approvedBy:string|null;approvedAt:Date|null}>,version:string,delivery:string){
 if(!program||program.status!=='published'||!program.approvedBy||!program.approvedAt||program.currentVersion!==version||!program.deliveryMethods.includes(delivery)||versions.length!==1||versions[0]?.status!=='approved'||!versions[0].approvedBy||!versions[0].approvedAt)throw new DomainValidationError('Published approved program, current approved curriculum and supported delivery method required.','COHORT_CATALOG_REQUIRED',409);
}
export async function assertApprovedCohortProgram(db:AppDatabase,programId:string,version:string,delivery:string){
 const [program]=await db.select().from(programs).where(eq(programs.id,programId));
 const versions=await db.select().from(curriculumVersions).where(and(eq(curriculumVersions.programId,programId),eq(curriculumVersions.version,version)));
 validateCohortCatalog(program,versions,version,delivery);
}

/** A valid catalog and approved budget cannot authorize an expired or invalid cohort. */
export function validateCohortSchedule(cohort:{startDate:Date;endDate:Date;minEnrollment:number;maxCapacity:number},now=new Date()){
 const start=cohort.startDate.getTime(),end=cohort.endDate.getTime(),time=now.getTime();
 if(!Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(time)||start>=end||end<=time)throw new DomainValidationError('Cohort must have an ordered schedule and a future end date.','COHORT_SCHEDULE_INVALID',409);
 if(!Number.isSafeInteger(cohort.minEnrollment)||!Number.isSafeInteger(cohort.maxCapacity)||cohort.minEnrollment<1||cohort.maxCapacity<cohort.minEnrollment||cohort.maxCapacity>100000)throw new DomainValidationError('Cohort enrollment capacity is invalid.','COHORT_CAPACITY_INVALID',409);
}
