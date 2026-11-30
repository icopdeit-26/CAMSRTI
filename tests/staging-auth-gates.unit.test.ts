import {describe,it,expect} from 'vitest';
import {sessionTtlSeconds} from '../src/lib/security/auth';
import {assertHostingerEnvironment} from '../src/config/hosting';
const env={NODE_ENV:'production' as const,CAMS_HOSTING_PROFILE:'hostinger-business',APP_URL:'https://stage.example.invalid',APP_DOMAIN:'stage.example.invalid',CAMS_DEPLOYMENT_STAGE:'staging',CAMS_STAGING_ORIGIN:'https://stage.example.invalid',DATABASE_URL:'postgresql://runtime:example@db.example.invalid/cams?sslmode=verify-full',SESSION_SECRET:'1234567890'.repeat(4)};
describe('Staging and authentication gates',()=>{
 it('accepts only isolated explicit staging origin',()=>{expect(()=>assertHostingerEnvironment(env)).not.toThrow();expect(()=>assertHostingerEnvironment({...env,CAMS_STAGING_ORIGIN:'https://cams.rtiinstitute.id',APP_URL:'https://cams.rtiinstitute.id',APP_DOMAIN:'cams.rtiinstitute.id'})).toThrow();expect(()=>assertHostingerEnvironment({...env,CAMS_DEPLOYMENT_STAGE:'production'})).toThrow();});
 it('uses bounded consistent TTL',()=>{expect(sessionTtlSeconds('8')).toBe(28800);for(const value of ['0','13','NaN','1.5','-1',''])expect(()=>sessionTtlSeconds(value)).toThrow();});
});
