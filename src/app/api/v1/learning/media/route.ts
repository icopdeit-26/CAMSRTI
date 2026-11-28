import {randomUUID} from 'node:crypto';
import {and,eq,inArray,sql} from 'drizzle-orm';
import {getDb} from '@/db/client';
import {lmsMedia} from '@/db/schema';
import {learningSession,learningScope,requireCohort} from '@/lib/learning/scope';
import {apiSuccess,apiError,getCorrelationId,DomainValidationError} from '@/lib/http/api';
import {detectMedia,mediaDigest,saveScannedMedia,readMedia,deleteMedia,MAX_MEDIA} from '@/lib/learning/media';
import {z} from 'zod';
import {parseMediaRange} from '@/lib/learning/range';
export const runtime='nodejs';
export async function GET(request:Request){const id=getCorrelationId(request);try{
 const s=await learningSession(request),scope=await learningScope(s),db=getDb(),key=new URL(request.url).searchParams.get('download');
 if(key){if(!z.string().uuid().safeParse(key).success)throw new DomainValidationError('Invalid media.','INVALID_MEDIA');
 const [m]=await db.select().from(lmsMedia).where(and(eq(lmsMedia.id,key),eq(lmsMedia.tenantId,s.tenantId)));if(!m)throw new DomainValidationError('Not found.','NOT_FOUND',404);requireCohort(scope,m.cohortId);
 const bytes=await readMedia(m.storageKey,m.digest);
 const stream=new URL(request.url).searchParams.get('stream')==='1'&&['video/mp4','audio/mpeg'].includes(m.mime);
 let range:null|{start:number;end:number}=null;try{range=parseMediaRange(stream?request.headers.get('range'):null,bytes.length);}catch{return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.length}});}
 await db.execute(sql`INSERT INTO lms_security_events(tenant_id,actor_id,entity_id,event_type) VALUES(${s.tenantId}::uuid,${s.sub}::uuid,${m.id}::uuid,'media.access')`);
 const headers:Record<string,string>={'Content-Type':m.mime,'Content-Disposition':(stream?'inline':'attachment')+'; filename="'+m.filename+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"};
 if(stream)headers['Accept-Ranges']='bytes';
 if(range){headers['Content-Range']='bytes '+range.start+'-'+range.end+'/'+bytes.length;headers['Content-Length']=String(range.end-range.start+1);return new Response(new Uint8Array(bytes.subarray(range.start,range.end+1)),{status:206,headers});}
 headers['Content-Length']=String(bytes.length);return new Response(new Uint8Array(bytes),{headers});
 }
 const ids=scope.classes.map(c=>c.id);const rows=ids.length?await db.select({id:lmsMedia.id,cohortId:lmsMedia.cohortId,title:lmsMedia.title,filename:lmsMedia.filename,mime:lmsMedia.mime,bytes:lmsMedia.bytes,version:lmsMedia.version}).from(lmsMedia).where(and(eq(lmsMedia.tenantId,s.tenantId),inArray(lmsMedia.cohortId,ids))).limit(200):[];return apiSuccess({rows},200,id);
 }catch(e){return apiError(e,id);}}
export async function POST(request:Request){const id=getCorrelationId(request);try{
 const s=await learningSession(request),scope=await learningScope(s),db=getDb();if(!scope.staff)throw new DomainValidationError('Staff required.','DENIED',403);
 const length=Number(request.headers.get('content-length'));if(!Number.isSafeInteger(length)||length<=0||length>MAX_MEDIA+65536)throw new DomainValidationError('Invalid upload size.','SIZE_LIMIT',413);
 const form=await request.formData();const p=z.object({cohortId:z.string().uuid(),title:z.string().trim().min(1).max(220),previousId:z.string().uuid().optional()}).safeParse({cohortId:form.get('cohortId'),title:form.get('title'),previousId:form.get('previousId')||undefined});const file=form.get('file');
 if(!p.success||!(file instanceof File)||file.size>MAX_MEDIA)throw new DomainValidationError('Invalid upload.','INVALID_MEDIA');requireCohort(scope,p.data.cohortId);
 let version=1;if(p.data.previousId){const [old]=await db.select().from(lmsMedia).where(and(eq(lmsMedia.id,p.data.previousId),eq(lmsMedia.tenantId,s.tenantId),eq(lmsMedia.cohortId,p.data.cohortId)));if(!old)throw new DomainValidationError('Prior version not found.','NOT_FOUND',404);version=old.version+1;}
 const bytes=Buffer.from(await file.arrayBuffer());let mime:string;try{mime=detectMedia(file.name,bytes);}catch{throw new DomainValidationError('Unsupported file or signature.','INVALID_MEDIA');}
 const key=randomUUID();try{await saveScannedMedia(key,bytes);}catch{throw new DomainValidationError('Upload blocked: scanner unavailable or file rejected.','SCAN_BLOCKED',503);}
 try{const [row]=await db.insert(lmsMedia).values({...p.data,version,tenantId:s.tenantId,filename:file.name,mime,bytes:bytes.length,digest:mediaDigest(bytes),storageKey:key,createdBy:s.sub}).returning();return apiSuccess({id:row?.id},201,id);}catch(e){await deleteMedia(key).catch(()=>{});throw e;}
 }catch(e){return apiError(e,id);}}
