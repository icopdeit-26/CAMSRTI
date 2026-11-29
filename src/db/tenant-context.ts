import { sql } from 'drizzle-orm';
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
