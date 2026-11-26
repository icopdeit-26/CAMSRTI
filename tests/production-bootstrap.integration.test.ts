import {describe,it,expect} from 'vitest';
import {createDatabase,runSqlMigrations} from '@/db/client';
import {bootstrapProduction} from '@/db/production-bootstrap';
import {generateTotpSecret,generateCurrentTotpCode} from '@/lib/security/auth';
import {users,featureFlags} from '@/db/schema';
describe('Production bootstrap',()=>{it('creates only an MFA administrator and rejects repeat bootstrap',async()=>{
 const db=createDatabase('pglite://memory');
 try{
 await runSqlMigrations(db);
 const {secret}=generateTotpSecret('initial@example.invalid');
 const input={email:'initial@example.invalid',fullName:'Initial administrator',legalName:'Test organization',password:crypto.randomUUID(),mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)};
 await bootstrapProduction(db.db,input);
 const rows=await db.db.select().from(users);
 expect(rows).toHaveLength(1);expect(rows[0]?.mfaEnabled).toBe(true);expect(rows[0]?.passwordHash).not.toBe(input.password);
 expect((await db.db.select().from(featureFlags)).every(f=>!f.isEnabled)).toBe(true);
 await expect(bootstrapProduction(db.db,input)).rejects.toThrow(/clean migrated database/);
 }finally{await db.close();}
},30000);});
