import { NextResponse } from 'next/server';
import { getDbContainer } from '@/db/client';
import { programs, regionalOffices } from '@/db/schema';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const container = getDbContainer();
    await Promise.all([
      container.db.select({ id: programs.id }).from(programs).limit(1),
      container.db.select({ id: regionalOffices.id }).from(regionalOffices).limit(1),
    ]);
    return NextResponse.json({ status: 'healthy', service: 'rti-cyberacademy' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ status: 'unhealthy' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
