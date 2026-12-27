import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { getDbContainer } from '@/db/client';
import { assertHostingerEnvironment, assertProductionReadinessProfile, assertProductionDatabaseBinding, assertDedicatedSimulationBinding, isHostingerBusiness } from '@/config/hosting';
import { verifyAuditReaderConnection } from '@/lib/security/audit';

export const dynamic = 'force-dynamic';
export async function GET(request?: Request) {
  let phase = 'production_profile';
  try {
    assertProductionReadinessProfile(request);
    phase = 'hosting_environment';
    assertHostingerEnvironment();
    phase = 'production_database_binding';
    assertProductionDatabaseBinding();
    phase = 'simulation_database_binding';
    assertDedicatedSimulationBinding();
    phase = 'database_connection';
    const container = getDbContainer();
    if (isHostingerBusiness()) {
      phase = 'runtime_privilege';
      const privilege = await container.db.execute(sql`SELECT r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR has_schema_privilege(current_user,'public','CREATE') OR has_table_privilege(current_user,'public._rti_schema_migrations','INSERT,UPDATE,DELETE,TRUNCATE') OR has_table_privilege(current_user,'public.audit_events','UPDATE,DELETE,TRUNCATE') OR EXISTS (SELECT 1 FROM unnest(ARRAY['roles','permissions','role_permissions']) AS catalog(name) WHERE has_table_privilege(current_user,'public.'||name,'INSERT,UPDATE,DELETE,TRUNCATE')) OR has_table_privilege(current_user,'public.feature_flags','INSERT,DELETE,TRUNCATE') OR EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','S') AND pg_has_role(current_user,c.relowner,'MEMBER')) AS unsafe FROM pg_roles r WHERE r.rolname=current_user`);
      const checks = (Array.isArray(privilege) ? privilege : (privilege as {rows?: unknown[]}).rows ?? []) as {unsafe:boolean}[];
      if (checks.length !== 1 || checks[0]?.unsafe !== false) throw new Error('Runtime database privilege separation required');
      phase = 'coa_least_privilege';
      const coa = await container.db.execute(sql`SELECT has_table_privilege(current_user,'public.chart_of_accounts','SELECT') AND NOT has_table_privilege(current_user,'public.chart_of_accounts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AND NOT has_any_column_privilege(current_user,'public.chart_of_accounts','INSERT,UPDATE,REFERENCES') AS safe`);
      const coaRows=(Array.isArray(coa)?coa:(coa as {rows?:unknown[]}).rows??[]) as {safe:boolean}[];
      if(coaRows.length!==1||coaRows[0]?.safe!==true)throw new Error('COA runtime must be read-only');
      phase = 'release_identity';
      if (!/^[a-f0-9]{40}$/.test(process.env.NEXT_PUBLIC_CAMS_BUILD_SHA ?? '')) throw new Error('Deployment commit unknown');
      // The core business-test staging baseline has narrower coverage than production.
      // Never report staging ready on the previously empty/unsecured schema.
      if(process.env.CAMS_DEPLOYMENT_STAGE==='staging'){
        phase = 'staging_core_rls';
        const core=await container.db.execute(sql`SELECT count(*)::int AS enforced FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('students','graduation_records','certificates','alumni_profiles','competency_passports','enrollments','tenant_memberships','user_sessions','audit_events','journal_entries','journal_lines') AND c.relrowsecurity AND c.relforcerowsecurity AND EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid)`);
        const coreRows=(Array.isArray(core)?core:(core as {rows?:unknown[]}).rows??[]) as {enforced:number}[];
        if(coreRows[0]?.enforced!==11)throw new Error('Core staging RLS incomplete');
        phase = 'simulation_full_rls';
        const coverage=await container.db.execute(sql`SELECT count(*)::int AS total, count(*) FILTER (WHERE c.relrowsecurity AND c.relforcerowsecurity AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid))::int AS enforced FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname='tenant_id' AND NOT a.attisdropped WHERE n.nspname='public' AND c.relkind IN ('r','p')`);
        const scoped=(Array.isArray(coverage)?coverage:(coverage as {rows?:unknown[]}).rows??[]) as {total:number;enforced:number}[];
        if(scoped.length!==1||!scoped[0]||scoped[0].total<55||scoped[0].total!==scoped[0].enforced)throw new Error('Dedicated simulation tenant RLS incomplete');
        phase = 'simulation_external_flags';
        const flags=await container.db.execute(sql`SELECT NOT EXISTS(SELECT 1 FROM public.feature_flags WHERE is_enabled) AS safe`);
        const flagRows=(Array.isArray(flags)?flags:(flags as {rows?:unknown[]}).rows??[]) as {safe:boolean}[];
        if(flagRows.length!==1||flagRows[0]?.safe!==true)throw new Error('Simulation integrations must remain disabled');
        phase = 'audit_gateway';
        const gateway=await container.db.execute(sql`SELECT to_regprocedure('cams_audit_private.chain_head()') IS NOT NULL AND to_regprocedure('cams_audit_private.append_event(jsonb)') IS NOT NULL AND NOT has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') AND has_function_privilege(current_user,'cams_audit_private.chain_head()','EXECUTE') AND has_function_privilege(current_user,'cams_audit_private.append_event(jsonb)','EXECUTE') AS safe`);
        const gatewayRows=(Array.isArray(gateway)?gateway:(gateway as {rows?:unknown[]}).rows??[]) as {safe:boolean}[];
        if(gatewayRows[0]?.safe!==true)throw new Error('Core staging audit gateway incomplete');
        phase = 'independent_audit_reader';
        await verifyAuditReaderConnection();
      }
      // Production readiness must not be green with zero/partial direct tenant RLS.
      // This is a necessary catalog check, not a substitute for route or policy certification.
      if((process.env.CAMS_DEPLOYMENT_STAGE??'production')==='production'){
        phase = 'production_direct_rls';
        const coverage=await container.db.execute(sql`SELECT count(*)::int AS total, count(*) FILTER (WHERE c.relrowsecurity AND c.relforcerowsecurity AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid))::int AS enforced FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname='tenant_id' AND NOT a.attisdropped WHERE n.nspname='public' AND c.relkind IN ('r','p')`);
        const rows=(Array.isArray(coverage)?coverage:(coverage as {rows?:unknown[]}).rows??[]) as {total:number;enforced:number}[];
        if(!rows[0]||rows[0].total<54||rows[0].total!==rows[0].enforced)throw new Error('Production direct tenant RLS incomplete');
        phase = 'production_transcript_proof';
        const proof=await container.db.execute(sql`SELECT COALESCE((
 SELECT c.relrowsecurity AND c.relforcerowsecurity AND row_security_active(c.oid)
 AND has_table_privilege(current_user,c.oid,'SELECT')
 AND has_table_privilege(current_user,c.oid,'INSERT')
 AND has_table_privilege(current_user,c.oid,'UPDATE')
 AND NOT has_table_privilege(current_user,c.oid,'DELETE,TRUNCATE,TRIGGER')
 AND (SELECT count(*) FROM pg_policy p WHERE p.polrelid=c.oid)=2
 AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polname='cams_transcript_proof_tenant' AND p.polcmd='*' AND p.polpermissive AND p.polroles=ARRAY[0::oid] AND p.polqual IS NOT NULL AND p.polwithcheck IS NOT NULL)
 AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polname='cams_transcript_proof_exact_lookup' AND p.polcmd='r' AND p.polpermissive AND p.polroles=ARRAY[0::oid] AND p.polqual IS NOT NULL)
 AND EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_proc f ON f.oid=t.tgfoid WHERE t.tgrelid=to_regclass('public.lms_transcripts') AND t.tgname='cams_transcript_proof_sync' AND NOT t.tgisinternal AND t.tgenabled IN ('O','A') AND t.tgtype=29 AND f.oid=to_regprocedure('public.cams_sync_transcript_proof()') AND NOT f.prosecdef)
 FROM pg_class c WHERE c.oid=to_regclass('public.lms_transcript_public_proofs')
),false) AS safe`);
        const proofRows=(Array.isArray(proof)?proof:(proof as {rows?:unknown[]}).rows??[]) as {safe:boolean}[];
        if(proofRows.length!==1||proofRows[0]?.safe!==true)throw new Error('Public transcript proof controls incomplete');
        phase = 'production_accounting_period_uniqueness';
        const periodIndex=await container.db.execute(sql`SELECT COALESCE((
 SELECT i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
 AND i.indrelid=to_regclass('public.accounting_periods')
 AND i.indnkeyatts=2 AND i.indnatts=2 AND i.indpred IS NULL AND i.indexprs IS NULL
 AND pg_get_indexdef(i.indexrelid,1,true)='tenant_id'
 AND pg_get_indexdef(i.indexrelid,2,true)='period_code'
 FROM pg_index i WHERE i.indexrelid=to_regclass('public.cams_accounting_period_tenant_code_uq')),false) AS safe`);
        const periodIndexRows=(Array.isArray(periodIndex)?periodIndex:(periodIndex as {rows?:unknown[]}).rows??[]) as {safe:boolean}[];
        if(periodIndexRows.length!==1||periodIndexRows[0]?.safe!==true)throw new Error('Accounting period uniqueness control incomplete');
        phase = 'production_child_rls';
        const child=await container.db.execute(sql`SELECT c.relrowsecurity AND c.relforcerowsecurity AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid) AS enforced FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('journal_lines','learning_releases')`);
        const childRows=(Array.isArray(child)?child:(child as {rows?:unknown[]}).rows??[]) as {enforced:boolean}[];
        if(childRows.length!==2||childRows.some(r=>r.enforced!==true))throw new Error('Production child RLS incomplete');
        phase = 'audit_gateway';
        const gateway=await container.db.execute(sql`SELECT to_regprocedure('cams_audit_private.chain_head()') IS NOT NULL AND to_regprocedure('cams_audit_private.append_event(jsonb)') IS NOT NULL AND NOT has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') AND has_function_privilege(current_user,'cams_audit_private.chain_head()','EXECUTE') AND has_function_privilege(current_user,'cams_audit_private.append_event(jsonb)','EXECUTE') AS safe`);
        const gatewayRows=(Array.isArray(gateway)?gateway:(gateway as {rows?:unknown[]}).rows??[]) as {safe:boolean}[];
        if(gatewayRows[0]?.safe!==true)throw new Error('Production append-only audit gateway incomplete');
        phase = 'independent_audit_reader';
        await verifyAuditReaderConnection();
      }
    }
    phase = 'database_dialect';
    if (process.env.NODE_ENV === 'production' && container.dialect !== 'postgres') throw new Error('Production requires PostgreSQL');
    phase = 'migration_files';
    const required = fs.readdirSync(path.resolve(process.cwd(), 'drizzle')).filter(f => f.endsWith('.sql'));
    if (required.length === 0) throw new Error('No migration manifest');
    phase = 'migration_ledger';
    const result = await container.db.execute(sql`SELECT filename, checksum FROM _rti_schema_migrations`);
    const rows = (Array.isArray(result) ? result : (result as { rows?: unknown[] }).rows ?? []) as { filename: string; checksum: string | null }[];
    const applied = new Map(rows.map(row => [row.filename,row.checksum]));
    if (rows.length !== required.length || applied.size !== required.length || required.some(file => !applied.has(file))) throw new Error('Migration inventory mismatch');
    phase = 'migration_checksum';
    for (const file of required) {
      const expected=applied.get(file);
      if (!expected) throw new Error('Unverified historical migration checksum');
      if (createHash('sha256').update(fs.readFileSync(path.resolve(process.cwd(),'drizzle',file))).digest('hex')!==expected) throw new Error('Migration checksum mismatch');
    }
    return NextResponse.json({ ready: true, service: 'rti-cyberacademy', commit: process.env.NEXT_PUBLIC_CAMS_BUILD_SHA ?? 'unknown' }, {headers:{'Cache-Control':'no-store'}});
  } catch {
    // Server-side phase only: never emit database URLs, query errors or credentials.
    console.warn('[CAMS_READINESS_FAILED]', phase);
    return NextResponse.json({ ready: false }, { status: 503, headers:{'Cache-Control':'no-store'} });
  }
}
