import {randomUUID} from 'node:crypto';
import {and,eq,inArray,sql} from 'drizzle-orm';
import {getDb,type AppDatabase} from '@/db/client';
import {withTenantTransaction,setTenantContext} from '@/db/tenant-context';
import {withAtomicDatabaseMutation} from '@/db/atomic';
import {lmsMedia} from '@/db/schema';
import {learningSession,learningScopeInTransaction,requireCohort} from '@/lib/learning/scope';
import {apiSuccess,apiError,getCorrelationId,getRequestSession,DomainValidationError} from '@/lib/http/api';
import {assertAuthenticated,assertMfaIfPrivileged} from '@/lib/security/rbac';
import type {SessionPayload} from '@/lib/security/auth';
import {recordAuditEvent} from '@/lib/security/audit';
import {detectMedia,mediaDigest,saveScannedMedia,readMedia,MAX_MEDIA} from '@/lib/learning/media';
import {z} from 'zod';
import {parseMediaRange} from '@/lib/learning/range';
export const runtime='nodejs';

async function refreshSession(request:Request,original:SessionPayload){
 const current=await getRequestSession(request);assertAuthenticated(current);assertMfaIfPrivileged(current);
 if(current.sub!==original.sub||current.tenantId!==original.tenantId||current.sessionId!==original.sessionId||current.roleCode!==original.roleCode)throw new DomainValidationError('Session changed.','MEDIA_SCOPE_CHANGED',403);
 return current;
}
async function authorizedMedia(db:AppDatabase,s:SessionPayload,id:string){
 const scope=await learningScopeInTransaction(db,s);
 const [m]=await db.select().from(lmsMedia).where(and(eq(lmsMedia.id,id),eq(lmsMedia.tenantId,s.tenantId)));
 if(!m)throw new DomainValidationError('Not found.','NOT_FOUND',404);
 requireCohort(scope,m.cohortId);return m;
}
async function uploadVersion(db:AppDatabase,s:SessionPayload,cohortId:string,previousId?:string){
 const scope=await learningScopeInTransaction(db,s);
 if(!scope.staff)throw new DomainValidationError('Staff required.','DENIED',403);
 requireCohort(scope,cohortId);
 if(!previousId)return 1;
 const [old]=await db.select().from(lmsMedia).where(and(eq(lmsMedia.id,previousId),eq(lmsMedia.tenantId,s.tenantId),eq(lmsMedia.cohortId,cohortId)));
 if(!old)throw new DomainValidationError('Prior version not found.','NOT_FOUND',404);
 const [successor]=await db.select({id:lmsMedia.id}).from(lmsMedia).where(and(eq(lmsMedia.previousId,previousId),eq(lmsMedia.tenantId,s.tenantId),eq(lmsMedia.cohortId,cohortId)));
 if(successor)throw new DomainValidationError('Prior version already superseded.','MEDIA_VERSION_CONFLICT',409);
 return old.version+1;
}
export async function GET(request:Request){const id=getCorrelationId(request);try{
 const s=await learningSession(request),key=new URL(request.url).searchParams.get('download');
 if(key){if(!z.string().uuid().safeParse(key).success)throw new DomainValidationError('Invalid media.','INVALID_MEDIA');
 const m=await withTenantTransaction(getDb(),s.tenantId,db=>authorizedMedia(db,s,key));
 const bytes=await readMedia(m.storageKey,m.digest);
 if(bytes.length!==m.bytes||mediaDigest(bytes)!==m.digest||detectMedia(m.filename,bytes)!==m.mime)throw new DomainValidationError('Media integrity mismatch.','MEDIA_INTEGRITY',409);
 const stream=new URL(request.url).searchParams.get('stream')==='1'&&['video/mp4','audio/mpeg'].includes(m.mime);
 let range:null|{start:number;end:number}=null;try{range=parseMediaRange(stream?request.headers.get('range'):null,bytes.length);}catch{return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.length,'Cache-Control':'private, no-store'}});}
 const current=await refreshSession(request,s);
 await withAtomicDatabaseMutation(getDb(),async db=>{
 await setTenantContext(db,current.tenantId);
 const latest=await authorizedMedia(db,current,m.id);
 if(latest.digest!==m.digest||latest.storageKey!==m.storageKey||latest.cohortId!==m.cohortId||latest.bytes!==m.bytes||latest.mime!==m.mime||latest.filename!==m.filename)throw new DomainValidationError('Media changed.','MEDIA_SCOPE_CHANGED',409);
 await db.execute(sql`INSERT INTO lms_security_events(tenant_id,actor_id,entity_id,event_type) VALUES(${current.tenantId}::uuid,${current.sub}::uuid,${m.id}::uuid,'media.access')`);
 });
 const headers:Record<string,string>={'Content-Type':m.mime,'Content-Disposition':(stream?'inline':'attachment')+'; filename="'+m.filename+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"};
 if(stream)headers['Accept-Ranges']='bytes';
 if(range){headers['Content-Range']='bytes '+range.start+'-'+range.end+'/'+bytes.length;headers['Content-Length']=String(range.end-range.start+1);return new Response(new Uint8Array(bytes.subarray(range.start,range.end+1)),{status:206,headers});}
 headers['Content-Length']=String(bytes.length);return new Response(new Uint8Array(bytes),{headers});
 }
 return await withTenantTransaction(getDb(),s.tenantId,async db=>{
 const scope=await learningScopeInTransaction(db,s),ids=scope.classes.map(c=>c.id);
 const rows=ids.length?await db.select({id:lmsMedia.id,cohortId:lmsMedia.cohortId,title:lmsMedia.title,filename:lmsMedia.filename,mime:lmsMedia.mime,bytes:lmsMedia.bytes,version:lmsMedia.version}).from(lmsMedia).where(and(eq(lmsMedia.tenantId,s.tenantId),inArray(lmsMedia.cohortId,ids))).limit(200):[];
 const response=apiSuccess({rows},200,id);response.headers.set('Cache-Control','private, no-store');return response;
 });
 }catch(e){return apiError(e,id);}}
export async function POST(request:Request){const id=getCorrelationId(request);try{
 const s=await learningSession(request);
 await withTenantTransaction(getDb(),s.tenantId,async db=>{const scope=await learningScopeInTransaction(db,s);if(!scope.staff)throw new DomainValidationError('Staff required.','DENIED',403);});
 const length=Number(request.headers.get('content-length'));if(!Number.isSafeInteger(length)||length<=0||length>MAX_MEDIA+65536)throw new DomainValidationError('Invalid upload size.','SIZE_LIMIT',413);
 const form=await request.formData();const p=z.object({cohortId:z.string().uuid(),title:z.string().trim().min(1).max(220),previousId:z.string().uuid().optional()}).safeParse({cohortId:form.get('cohortId'),title:form.get('title'),previousId:form.get('previousId')||undefined});const file=form.get('file');
 if(!p.success||!(file instanceof File)||file.size>MAX_MEDIA)throw new DomainValidationError('Invalid upload.','INVALID_MEDIA');
 const data=p.data;
 await withTenantTransaction(getDb(),s.tenantId,db=>uploadVersion(db,s,data.cohortId,data.previousId));
 const bytes=Buffer.from(await file.arrayBuffer());let mime:string;try{mime=detectMedia(file.name,bytes);}catch{throw new DomainValidationError('Unsupported file or signature.','INVALID_MEDIA');}
 const key=randomUUID(),digest=mediaDigest(bytes);
 try{await saveScannedMedia(key,bytes);}catch{throw new DomainValidationError('Upload blocked: scanner unavailable or file rejected.','SCAN_BLOCKED',503);}
 // External storage and PostgreSQL cannot share a commit. Never automatically
 // delete an object after an uncertain commit; private orphan reconciliation is required.
 const current=await refreshSession(request,s);
 const row=await withAtomicDatabaseMutation(getDb(),async db=>{
 await setTenantContext(db,current.tenantId);
 const version=await uploadVersion(db,current,data.cohortId,data.previousId);
 const [created]=await db.insert(lmsMedia).values({...data,version,tenantId:current.tenantId,filename:file.name,mime,bytes:bytes.length,digest,storageKey:key,createdBy:current.sub}).returning();
 if(!created)throw new Error('Media metadata insert failed');
 await recordAuditEvent(db,{tenantId:current.tenantId,actorUserId:current.sub,actorRole:current.roleCode,action:'learning.media.created',entityType:'lms_media',entityId:created.id,payload:{cohortId:data.cohortId,version,digest,bytes:bytes.length}});
 return created;
 });
 return apiSuccess({id:row.id},201,id);
 }catch(e){return apiError(e,id);}}
