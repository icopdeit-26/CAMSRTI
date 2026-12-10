import {describe,it,expect} from 'vitest';
import {assertDedicatedSimulationBinding} from '@/config/hosting';
describe('managed dedicated simulation binding',()=>{
 const host='ep-royal-grass-bi8wn738.c-5.ap-southeast-1.aws.neon.tech';
 const origin='https://cams-staging.rtiinstitute.id';
 const url=(role:string)=>{const u=new URL('postgresql://'+host+'/camsrti_simulation?sslmode=verify-full');u.username=role;u.password='fixture-only';return u.toString();};
 const env:NodeJS.ProcessEnv={NODE_ENV:'production',CAMS_HOSTING_PROFILE:'hostinger-business',CAMS_DEPLOYMENT_STAGE:'staging',CAMS_STAGING_ORIGIN:origin,APP_URL:origin,APP_DOMAIN:'cams-staging.rtiinstitute.id',DATABASE_URL:url('cams_runtime'),CAMS_AUDIT_READER_DATABASE_URL:url('cams_audit_reader')};
 it('accepts exact independently provisioned staging identity',()=>expect(()=>assertDedicatedSimulationBinding(env)).not.toThrow());
 it('rejects mismatched origins, hosts, roles, missing reader and weak TLS',()=>{
  const patches:Partial<NodeJS.ProcessEnv>[]=[
   {APP_URL:'https://cams.rtiinstitute.id'},{CAMS_STAGING_ORIGIN:'https://other.example.invalid'},
   {DATABASE_URL:url('cams_runtime').replace(host,'ep-shiny-star-bi436oxo.c-5.ap-southeast-1.aws.neon.tech')},
   {DATABASE_URL:url('cams_runtime').replace('/camsrti_simulation','/camsrti')},
   {DATABASE_URL:url('cams_simulation_owner')},{CAMS_AUDIT_READER_DATABASE_URL:url('cams_runtime')},
   {CAMS_AUDIT_READER_DATABASE_URL:''},{DATABASE_URL:url('cams_runtime').replace('verify-full','require')},
   {CAMS_AUDIT_READER_DATABASE_URL:url('cams_audit_reader').replace(host,host.replace('.c-5','-pooler.c-5'))},
   {NODE_TLS_REJECT_UNAUTHORIZED:'0'}
  ];
  for(const patch of patches)expect(()=>assertDedicatedSimulationBinding({...env,...patch})).toThrow();
 });
 it('leaves the separate production binding and generic CI path unchanged',()=>{
  expect(()=>assertDedicatedSimulationBinding({CAMS_HOSTING_PROFILE:'hostinger-business',CAMS_DEPLOYMENT_STAGE:'production'} as NodeJS.ProcessEnv)).not.toThrow();
  expect(()=>assertDedicatedSimulationBinding({CAMS_DEPLOYMENT_STAGE:'staging'} as NodeJS.ProcessEnv)).not.toThrow();
 });
});
