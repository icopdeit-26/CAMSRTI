import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { getDbContainer } from '@/db/client';

export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const container = getDbContainer();
    if (process.env.NODE_ENV === 'production' && container.dialect !== 'postgres') throw new Error('Production requires PostgreSQL');
    const required = fs.readdirSync(path.resolve(process.cwd(), 'drizzle')).filter(f => f.endsWith('.sql'));
    if (required.length === 0) throw new Error('No migration manifest');
    const result = await container.db.execute(sql`SELECT filename FROM _rti_schema_migrations`);
    const rows = (Array.isArray(result) ? result : (result as { rows?: unknown[] }).rows ?? []) as { filename: string }[];
    const applied = new Set(rows.map(row => row.filename));
    if (required.some(file => !applied.has(file))) throw new Error('Required migrations missing');
    return NextResponse.json({ ready: true, service: 'rti-cyberacademy' });
  } catch {
    return NextResponse.json({ ready: false }, { status: 503 });
  }
}
