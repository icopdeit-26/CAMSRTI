import test from 'node:test';
import assert from 'node:assert/strict';
import { validateInputs } from './production-activation-preflight.mjs';
const host = 'ep-shiny-star-bi436oxo-pooler.c-5.ap-southeast-1.aws.neon.tech';
const fixture = {
  NODE_ENV:'production', CAMS_HOSTING_PROFILE:'hostinger-business', CAMS_DEPLOYMENT_STAGE:'production',
  APP_URL:'https://cams.rtiinstitute.id', APP_DOMAIN:'cams.rtiinstitute.id',
  CAMS_EXPECTED_RELEASE_SHA:'a'.repeat(40),
  DATABASE_URL:'postgresql://cams_runtime:fixture-only@'+host+'/camsrti?sslmode=verify-full',
  CAMS_AUDIT_READER_DATABASE_URL:'postgresql://cams_audit_reader:fixture-only@'+host+'/camsrti?sslmode=verify-full'
};
test('accepts approved endpoint, TLS, separate role and full release pin',()=>{
  const result=validateInputs(fixture,'22.12.0');
  assert.equal(result.runtime.username,'cams_runtime');
  assert.equal(result.reader.username,'cams_audit_reader');
});
for(const [name,patch,version,code] of [
  ['wrong node',{},'20.18.0','NODE_VERSION'],
  ['wrong stage',{CAMS_DEPLOYMENT_STAGE:'staging'},'22.12.0','PRODUCTION_PROFILE'],
  ['wrong origin',{APP_URL:'https://other.example'},'22.12.0','PRODUCTION_ORIGIN'],
  ['short release pin',{CAMS_EXPECTED_RELEASE_SHA:'8f45db0'},'22.12.0','EXPECTED_RELEASE_SHA'],
  ['disabled TLS',{NODE_TLS_REJECT_UNAUTHORIZED:'0'},'22.12.0','TLS_DISABLED'],
  ['wrong branch',{DATABASE_URL:fixture.DATABASE_URL.replace('ep-shiny-star-bi436oxo','ep-sparkling-glade-bi0xj6to')},'22.12.0','DATABASE_IDENTITY_OR_TLS'],
  ['weaker TLS',{DATABASE_URL:fixture.DATABASE_URL.replace('verify-full','require')},'22.12.0','DATABASE_IDENTITY_OR_TLS'],
  ['duplicate TLS',{DATABASE_URL:fixture.DATABASE_URL+'&sslmode=disable'},'22.12.0','DATABASE_IDENTITY_OR_TLS'],
  ['invalid channel binding',{DATABASE_URL:fixture.DATABASE_URL+'&channel_binding=disable'},'22.12.0','CHANNEL_BINDING'],
  ['migrator as runtime',{DATABASE_URL:fixture.DATABASE_URL.replace('cams_runtime','cams_migrator')},'22.12.0','IDENTITY_SEPARATION'],
  ['shared reader identity',{CAMS_AUDIT_READER_DATABASE_URL:fixture.DATABASE_URL},'22.12.0','IDENTITY_SEPARATION']
]) test(name,()=>assert.throws(()=>validateInputs({...fixture,...patch},version),new RegExp(code)));

test('production preflight rejects historical staging and arbitrary runtime roles',()=>{for(const role of ['cams_staging_app','other_runtime'])assert.throws(()=>validateInputs({...fixture,DATABASE_URL:fixture.DATABASE_URL.replace('cams_runtime',role)},'22.12.0'),/IDENTITY_SEPARATION/);});
