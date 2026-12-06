import test from 'node:test';
import assert from 'node:assert/strict';
import {validateActivation,activationMode,assertActivationCheckout,assertEmptyOperatorTarget} from './production-activate.mjs';
const host='ep-shiny-star-bi436oxo.c-5.ap-southeast-1.aws.neon.tech';
const pool=host.replace('.','-pooler.');
const env={NODE_ENV:'production',CAMS_HOSTING_PROFILE:'hostinger-business',CAMS_DEPLOYMENT_STAGE:'production',APP_URL:'https://cams.rtiinstitute.id',APP_DOMAIN:'cams.rtiinstitute.id',CAMS_EXPECTED_RELEASE_SHA:'a'.repeat(40),DATABASE_URL:'postgresql://cams_runtime:fixture-only@'+pool+'/camsrti?sslmode=verify-full',CAMS_AUDIT_READER_DATABASE_URL:'postgresql://cams_audit_reader:fixture-only@'+pool+'/camsrti?sslmode=verify-full',CAMS_MIGRATION_DATABASE_URL:'postgresql://cams_migrator:fixture-only@'+host+'/camsrti?sslmode=verify-full',CAMS_BOOTSTRAP_EXPECTED_HOST:host,CAMS_BOOTSTRAP_EXPECTED_DATABASE:'camsrti',CAMS_BOOTSTRAP_CONFIRM:'INITIAL_EMPTY_DATABASE'};
test('approved direct migrator and pooled runtime',()=>assert.doesNotThrow(()=>validateActivation(env,'22.12.0')));
for(const [name,patch] of [
 ['missing confirmation',{CAMS_BOOTSTRAP_CONFIRM:''}],
 ['wrong database',{CAMS_BOOTSTRAP_EXPECTED_DATABASE:'other'}],
 ['wrong operator host',{CAMS_BOOTSTRAP_EXPECTED_HOST:'other.example'}],
 ['pooled operator',{CAMS_MIGRATION_DATABASE_URL:env.CAMS_MIGRATION_DATABASE_URL.replace(host,pool)}],
 ['runtime role as migrator',{CAMS_MIGRATION_DATABASE_URL:env.CAMS_MIGRATION_DATABASE_URL.replace('cams_migrator','cams_runtime')}],
 ['wrong branch',{CAMS_MIGRATION_DATABASE_URL:env.CAMS_MIGRATION_DATABASE_URL.replace('ep-shiny-star-bi436oxo','ep-other')}],
 ['unverified tls',{CAMS_MIGRATION_DATABASE_URL:env.CAMS_MIGRATION_DATABASE_URL.replace('verify-full','require')}],
 ['duplicate ssl',{CAMS_MIGRATION_DATABASE_URL:env.CAMS_MIGRATION_DATABASE_URL+'&sslmode=disable'}],
 ['nonproduction stage',{CAMS_DEPLOYMENT_STAGE:'staging'}]
])test(name,()=>assert.throws(()=>validateActivation({...env,...patch},'22.12.0')));

test('activation requires exact full approved commit and clean checkout',()=>{const sha='a'.repeat(40);assert.doesNotThrow(()=>assertActivationCheckout(sha,sha,''));assert.throws(()=>assertActivationCheckout(sha,'b'.repeat(40),''));assert.throws(()=>assertActivationCheckout(sha,sha,' M scripts/production-activate.mjs'));assert.throws(()=>assertActivationCheckout(sha,sha,'?? untracked.ts'));assert.throws(()=>assertActivationCheckout('a', 'a',''));});
test('operator preflight rejects populated or wrong database before enrollment',()=>{const identity={role:'cams_migrator',db:'camsrti',tls:true,bypassrls:true,superuser:false};assert.doesNotThrow(()=>assertEmptyOperatorTarget(identity,true));for(const candidate of [{...identity,role:'cams_runtime'},{...identity,db:'other'},{...identity,tls:false},{...identity,bypassrls:false},{...identity,superuser:true},{...identity,bypassrls:undefined},undefined])assert.throws(()=>assertEmptyOperatorTarget(candidate,true));assert.throws(()=>assertEmptyOperatorTarget(identity,false));assert.throws(()=>assertEmptyOperatorTarget(identity,undefined));});

test('activation permits explicit read-only preflight but rejects unexpected or combined flags',()=>{assert.equal(activationMode([]),'apply');assert.equal(activationMode(['--preflight-only']),'preflight');for(const args of [['--apply'],['--force'],['--preflight-only','--apply']])assert.throws(()=>activationMode(args));});
