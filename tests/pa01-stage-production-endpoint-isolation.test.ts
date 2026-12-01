import { describe, expect, it } from 'vitest';
import { assertHostingerEnvironment } from '@/config/hosting';

const live = 'ep-shiny-star-bi436oxo.c-5.ap-southeast-1.aws.neon.tech';
const pooledLive = live.replace('bi436oxo.', 'bi436oxo-pooler.');
const rehearsal = 'ep-young-breeze-biq8livx.c-5.ap-southeast-1.aws.neon.tech';
const url = (host: string, role = 'cams_staging_app') =>
  'postgresql://' + role + ':synthetic-test-only@' + host + '/camsrti?sslmode=verify-full&channel_binding=require';
const env = (host: string): NodeJS.ProcessEnv => ({
  NODE_ENV: 'production', CAMS_HOSTING_PROFILE: 'hostinger-business',
  CAMS_DEPLOYMENT_STAGE: 'staging', CAMS_STAGING_ORIGIN: 'https://staging-cams.example.invalid',
  APP_URL: 'https://staging-cams.example.invalid', APP_DOMAIN: 'staging-cams.example.invalid',
  SESSION_SECRET: 'synthetic-only-' + 'x'.repeat(40),
  DATABASE_URL: url(host), CAMS_AUDIT_READER_DATABASE_URL: url(rehearsal, 'cams_audit_reader'),
});

describe('PA-01 confirmed production database isolation', () => {
  it.each([live, pooledLive])('rejects production endpoint in staging: %s', host => {
    expect(() => assertHostingerEnvironment(env(host))).toThrow(/Live production database endpoint/);
  });
  it('rejects production audit reader endpoint in staging', () => {
    expect(() => assertHostingerEnvironment({...env(rehearsal), CAMS_AUDIT_READER_DATABASE_URL:url(pooledLive,'cams_audit_reader')})).toThrow(/Live production database endpoint/);
  });
  it('allows separately isolated staging endpoint', () => {
    expect(() => assertHostingerEnvironment(env(rehearsal))).not.toThrow();
  });
  it('does not change managed production configuration', () => {
    expect(() => assertHostingerEnvironment({...env(pooledLive), CAMS_DEPLOYMENT_STAGE:'production', APP_URL:'https://cams.rtiinstitute.id', APP_DOMAIN:'cams.rtiinstitute.id'})).not.toThrow();
  });
});
