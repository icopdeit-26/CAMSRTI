import assert from 'node:assert/strict';
import type {Pool} from 'pg';

// Disposable CI only. These policies deliberately do not activate in production:
// nullable global records, HQ aggregation, pre-auth and child tables require explicit paths.
export async function certifyTenantPolicyInventory(pool:Pool){
 const c=await pool.connect();
 const ident=(s:string)=>'"'+s.replaceAll('"','""')+'"';
 try {
  await c.query('BEGIN');
  const db=await c.query("SELECT current_database() AS name");
  assert.equal(process.env.CI,'true');assert.equal(db.rows[0].name,'cams_ci');
  const catalog=await c.query("SELECT c.table_name,c.is_nullable FROM information_schema.columns c JOIN information_schema.tables t USING(table_schema,table_name) WHERE c.table_schema='public' AND c.column_name='tenant_id' AND t.table_type='BASE TABLE' ORDER BY c.table_name");
  assert.ok(catalog.rows.length>=54,'tenant table inventory unexpectedly shrank');
  const tenants=await c.query("SELECT id FROM tenants WHERE slug IN ('rti-jakarta','rti-surabaya') ORDER BY slug");
  assert.equal(tenants.rowCount,2);const a=tenants.rows[0].id,b=tenants.rows[1].id;
  const expected=new Map<string,{a:number;b:number;total:number}>();
  for(const row of catalog.rows){
   const table=ident(row.table_name);
   const {rows}=await c.query('SELECT count(*) FILTER(WHERE tenant_id=$1)::int AS a,count(*) FILTER(WHERE tenant_id=$2)::int AS b,count(*)::int AS total FROM public.'+table,[a,b]);
   expected.set(row.table_name,rows[0]);
   await c.query('ALTER TABLE public.'+table+' ENABLE ROW LEVEL SECURITY');
   await c.query('ALTER TABLE public.'+table+' FORCE ROW LEVEL SECURITY');
   await c.query('CREATE POLICY cams_ci_tenant_scope ON public.'+table+" USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)");
  }
  const enabled=await c.query("SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relrowsecurity AND c.relforcerowsecurity AND c.relname=ANY($1::text[])",[catalog.rows.map(r=>r.table_name)]);
  assert.equal(enabled.rows[0].n,catalog.rows.length);
  await c.query('SET LOCAL ROLE cams_hostinger_ci');
  const runtime=await c.query("SELECT rolsuper OR rolbypassrls AS unsafe FROM pg_roles WHERE rolname=current_user");
  assert.equal(runtime.rows[0].unsafe,false);
  let populated=0,both=0,writes=0;
  const empty:string[]=[];
  for(const row of catalog.rows){
   const name:string=row.table_name,table='public.'+ident(name),counts=expected.get(name)!;
   if(counts.total)populated++;else empty.push(name);
   if(counts.a&&counts.b)both++;
   for(const [tenant,own,other] of [[a,counts.a,b],[b,counts.b,a]] as const){
    await c.query("SELECT set_config('app.tenant_id',$1,true)",[tenant]);
    const visible=await c.query('SELECT count(*)::int AS n FROM '+table);
    assert.equal(visible.rows[0].n,own,name+' own tenant count');
    assert.equal((await c.query('SELECT count(*)::int AS n FROM '+table+' WHERE tenant_id=$1',[other])).rows[0].n,0,name+' cross tenant');
   }
   await c.query("SELECT set_config('app.tenant_id','',true)");
   assert.equal((await c.query('SELECT count(*)::int AS n FROM '+table)).rows[0].n,0,name+' missing context');
   if(counts.a>0&&name!=='audit_events'){
    await c.query("SELECT set_config('app.tenant_id',$1,true)",[a]);
    await c.query('SAVEPOINT denied_tenant_reassignment');
    await assert.rejects(c.query('UPDATE '+table+' SET tenant_id=$1 WHERE tenant_id=$2',[b,a]),/row-level security/i,name+' cross tenant write');
    await c.query('ROLLBACK TO SAVEPOINT denied_tenant_reassignment');
    writes++;
   }
  }
  assert.ok(both>0&&writes>0,'nonvacuous cross tenant fixtures required');
  await c.query('ROLLBACK');
  console.log('PASS direct tenant candidate policies '+JSON.stringify({tables:catalog.rows.length,populated,bothTenantFixtures:both,negativeWriteTables:writes,emptyTables:empty,limitations:'candidate only; child tables, HQ, pre-auth, nullable global records and authenticated route context remain separate'}));
 }finally{await c.query('ROLLBACK').catch(()=>undefined);c.release();}
}
