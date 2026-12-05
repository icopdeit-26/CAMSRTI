import { describe, expect, it } from 'vitest';
import { assertProductionReadinessProfile, assertProductionDatabaseBinding } from '@/config/hosting';

describe('canonical production readiness profile', () => {
  const domain = 'cams.rtiinstitute.id';
  const publicRequest = () => new Request('https://' + domain + '/api/ready');
  it('rejects missing and misspelled managed profile on public origin', () => {
    expect(() => assertProductionReadinessProfile(publicRequest(), { NODE_ENV: 'production' })).toThrow();
    expect(() => assertProductionReadinessProfile(publicRequest(), { NODE_ENV: 'production', CAMS_HOSTING_PROFILE: 'hostinger' })).toThrow();
  });
  it('rejects staging profile on production origin', () => {
    expect(() => assertProductionReadinessProfile(publicRequest(), {
      NODE_ENV: 'production', CAMS_HOSTING_PROFILE: 'hostinger-business', CAMS_DEPLOYMENT_STAGE: 'staging',
    })).toThrow();
  });
  it('recognizes reverse proxy host hints without treating them as authorization', () => {
    const request = new Request('http://localhost:3000/api/ready', { headers: { 'x-forwarded-host': domain.toUpperCase() + ':443' } });
    expect(() => assertProductionReadinessProfile(request, { NODE_ENV: 'production' })).toThrow();
  });
  it('recognizes configured canonical production origin without a request', () => {
    expect(() => assertProductionReadinessProfile(undefined, { NODE_ENV: 'production', APP_URL: 'https://' + domain })).toThrow();
    expect(() => assertProductionReadinessProfile(undefined, { NODE_ENV: 'production', APP_DOMAIN: domain })).toThrow();
  });
  it('permits the correct production profile to proceed to all subsequent readiness checks', () => {
    expect(() => assertProductionReadinessProfile(publicRequest(), {
      NODE_ENV: 'production', CAMS_HOSTING_PROFILE: 'hostinger-business', CAMS_DEPLOYMENT_STAGE: 'production',
    })).not.toThrow();
  });
  it('does not interfere with isolated CI and noncanonical staging origins', () => {
    expect(() => assertProductionReadinessProfile(new Request('http://localhost:3000/api/ready'), { NODE_ENV: 'test' })).not.toThrow();
    expect(() => assertProductionReadinessProfile(new Request('https://staging.example.invalid/api/ready'), {
      NODE_ENV: 'production', CAMS_HOSTING_PROFILE: 'hostinger-business', CAMS_DEPLOYMENT_STAGE: 'staging',
    })).not.toThrow();
  });
});

describe('canonical production database binding',()=>{
 const host='ep-shiny-star-bi436oxo.c-5.ap-southeast-1.aws.neon.tech';
 const fixture={NODE_ENV:'production' as const,CAMS_HOSTING_PROFILE:'hostinger-business',CAMS_DEPLOYMENT_STAGE:'production',DATABASE_URL:'postgresql://cams_runtime:fixture-only@'+host+'/camsrti?sslmode=verify-full',CAMS_AUDIT_READER_DATABASE_URL:'postgresql://cams_audit_reader:fixture-only@'+host+'/camsrti?sslmode=verify-full'};
 it('accepts the same approved endpoint for runtime and audit reader, direct or pooled',()=>{
  expect(()=>assertProductionDatabaseBinding(fixture)).not.toThrow();
  expect(()=>assertProductionDatabaseBinding({...fixture,DATABASE_URL:fixture.DATABASE_URL.replace(host,host.replace('.','-pooler.')),CAMS_AUDIT_READER_DATABASE_URL:fixture.CAMS_AUDIT_READER_DATABASE_URL.replace(host,host.replace('.','-pooler.'))})).not.toThrow();
 });
 it('rejects wrong branch, database, role, TLS, missing reader and endpoint mismatch',()=>{
  for(const patch of [{DATABASE_URL:fixture.DATABASE_URL.replace(host,'rehearsal.example.invalid')},{DATABASE_URL:fixture.DATABASE_URL.replace('/camsrti','/other')},{DATABASE_URL:fixture.DATABASE_URL.replace('cams_runtime','cams_staging_app')},{DATABASE_URL:fixture.DATABASE_URL.replace('verify-full','require')},{CAMS_AUDIT_READER_DATABASE_URL:''},{CAMS_AUDIT_READER_DATABASE_URL:fixture.CAMS_AUDIT_READER_DATABASE_URL.replace(host,host.replace('.','-pooler.'))}])expect(()=>assertProductionDatabaseBinding({...fixture,...patch})).toThrow();
 });
 it('does not apply production binding to isolated staging or generic CI',()=>{
  expect(()=>assertProductionDatabaseBinding({NODE_ENV:'production',CAMS_HOSTING_PROFILE:'hostinger-business',CAMS_DEPLOYMENT_STAGE:'staging'})).not.toThrow();
  expect(()=>assertProductionDatabaseBinding({NODE_ENV:'test'})).not.toThrow();
 });
});
