import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { getDbContainer } from '@/db/client';

export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const container = getDbContainer();
    if (process.env.NODE_ENV === 'production' && container.dialect !== 'postgres') throw new Error('Production requires PostgreSQL');
    const required = fs.readdirSync(path.resolve(process.cwd(), 'drizzle')).filter(f => f.endsWith('.sql'));
    if (required.length === 0) throw new Error('No migration manifest');
    const result = await container.db.execute(sql`SELECT filename, checksum FROM _rti_schema_migrations`);
    const rows = (Array.isArray(result) ? result : (result as { rows?: unknown[] }).rows ?? []) as { filename: string; checksum: string | null }[];
    const applied = new Map(rows.map(row => [row.filename,row.checksum]));
    if (required.some(file => !applied.has(file))) throw new Error('Required migrations missing');
    for (const file of required) {
      const expected=applied.get(file);
      if (!expected) throw new Error('Unverified historical migration checksum');
      if (createHash('sha256').update(fs.readFileSync(path.resolve(process.cwd(),'drizzle',file))).digest('hex')!==expected) throw new Error('Migration checksum mismatch');
    }
    return NextResponse.json({ ready: true, service: 'rti-cyberacademy' });
  } catch {
    return NextResponse.json({ ready: false }, { status: 503 });
  }
}
