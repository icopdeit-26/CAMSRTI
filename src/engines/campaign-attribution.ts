import {and,eq,sql} from 'drizzle-orm';
import type {AppDatabase} from '@/db/client';
import {campaigns,leads} from '@/db/schema';
import {DomainValidationError} from '@/lib/http/api';
import {D,roundMoney} from '@/lib/money';

export async function requireAttributionCampaign(db:AppDatabase,tenantId:string,id:string,now=new Date()){
 const [campaign]=await db.select().from(campaigns).where(and(eq(campaigns.id,id),eq(campaigns.tenantId,tenantId)));
 if(!campaign||campaign.status!=='active'||(campaign.startDate&&campaign.startDate>now)||(campaign.endDate&&campaign.endDate<now))
   throw new DomainValidationError('Active campaign not found in current tenant and date window.','CAMPAIGN_NOT_AVAILABLE',404);
 return campaign;
}
export function campaignMetrics(spent:string,leadCount:number,convertedCount:number){
 if(!Number.isSafeInteger(leadCount)||!Number.isSafeInteger(convertedCount)||leadCount<0||convertedCount<0||convertedCount>leadCount||!D(spent).isFinite()||D(spent).isNegative())
   throw new Error('Invalid campaign metrics');
 return {leadCount,convertedCount,conversionRatePct:leadCount?D(convertedCount).mul(100).div(leadCount).toFixed(2):null,
   costPerLead:leadCount?roundMoney(D(spent).div(leadCount)):null,
   costPerConversion:convertedCount?roundMoney(D(spent).div(convertedCount)):null};
}
export async function readCampaignMetrics(db:AppDatabase,tenantId:string,ids:string[]){
 if(!ids.length)return new Map<string,ReturnType<typeof campaignMetrics>>();
 // Join by both campaign and tenant; never count another tenant's records even without RLS.
 const rows=await db.select({id:campaigns.id,spent:campaigns.spentAmount,
   total:sql<number>`count(${leads.id})::int`,converted:sql<number>`count(${leads.id}) filter(where ${leads.stage}='converted')::int`})
   .from(campaigns).leftJoin(leads,and(eq(leads.campaignId,campaigns.id),eq(leads.tenantId,campaigns.tenantId)))
   .where(eq(campaigns.tenantId,tenantId)).groupBy(campaigns.id,campaigns.spentAmount);
 const selected=new Set(ids);
 return new Map(rows.filter(row=>selected.has(row.id)).map(row=>[row.id,campaignMetrics(row.spent,Number(row.total),Number(row.converted))]));
}
