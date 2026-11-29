// Operator-only direct TLS verification. Never print connection strings or secrets.
import {Client} from 'pg';
import assert from 'node:assert/strict';
import {TLSSocket} from 'node:tls';

async function check(raw,identity,host,database){
 const url=new URL(raw??'');
 assert.ok(['postgres:','postgresql:'].includes(url.protocol)&&url.hostname===host&&url.username===identity&&url.pathname==='/'+database&&url.searchParams.getAll('sslmode').length===1&&url.searchParams.get('sslmode')==='verify-full','invalid staging connection target');
 const client=new Client({connectionString:url.toString(),connectionTimeoutMillis:10000});
 try{
  await client.connect();
  const stream=client.connection.stream;
  assert.ok(stream instanceof TLSSocket&&stream.encrypted&&stream.authorized,'TLS certificate not verified');
  const result=await client.query("SELECT current_user AS identity,current_database() AS db, NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication) AS safe FROM pg_roles WHERE rolname=current_user");
  assert.equal(result.rows[0]?.identity,identity);assert.equal(result.rows[0]?.db,database);assert.equal(result.rows[0]?.safe,true);
  if(identity==='cams_audit_reader'){
   const r=await client.query("SELECT has_table_privilege(current_user,'public.audit_events','SELECT') AND NOT has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') AND NOT has_table_privilege(current_user,'public.users','SELECT') AS safe");
   assert.equal(r.rows[0]?.safe,true);
  }else{
   const r=await client.query("SELECT has_function_privilege(current_user,'cams_audit_private.append_event(jsonb)','EXECUTE') AND NOT has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') AS safe");
   assert.equal(r.rows[0]?.safe,true);
  }
  console.log(JSON.stringify({identity,database,tls:'VERIFIED',privileges:'PASS'}));
 }finally{await client.end();}
}
async function main(){
 assert.equal(process.env.CAMS_DEPLOYMENT_STAGE,'staging');
 const host=process.env.CAMS_STAGING_EXPECTED_DB_HOST,db=process.env.CAMS_STAGING_EXPECTED_DATABASE;
 assert.ok(host&&db,'explicit staging database host and name required');
 await check(process.env.DATABASE_URL,'cams_staging_app',host,db);
 await check(process.env.CAMS_AUDIT_READER_DATABASE_URL,'cams_audit_reader',host,db);
}
main().catch(()=>{console.error('Staging TLS or privilege verification failed; credentials not printed.');process.exitCode=1;});
