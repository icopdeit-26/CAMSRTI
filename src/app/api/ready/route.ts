import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDbContainer } from '@/db/client';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const container = getDbContainer();
    if (process.env.NODE_ENV === 'production' && container.dialect !== 'postgres') throw new Error('Production requires PostgreSQL');
    const result = await container.db.execute(sql`SELECT filename FROM _rti_schema_migrations WHERE filename IN ('0000_initial_enterprise_schema.sql','0001_learning_progress_scope.sql','0002_learning_content_drafts.sql','0003_learning_releases.sql','0004_lms_activities.sql','0005_lms_resources.sql','0006_lms_transcripts.sql','0007_lms_media.sql','0008_lms_final_controls.sql','0009_api_rate_limit.sql','0010_timesheet_maker.sql','0011_ai_advisory_permission.sql')`);
    const rows = Array.isArray(result) ? result : (result as { rows?: unknown[] }).rows ?? [];
    if (rows.length !== 12) throw new Error('Required migrations are missing');
    return NextResponse.json({ ready: true, service: 'rti-cyberacademy' });
  } catch {
    return NextResponse.json({ ready: false }, { status: 503 });
  }
}
