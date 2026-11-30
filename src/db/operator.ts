import {createDatabase} from './client';
import {isHostingerBusiness,pgRuntimeOptions} from '../config/hosting';

export function operatorDatabaseUrl(env:NodeJS.ProcessEnv=process.env) {
  const url=env.CAMS_MIGRATION_DATABASE_URL;
  if(!isHostingerBusiness(env)) return url??env.DATABASE_URL;
  if(!url) throw new Error('Separate operator migration connection required');
  pgRuntimeOptions(url,env);
  const runtime=env.DATABASE_URL;
  if(runtime && new URL(runtime).username===new URL(url).username) throw new Error('Migrator must not use runtime identity');
  return url;
}
export function createOperatorDatabase(){return createDatabase(operatorDatabaseUrl());}
