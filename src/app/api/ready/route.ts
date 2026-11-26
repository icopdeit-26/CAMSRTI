import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDbContainer, runSqlMigrations } from '@/db/client';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const container = getDbContainer();
    await runSqlMigrations(container);
    await container.db.execute(sql`SELECT 1`);
    return NextResponse.json({
      ready: true,
      service: 'rti-cyberacademy',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ready: false,
        error: err instanceof Error ? err.message : 'Readiness probe failed',
      },
      { status: 503 }
    );
  }
}
