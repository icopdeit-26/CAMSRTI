import test from 'node:test';
import assert from 'node:assert/strict';
import {validateFinanceTarget,verifyFinanceBaseline,assertFinanceState,PREVIOUS,MIGRATION} from './production-accounting-period-preflight.mjs';

const host='ep-shiny-star-bi436oxo.c-5.ap-southeast-1.aws.neon.tech';
const env={NODE_ENV:'production',CAMS_HOSTING_PROFILE:'hostinger-business',CAMS_DEPLOYMENT_STAGE:'production',APP_URL:'https://cams.rtiinstitute.id',APP_DOMAIN:'cams.rtiinstitute.id',CAMS_EXPECTED_RELEASE_SHA:'a'.repeat(40),DATABASE_URL:'postgresql://cams_runtime:fixture-only@'+host+'/camsrti?sslmode=verify-full',CAMS_AUDIT_READER_DATABASE_URL:'postgresql://cams_audit_reader:fixture-only@'+host+'/camsrti?sslmode=verify-full',CAMS_MIGRATION_DATABASE_URL:'postgresql://cams_migrator:fixture-only@'+host+'/camsrti?sslmode=verify-full',CAMS_FINANCE_PREFLIGHT_CONFIRM:'ACCOUNTING_PERIOD_0015_READ_ONLY',CAMS_BOOTSTRAP_EXPECTED_HOST:host,CAMS_BOOTSTRAP_EXPECTED_DATABASE:'camsrti'};
const entries=[...Array.from({length:17},(_,i)=>({filename:'historical-'+i,checksum:'a'.repeat(64)})),{filename:PREVIOUS,checksum:'b'.repeat(64)}];
const files=new Map([...entries.map(x=>[x.filename,x.checksum]),[MIGRATION,'c'.repeat(64)]]);
test('read-only finance preflight requires approved direct verified target',()=>{
 assert.equal(validateFinanceTarget(env,'22.12.0').hostname,host);
 for(const patch of [{CAMS_FINANCE_PREFLIGHT_CONFIRM:''},{CAMS_BOOTSTRAP_EXPECTED_DATABASE:'other'},{CAMS_MIGRATION_DATABASE_URL:env.CAMS_MIGRATION_DATABASE_URL.replace('verify-full','require')},{CAMS_MIGRATION_DATABASE_URL:env.CAMS_MIGRATION_DATABASE_URL.replace('cams_migrator','cams_runtime')},{CAMS_MIGRATION_DATABASE_URL:env.CAMS_MIGRATION_DATABASE_URL.replace(host,host.replace('.','-pooler.'))}]){
  assert.throws(()=>validateFinanceTarget({...env,...patch},'22.12.0'));
 }
});
test('exact 18 baseline requires 0014 and excludes 0015',()=>{
 assert.doesNotThrow(()=>verifyFinanceBaseline(entries,files));
 for(const rows of [entries.slice(0,17),[...entries,{filename:MIGRATION,checksum:'c'.repeat(64)}],[...entries.slice(0,17),entries[0]],[...entries.slice(0,17),{filename:PREVIOUS,checksum:'d'.repeat(64)}]])assert.throws(()=>verifyFinanceBaseline(rows,files));
 assert.throws(()=>verifyFinanceBaseline(entries,new Map(entries.map(x=>[x.filename,x.checksum]))));
});
test('duplicate groups, unexpected index or missing RLS fail closed',()=>{
 const valid={duplicate_free:true,index_absent:true,proof_enforced:true,period_rls:true};
 assert.doesNotThrow(()=>assertFinanceState(valid));
 for(const field of Object.keys(valid))assert.throws(()=>assertFinanceState({...valid,[field]:false}));
 assert.throws(()=>assertFinanceState(undefined));
});
