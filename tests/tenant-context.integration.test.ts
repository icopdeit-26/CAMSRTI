import {describe,it,expect} from 'vitest';
import {sql} from 'drizzle-orm';
import {createDatabase} from '@/db/client';
import {withTenantTransaction} from '@/db/tenant-context';
describe('tenant context transaction boundary',()=>{
 it('sets a validated local context and cleans it after success and failure',async()=>{
  const db=createDatabase('pglite://memory');
  const tenant='11111111-1111-4111-8111-111111111111';
  try {
   const context=await withTenantTransaction(db.db,tenant,async tx=>tx.execute(sql`SELECT current_setting('app.tenant_id',true) AS tenant`));
   expect((context as unknown as {rows:{tenant:string}[]}).rows[0]?.tenant).toBe(tenant);
   await expect(withTenantTransaction(db.db,tenant,async()=>{throw new Error('rollback test');})).rejects.toThrow('rollback test');
   const outside=await db.db.execute(sql`SELECT NULLIF(current_setting('app.tenant_id',true),'') AS tenant`);
   expect((outside as unknown as {rows:{tenant:string|null}[]}).rows[0]?.tenant).toBeNull();
   await expect(withTenantTransaction(db.db,'bad-context',async()=>undefined)).rejects.toThrow('Invalid tenant context');
  } finally{await db.close();}
 });
});
