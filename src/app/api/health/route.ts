import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDbContainer } from '@/db/client';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const container = getDbContainer();
    await container.db.execute(sql`SELECT 1`);
    return NextResponse.json({
      status: 'healthy',
      service: 'rti-cyberacademy',
      dialect: container.dialect,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: 'unhealthy',
        error: err instanceof Error ? err.message : 'Database check failed',
      },
      { status: 503 }
    );
  }
}
