import { z } from 'zod';
import { getDb } from '@/db/client';
import { apiSuccess, apiError, getCorrelationId, getRequestSession, DomainValidationError, enforceRateLimit } from '@/lib/http/api';
import { listOwnSessions, revokeOwnSession } from '@/lib/security/session-management';
import { SESSION_COOKIE_NAME } from '@/lib/security/auth';

export const dynamic='force-dynamic';
const input=z.object({sessionId:z.string().uuid()}).strict();
function noStore<T extends Response>(response:T):T {response.headers.set('Cache-Control','no-store');return response;}

export async function GET(request:Request){
  const correlation=getCorrelationId(request);
  try {
    enforceRateLimit(request,'own-devices');
    const actor=await getRequestSession(request);
    if(!actor)throw new DomainValidationError('Authentication required','UNAUTHORIZED',401);
    return noStore(apiSuccess({sessions:await listOwnSessions(getDb(),actor)},200,correlation));
  }catch(error){return noStore(apiError(error,correlation));}
}

export async function POST(request:Request){
  const correlation=getCorrelationId(request);
  try{
    enforceRateLimit(request,'own-device-revoke');
    // Browser mutations must originate from the configured application.
    const origin=request.headers.get('origin');
    const expected=process.env.APP_URL??new URL(request.url).origin;
    if(request.headers.get('sec-fetch-site')==='cross-site'||(origin!==null&&origin!==expected)||
       !request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
      throw new DomainValidationError('Invalid request origin or content type','ORIGIN_DENIED',403);
    const actor=await getRequestSession(request);
    if(!actor)throw new DomainValidationError('Authentication required','UNAUTHORIZED',401);
    const parsed=input.safeParse(await request.json());
    if(!parsed.success)throw new DomainValidationError('Invalid session identifier');
    if(!await revokeOwnSession(getDb(),actor,parsed.data.sessionId))
      throw new DomainValidationError('Active session not found','SESSION_NOT_FOUND',404);
    const response=noStore(apiSuccess({revoked:true},200,correlation));
    if(parsed.data.sessionId===actor.sessionId)response.cookies.set(SESSION_COOKIE_NAME,'',{httpOnly:true,sameSite:'lax',
      secure:process.env.NODE_ENV==='production',path:'/',maxAge:0});
    return response;
  }catch(error){return noStore(apiError(error,correlation));}
}
