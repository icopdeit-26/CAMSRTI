import {and,eq,inArray,or,isNull,lte,lt,asc,sql} from 'drizzle-orm';
import type {AppDatabase} from '@/db/client';
import {integrationOutbox} from '@/db/schema';
import {MAX_ATTEMPTS} from '@/engines/rticore-dispatch-policy';

/** Caller supplies an authorized tenant transaction; explicit scope also guards selection. */
export async function selectDueRticoreWork(db:AppDatabase,tenantId:string,now:Date){
 if(!Number.isFinite(now.getTime()))throw new Error('Invalid scheduler time');
 const scope=and(eq(integrationOutbox.tenantId,tenantId),eq(integrationOutbox.targetSystem,'rticore_finance'),or(isNull(integrationOutbox.leaseExpiresAt),lte(integrationOutbox.leaseExpiresAt,now)));
 const dispatch=await db.select({id:integrationOutbox.id}).from(integrationOutbox).where(and(scope,inArray(integrationOutbox.status,['pending','failed','disabled_by_flag','dispatching']),lt(integrationOutbox.attemptCount,MAX_ATTEMPTS),or(isNull(integrationOutbox.nextAttemptAt),lte(integrationOutbox.nextAttemptAt,now)))).orderBy(asc(sql`coalesce(${integrationOutbox.nextAttemptAt},${integrationOutbox.createdAt})`),asc(integrationOutbox.id)).limit(2);
 const reconcile=await db.select({id:integrationOutbox.id}).from(integrationOutbox).where(and(scope,eq(integrationOutbox.status,'acknowledged'),inArray(integrationOutbox.reconciliationStatus,['unreconciled','received','pending_review']),or(isNull(integrationOutbox.processedAt),lte(integrationOutbox.processedAt,new Date(now.getTime()-60000))),or(isNull(integrationOutbox.nextAttemptAt),lte(integrationOutbox.nextAttemptAt,now)))).orderBy(asc(sql`coalesce(${integrationOutbox.nextAttemptAt},${integrationOutbox.processedAt},${integrationOutbox.createdAt})`),asc(integrationOutbox.id)).limit(1);
 return {dispatch,reconcile};
}
