import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activationTargets} from './staging-activation-policy.mjs';
import {assertStagingDatabasePrivileges} from './staging-database-privileges.mjs';
const host='ep-stage.example.invalid';
const url=role=>'postgresql://'+role+':example@'+host+'/camsrti?sslmode=verify-full';
const env={NODE_ENV:'production',CAMS_HOSTING_PROFILE:'hostinger-business',CAMS_DEPLOYMENT_STAGE:'staging',CAMS_STAGING_ACTIVATION_CONFIRM:'HUMAN_BOOTSTRAP_STAGING_V1',
 CAMS_STAGING_ORIGIN:'https://stage.example.invalid',APP_URL:'https://stage.example.invalid',APP_DOMAIN:'stage.example.invalid',
 SESSION_SECRET:'1234567890'.repeat(4),CAMS_BOOTSTRAP_EXPECTED_HOST:host,CAMS_BOOTSTRAP_EXPECTED_DATABASE:'camsrti',CAMS_MIGRATION_DATABASE_URL:url('cams_migrator'),DATABASE_URL:url('cams_staging_app'),CAMS_AUDIT_READER_DATABASE_URL:url('cams_audit_reader')};
test('requires exact isolated targets and three distinct identities',()=>{
 assert.equal(activationTargets(env).targets.length,3);
 for(const patch of [{CAMS_DEPLOYMENT_STAGE:'production'},{CI:'true'},{SESSION_SECRET:'placeholder'},{SESSION_SECRET:undefined},{NODE_TLS_REJECT_UNAUTHORIZED:'0'},{CAMS_STAGING_ORIGIN:'https://cams.rtiinstitute.id',APP_URL:'https://cams.rtiinstitute.id',APP_DOMAIN:'cams.rtiinstitute.id'},{DATABASE_URL:url('cams_migrator')},{DATABASE_URL:url('cams_staging_app').replace(host,'ep-other.example.invalid')},{DATABASE_URL:url('cams_staging_app').replace('verify-full','require')},{DATABASE_URL:url('cams_staging_app')+'&sslmode=disable'},{DATABASE_URL:url('cams_staging_app')+'&host=other.example.invalid'},{CAMS_BOOTSTRAP_EXPECTED_DATABASE:'production'}])assert.throws(()=>activationTargets({...env,...patch}));
});

test('activation targets feed the actual privilege validator for both separate login roles',async()=>{
 const targets=activationTargets(env).targets;
 assert.deepEqual(targets.map(({purpose,role})=>[purpose,role]),[['operator','cams_migrator'],['runtime','cams_staging_app'],['reader','cams_audit_reader']]);
 for(const target of targets.filter(t=>t.purpose!=='operator')){
  let called=0;
  const client={query:async sql=>{called++;assert.ok(sql.includes(target.purpose==='reader'?'cams_audit_reader_global':'public._rti_schema_migrations'));return {rows:[{safe:true}]};}};
  await assertStagingDatabasePrivileges(client,target.purpose);
  assert.equal(called,1);
  await assert.rejects(assertStagingDatabasePrivileges({query:async()=>({rows:[{safe:false}]})},target.purpose),/effective privilege separation/);
 }
});
