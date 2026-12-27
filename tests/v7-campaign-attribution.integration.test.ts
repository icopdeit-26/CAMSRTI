import {describe,it,expect} from 'vitest';
import {createDatabase,runSqlMigrations} from '@/db/client';
import {bootstrapProduction} from '@/db/production-bootstrap';
import {generateTotpSecret,generateCurrentTotpCode} from '@/lib/security/auth';
import {campaigns,tenants,organizations,leads} from '@/db/schema';
import {registerLeadWithDedup} from '@/engines/enterprise-workflows';
import {campaignMetrics,readCampaignMetrics} from '@/engines/campaign-attribution';
import {withTenantTransaction} from '@/db/tenant-context';
import {eq} from 'drizzle-orm';
describe('M06 campaign attribution',()=>{
 it('calculates decimal metrics without fabricated ROI',()=>{
   expect(campaignMetrics('100.00',3,1)).toEqual({leadCount:3,convertedCount:1,conversionRatePct:'33.33',costPerLead:'33.33',costPerConversion:'100.00'});
   expect(campaignMetrics('0',0,0).conversionRatePct).toBeNull();
   expect(()=>campaignMetrics('1',1,2)).toThrow();
 });
 it('persists attribution only for active same-tenant campaigns and excludes other tenant counts',async()=>{
   const c=createDatabase('pglite://memory');
   try{
     await runSqlMigrations(c);
     const {secret}=generateTotpSecret('marketing@example.invalid');
     const admin=await bootstrapProduction(c.db,{email:'marketing@example.invalid',fullName:'Marketing fixture',legalName:'Synthetic HQ',password:crypto.randomUUID(),mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)});
     const [org]=await c.db.select().from(organizations);
     const [other]=await c.db.insert(tenants).values({organizationId:org!.id,slug:'other-marketing',name:'Other'}).returning();
     const [active,draft,foreign]=await c.db.insert(campaigns).values([
       {tenantId:admin.tenantId,code:'MKT-A',name:'Active',channel:'digital',status:'active',spentAmount:'100.00'},
       {tenantId:admin.tenantId,code:'MKT-D',name:'Draft',channel:'digital',status:'draft'},
       {tenantId:other!.id,code:'MKT-F',name:'Foreign',channel:'digital',status:'active'}
     ]).returning();
     const args={tenantId:admin.tenantId,fullName:'Synthetic lead',email:'lead@example.invalid',phone:'1234567',actorUserId:admin.userId,actorRole:'sales_executive'};
     for(const campaignId of [draft!.id,foreign!.id])await expect(withTenantTransaction(c.db,admin.tenantId,tx=>registerLeadWithDedup(tx,{...args,campaignId}))).rejects.toThrow(/Active campaign/);
     await expect(withTenantTransaction(c.db,admin.tenantId,tx=>registerLeadWithDedup(tx,{...args,actorUserId:undefined,campaignId:active!.id}))).rejects.toThrow(/Authenticated/);
     const created=await withTenantTransaction(c.db,admin.tenantId,tx=>registerLeadWithDedup(tx,{...args,campaignId:active!.id}));
     expect(created?.campaignId).toBe(active!.id);
     await c.db.update(leads).set({stage:'converted'}).where(eq(leads.id,created!.id));
     const foreignLead={tenantId:other!.id,leadCode:'SYNTH-FOREIGN',fullName:'Foreign fixture',email:'foreign@example.invalid',phone:'1234567',campaignId:active!.id,stage:'converted'};
     // Database boundary must reject the invalid reference, even outside the service layer.
     await expect(c.db.insert(leads).values(foreignLead)).rejects.toMatchObject({cause:{code:'23503',constraint:'cams_lead_campaign_tenant_fk'}});
     // A valid foreign-tenant lead must still be excluded from the metric aggregation.
     await c.db.insert(leads).values({...foreignLead,campaignId:foreign!.id});
     const metrics=await readCampaignMetrics(c.db,admin.tenantId,[active!.id,foreign!.id]);
     expect(metrics.size).toBe(1);expect(metrics.get(active!.id)).toEqual({leadCount:1,convertedCount:1,conversionRatePct:'100.00',costPerLead:'100.00',costPerConversion:'100.00'});
   }finally{await c.close();}
 },30000);
});
