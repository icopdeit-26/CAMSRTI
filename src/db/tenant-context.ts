import { sql } from 'drizzle-orm';
import {tenants} from './schema';
import type {SessionPayload} from '@/lib/security/auth';
import {assertPermission,assertMfaIfPrivileged,financeReadScope,trainerReadScope,businessReadScope} from '@/lib/security/rbac';
import type { AppDatabase } from '@/db/client';

// Call only on a transaction, with a tenant identity resolved from an authenticated session.
// Never set a session-wide variable or derive this from an untrusted request header.
export async function setTenantContext(tx:AppDatabase,tenantId:string):Promise<void>{
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId))throw new Error('Invalid tenant context');
 await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`);
}
export async function withTenantTransaction<T>(db:AppDatabase,tenantId:string,work:(tx:AppDatabase)=>Promise<T>):Promise<T>{
 return db.transaction(async tx=>{
   const scoped=tx as unknown as AppDatabase;
   await setTenantContext(scoped,tenantId);
   return work(scoped);
 });
}

/** National reads use individual tenant transactions, never a global RLS bypass. */
export async function readAuthorizedTenantScopes<T>(db:AppDatabase,session:SessionPayload,domain:'finance'|'trainer'|'crm'|'admission'|'academic',read:(tx:AppDatabase,tenantId:string)=>Promise<T>):Promise<T[]>{
 assertMfaIfPrivileged(session);
 assertPermission(session,domain+':view');
 const national=(domain==='finance'?financeReadScope(session):domain==='trainer'?trainerReadScope(session):businessReadScope(session,domain))==='national';
 const ids=national?(await db.select({id:tenants.id}).from(tenants)).map(t=>t.id):[session.tenantId];
 const results:T[]=[];
 for(const id of ids) results.push(await withTenantTransaction(db,id,tx=>read(tx,id)));
 return results;
}
