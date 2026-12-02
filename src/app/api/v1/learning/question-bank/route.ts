import { z } from 'zod';
import { and,eq,desc } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {withTenantTransaction,setTenantContext} from '@/db/tenant-context';
import {withAtomicDatabaseMutation} from '@/db/atomic';
import {recordAuditEvent} from '@/lib/security/audit';
import { lmsQuestionBank } from '@/db/schema';
import { apiError,apiSuccess,getCorrelationId,DomainValidationError } from '@/lib/http/api';
import { learningSession,isManager } from '@/lib/learning/scope';
import { questionSchema } from '@/lib/learning/activity';
const input=z.object({category:z.string().trim().min(1).max(100),difficulty:z.enum(['basic','intermediate','advanced']),question:questionSchema,previousId:z.string().uuid().optional()});
async function authorize(request:Request){const s=await learningSession(request);if(!isManager(s))throw new DomainValidationError('Academic manager required.','BANK_DENIED',403);return s;}
export async function GET(request:Request){const id=getCorrelationId(request);try{const s=await authorize(request);return await withTenantTransaction(getDb(),s.tenantId,async db=>{const questions=await db.select().from(lmsQuestionBank).where(eq(lmsQuestionBank.tenantId,s.tenantId)).orderBy(desc(lmsQuestionBank.createdAt)).limit(200);return apiSuccess({questions},200,id);});}catch(e){return apiError(e,id);}}
export async function POST(request:Request){const id=getCorrelationId(request);try{const s=await authorize(request);const p=input.safeParse(await request.json());if(!p.success)throw new DomainValidationError('Invalid question.','INVALID_QUESTION');const d=p.data;return await withAtomicDatabaseMutation(getDb(),async db=>{await setTenantContext(db,s.tenantId);let version=1;if(d.previousId){const [previous]=await db.select().from(lmsQuestionBank).where(and(eq(lmsQuestionBank.id,d.previousId),eq(lmsQuestionBank.tenantId,s.tenantId)));if(!previous)throw new DomainValidationError('Version not found.','NOT_FOUND',404);version=previous.version+1;}const [row]=await db.insert(lmsQuestionBank).values({...d,tenantId:s.tenantId,createdBy:s.sub,version}).returning();if(!row)throw new Error('Question insert failed');await recordAuditEvent(db,{tenantId:s.tenantId,actorUserId:s.sub,actorRole:s.roleCode,action:'learning.question.created',entityType:'lms_question',entityId:row.id,payload:{version,previousId:d.previousId??null}});return apiSuccess(row,201,id);});}catch(e){return apiError(e,id);}}
