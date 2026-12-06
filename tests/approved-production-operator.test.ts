import { describe, expect, it } from 'vitest';
import { assertMasterOperatorIdentity } from '../src/db/approved-production-operator';
import { assertProductionDatabaseBinding } from '../src/config/hosting';

describe('production master operator identity', () => {
  const identity = {role:'cams_migrator',db:'camsrti',tls:true,bypassrls:true,superuser:false};
  it('requires one verified non-superuser migrator with RLS visibility', () => {
    expect(() => assertMasterOperatorIdentity([identity])).not.toThrow();
    for (const row of [
      {...identity,role:'cams_runtime'}, {...identity,db:'other'},
      {...identity,tls:false}, {...identity,bypassrls:false}, {...identity,superuser:true}
    ]) expect(() => assertMasterOperatorIdentity([row])).toThrow();
    expect(() => assertMasterOperatorIdentity([])).toThrow();
    expect(() => assertMasterOperatorIdentity([identity,identity])).toThrow();
  });
  it('requires separate live runtime and audit reader identities on the same endpoint', () => {
    const host='ep-shiny-star-bi436oxo-pooler.c-5.ap-southeast-1.aws.neon.tech';
    const env={NODE_ENV:'production',CAMS_HOSTING_PROFILE:'hostinger-business',CAMS_DEPLOYMENT_STAGE:'production',
      DATABASE_URL:'postgresql://cams_runtime:fixture-only@'+host+'/camsrti?sslmode=verify-full',
      CAMS_AUDIT_READER_DATABASE_URL:'postgresql://cams_audit_reader:fixture-only@'+host+'/camsrti?sslmode=verify-full'} satisfies NodeJS.ProcessEnv;
    expect(() => assertProductionDatabaseBinding(env)).not.toThrow();
    for (const patch of [
      {CAMS_AUDIT_READER_DATABASE_URL:''},
      {CAMS_AUDIT_READER_DATABASE_URL:env.DATABASE_URL},
      {CAMS_AUDIT_READER_DATABASE_URL:env.CAMS_AUDIT_READER_DATABASE_URL.replace('-pooler','')},
      {DATABASE_URL:env.DATABASE_URL.replace('cams_runtime','cams_migrator')},
      {DATABASE_URL:env.DATABASE_URL.replace('verify-full','require')},
    ]) expect(() => assertProductionDatabaseBinding({...env,...patch})).toThrow();
  });
});
