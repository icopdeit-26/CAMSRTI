import {describe,it,expect} from 'vitest';
import {personaPlan,stagingPersonaTarget,STAGING_HOST} from '@/db/simulation-persona-operator';
import {ROLE_DEFINITIONS} from '@/db/rbac-catalog';

describe('native staging persona operator boundaries',()=>{
 it('creates unique synthetic persona identities for every role and second regional partner',()=>{
  const plan=personaPlan();
  expect(plan).toHaveLength(32);
  expect(new Set(plan.map(p=>p.role))).toEqual(new Set(ROLE_DEFINITIONS.map(r=>r.code)));
  expect(new Set(plan.map(p=>p.email)).size).toBe(32);
  expect(plan.every(p=>p.email.endsWith('@simulation.example.invalid'))).toBe(true);
  expect(plan.filter(p=>p.role==='partner_administrator').map(p=>p.tenant).sort()).toEqual(['rti-jakarta','rti-surabaya']);
  expect(plan.find(p=>p.role==='super_admin')?.tenant).toBe('rti-hq');
 });
 it('requires exact staging host, database, owner, TLS and explicit protected confirmation',()=>{
  const url=new URL('postgresql://'+STAGING_HOST+'/camsrti_simulation?sslmode=verify-full');
  url.username='cams_simulation_owner';url.password='synthetic-test-only';
  const env:NodeJS.ProcessEnv={NODE_ENV:'test',CAMS_DEPLOYMENT_STAGE:'staging',CAMS_SIMULATION_NATIVE_CONFIRM:'STAGING_PERSONAS_ONLY',CAMS_CHANGE_APPROVAL_REFERENCE:'fixture',CAMS_SIMULATION_OWNER_DATABASE_URL:url.toString()};
  expect(stagingPersonaTarget(env).hostname).toBe(STAGING_HOST);
  for(const patch of ([{NODE_ENV:'production'},{CI:'true'},{DATABASE_URL:'pglite://memory'},{CAMS_DEPLOYMENT_STAGE:'production'},{CAMS_SIMULATION_NATIVE_CONFIRM:''},{CAMS_CHANGE_APPROVAL_REFERENCE:''},{NODE_TLS_REJECT_UNAUTHORIZED:'0'}] satisfies Partial<NodeJS.ProcessEnv>[]))expect(()=>stagingPersonaTarget({...env,...patch})).toThrow();
  for(const bad of [url.toString().replace(STAGING_HOST,'ep-shiny-star-bi436oxo.c-5.ap-southeast-1.aws.neon.tech'),url.toString().replace('/camsrti_simulation','/camsrti'),url.toString().replace('cams_simulation_owner','cams_runtime'),url.toString().replace('verify-full','require'),url.toString()+'&sslmode=disable',url.toString().replace(STAGING_HOST,STAGING_HOST.replace('.c-5','-pooler.c-5'))])expect(()=>stagingPersonaTarget({...env,CAMS_SIMULATION_OWNER_DATABASE_URL:bad})).toThrow();
 });
});
