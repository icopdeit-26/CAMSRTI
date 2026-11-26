import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDbContainer } from '@/db/client';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const container = getDbContainer();
    if (process.env.NODE_ENV === 'production' && container.dialect !== 'postgres') throw new Error('Production requires PostgreSQL');
    await container.db.execute(sql`SELECT 1 FROM _rti_schema_migrations LIMIT 1`);
    return NextResponse.json({ ready: true, service: 'rti-cyberacademy' });
  } catch {
    return NextResponse.json({ ready: false }, { status: 503 });
  }
}
