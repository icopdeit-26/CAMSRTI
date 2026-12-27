import { z } from 'zod';
import {apiError,apiSuccess,enforceRateLimit,getCorrelationId,getRequestSession,DomainValidationError} from '@/lib/http/api';
import {assertAuthenticated,assertMfaIfPrivileged,assertPermission} from '@/lib/security/rbac';
import {executeFinanceDispatch} from '@/engines/rticore-dispatch-service';
import {DockingError} from '@/engines/cams-journal-contract';
const schema=z.object({action:z.enum(['dispatch','reconcile','reset_retry']),outboxId:z.string().uuid(),reason:z.string().trim().min(12).max(500).optional()});
export async function POST(request:Request){
 const corr=getCorrelationId(request);
 try{enforceRateLimit(request,'finance:docking');const s=await getRequestSession(request);assertAuthenticated(s);assertMfaIfPrivileged(s);assertPermission(s,'finance:post');
 const input=schema.safeParse(await request.json());if(!input.success)throw new DomainValidationError('Invalid integration action.','INVALID_ACTION');
 if(input.data.action==='reset_retry')assertPermission(s,'system:configure');
 const result=await executeFinanceDispatch({tenantId:s.tenantId,userId:s.sub,role:s.roleCode,canReset:input.data.action==='reset_retry'},input.data);
 return apiSuccess(result.data,result.httpStatus,corr);
 }catch(e){return apiError(e instanceof DockingError?new DomainValidationError(e.code,e.code,e.status):e,corr);}
}
