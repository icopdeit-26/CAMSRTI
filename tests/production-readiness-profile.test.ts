import { describe, expect, it } from 'vitest';
import { assertProductionReadinessProfile } from '@/config/hosting';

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
