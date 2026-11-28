import { sql } from 'drizzle-orm';
import type { AppDatabase } from '@/db/client';
export async function consumeSharedLimit(db:AppDatabase,key:string,max:number,windowMs:number):Promise<boolean>{
 if(!Number.isSafeInteger(max)||max<1||max>100000||!Number.isSafeInteger(windowMs)||windowMs<1000||windowMs>3600000)throw new Error('Invalid rate limit configuration');
 const result=await db.execute(sql`INSERT INTO api_rate_limit_windows(bucket,hits,expires_at)
 VALUES (${key},1,clock_timestamp()+(${windowMs} * interval '1 millisecond'))
 ON CONFLICT(bucket) DO UPDATE SET
 hits=CASE WHEN api_rate_limit_windows.expires_at<=clock_timestamp() THEN 1 ELSE LEAST(api_rate_limit_windows.hits+1,100001) END,
 expires_at=CASE WHEN api_rate_limit_windows.expires_at<=clock_timestamp() THEN clock_timestamp()+(${windowMs} * interval '1 millisecond') ELSE api_rate_limit_windows.expires_at END
 RETURNING hits`);
 const rows=Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[];
 const row=rows[0] as {hits?:number}|undefined;
 if(!row||typeof row.hits!=='number')throw new Error('Rate limit storage unavailable');
 return row.hits<=max;
}
