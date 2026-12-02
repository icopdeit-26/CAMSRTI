import {describe,it,expect,beforeAll,afterAll,vi} from 'vitest';
import {createDatabase,runSqlMigrations,type AppDatabase} from '@/db/client';
import {seedEnterpriseDatabase} from '@/db/seed-data';
import {students,users,cohorts,tenants,enrollments,lmsMedia} from '@/db/schema';
import {eq} from 'drizzle-orm';
import type {SessionPayload} from '@/lib/security/auth';
const mocks=vi.hoisted(()=>({db:null as AppDatabase|null,session:null as SessionPayload|null}));
vi.mock('@/db/client',async original=>({...await original<typeof import('@/db/client')>(),getDb:()=>mocks.db!}));
vi.mock('@/lib/http/api',async original=>({...await original<typeof import('@/lib/http/api')>(),getRequestSession:async()=>mocks.session,enforceRateLimit:()=>{}}));
import {GET,POST} from '@/app/api/v1/learning/media/route';
describe('LMS private media metadata authorization',()=>{
 let close:()=>Promise<void>,student:SessionPayload,mediaId:string;
 beforeAll(async()=>{
 const c=createDatabase('pglite://memory');mocks.db=c.db;close=c.close;await runSqlMigrations(c);await seedEnterpriseDatabase(c.db);
 const [st]=await c.db.select().from(students);const [u]=await c.db.select().from(users).where(eq(users.id,st!.userId!));
 const [e]=await c.db.select().from(enrollments).where(eq(enrollments.studentId,st!.id));const [co]=await c.db.select().from(cohorts).where(eq(cohorts.id,e!.cohortId));const [tenant]=await c.db.select().from(tenants).where(eq(tenants.id,st!.tenantId));
 student={sub:u!.id,email:u!.email,fullName:u!.fullName,tenantId:st!.tenantId,tenantSlug:tenant!.slug,isHeadquarters:false,roleCode:'student',portalKey:'student_learning',isPrivileged:false,canApproveFinance:false,approvalAuthorityLimit:'0',mfaVerified:true,permissions:['learning:view'],sessionId:'test'};
 const [m]=await c.db.insert(lmsMedia).values({tenantId:st!.tenantId,cohortId:co!.id,title:'Fixture',filename:'fixture.pdf',mime:'application/pdf',bytes:8,digest:'a'.repeat(64),storageKey:crypto.randomUUID(),createdBy:u!.id}).returning();mediaId=m!.id;
 },60000);
 afterAll(async()=>{await close();});
 it('lists own cohort metadata without exposing private storage key or digest',async()=>{mocks.session=student;const r=await GET(new Request('http://localhost/api/v1/learning/media'));expect(r.status).toBe(200);const rows=(await r.json()).data.rows;const row=rows.find((x:{id:string})=>x.id===mediaId);expect(row).toBeDefined();expect(row).not.toHaveProperty('storageKey');expect(row).not.toHaveProperty('digest');});
 it('denies unauthenticated and other-tenant identities before external download',async()=>{const req=()=>new Request('http://localhost/api/v1/learning/media?download='+mediaId);mocks.session=null;expect((await GET(req())).status).toBe(401);const [other]=await mocks.db!.select().from(tenants).where(eq(tenants.slug,'rti-surabaya'));mocks.session={...student,tenantId:other!.id};expect([403,404]).toContain((await GET(req())).status);});
 it('rejects student upload before parsing or storage',async()=>{mocks.session=student;expect((await POST(new Request('http://localhost/api/v1/learning/media',{method:'POST'}))).status).toBe(403);});
});
