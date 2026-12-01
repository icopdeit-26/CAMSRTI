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
