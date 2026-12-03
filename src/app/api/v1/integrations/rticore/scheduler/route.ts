import {and,eq,inArray,or,isNull,lte,lt,asc,sql} from 'drizzle-orm';
import {z} from 'zod';
import {getDb} from '@/db/client';
import {withTenantTransaction} from '@/db/tenant-context';
import {featureFlags,integrationOutbox} from '@/db/schema';
import {apiError,apiSuccess,getCorrelationId,DomainValidationError} from '@/lib/http/api';
import {validToken} from '@/engines/cams-journal-contract';
import {executeFinanceDispatch} from '@/engines/rticore-dispatch-service';
import {MAX_ATTEMPTS} from '@/engines/rticore-dispatch-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(request:Request){
 const corr=getCorrelationId(request);
 try{
 if(process.env.FEATURE_RTICORE_FINANCE_SYNC!=='true'||process.env.FEATURE_RTICORE_RETRY_SCHEDULER!=='true')throw new DomainValidationError('Scheduler disabled.','SCHEDULER_DISABLED',503);
 const secret=process.env.RTICORE_SCHEDULER_TOKEN;
 if(!secret||secret===process.env.RTICORE_FINANCE_API_TOKEN||!validToken(request.headers.get('authorization'),secret))throw new DomainValidationError('Unauthorized.','UNAUTHORIZED',401);
 const tenant=z.string().uuid().safeParse(process.env.RTICORE_SCHEDULER_TENANT_ID);if(!tenant.success)throw new DomainValidationError('Scheduler tenant required.','SCHEDULER_CONFIG_REQUIRED',503);
 const {dispatch,reconcile}=await withTenantTransaction(getDb(),tenant.data,async db=>{
 const [flag]=await db.select().from(featureFlags).where(eq(featureFlags.flagKey,'FEATURE_RTICORE_FINANCE_SYNC'));
 if(!flag?.isEnabled)throw new DomainValidationError('Integration disabled.','INTEGRATION_DISABLED',503);
 const now=new Date(),scope=and(eq(integrationOutbox.tenantId,tenant.data),eq(integrationOutbox.targetSystem,'rticore_finance'),or(isNull(integrationOutbox.leaseExpiresAt),lte(integrationOutbox.leaseExpiresAt,now)));
 const dispatch=await db.select({id:integrationOutbox.id}).from(integrationOutbox).where(and(scope,inArray(integrationOutbox.status,['pending','failed','disabled_by_flag','dispatching']),lt(integrationOutbox.attemptCount,MAX_ATTEMPTS),or(isNull(integrationOutbox.nextAttemptAt),lte(integrationOutbox.nextAttemptAt,now)))).orderBy(asc(integrationOutbox.createdAt)).limit(2);
 const reconcile=await db.select({id:integrationOutbox.id}).from(integrationOutbox).where(and(scope,eq(integrationOutbox.status,'acknowledged'),inArray(integrationOutbox.reconciliationStatus,['unreconciled','received','pending_review']),or(isNull(integrationOutbox.processedAt),lte(integrationOutbox.processedAt,new Date(now.getTime()-60000))),or(isNull(integrationOutbox.nextAttemptAt),lte(integrationOutbox.nextAttemptAt,now)))).orderBy(asc(sql`coalesce(${integrationOutbox.nextAttemptAt},${integrationOutbox.processedAt},${integrationOutbox.createdAt})`),asc(integrationOutbox.id)).limit(1);
 return {dispatch,reconcile};
 });
 const actor={tenantId:tenant.data,userId:null,role:'rticore_retry_scheduler',canReset:false};
 const results=[];
 for(const [rows,action] of [[dispatch,'dispatch'],[reconcile,'reconcile']] as const){
  for(const row of rows){try{const r=await executeFinanceDispatch(actor,{outboxId:row.id,action});results.push({id:row.id,action,...r.data});}catch(e){results.push({id:row.id,action,status:'skipped_or_failed',code:e instanceof DomainValidationError?e.code:'EXECUTION_FAILED'});}}
 }
 return apiSuccess({selected:results.length,results},200,corr);
 }catch(e){return apiError(e,corr);}
}
