import { sql } from 'drizzle-orm';
import type { AppDatabase } from '@/db/client';
export async function withTenantTransaction<T>(db:AppDatabase,tenantId:string,work:(tx:AppDatabase)=>Promise<T>):Promise<T>{
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId))throw new Error('Invalid tenant context');
 return db.transaction(async tx=>{
   await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`);
   return work(tx as unknown as AppDatabase);
 });
}
