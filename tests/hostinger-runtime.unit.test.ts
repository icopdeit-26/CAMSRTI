import {describe,it,expect} from 'vitest';
import {assertHostingerEnvironment,pgRuntimeOptions} from '../src/config/hosting';
const base = {NODE_ENV:'production' as const,CAMS_HOSTING_PROFILE:'hostinger-business',APP_URL:'https://cams.rtiinstitute.id',APP_DOMAIN:'cams.rtiinstitute.id',DATABASE_URL:'postgresql://runtime:example@db.example.invalid/cams?sslmode=verify-full',SESSION_SECRET:'1234567890'.repeat(4)};
describe('Hostinger managed hosting contract',()=>{
 it('uses bounded external PostgreSQL connections',()=>{expect(pgRuntimeOptions(base.DATABASE_URL,base).max).toBe(4);expect(()=>assertHostingerEnvironment(base)).not.toThrow();});
 it('rejects weak TLS, local and embedded databases',()=>{for(const DATABASE_URL of ['postgres://a:b@localhost/cams?sslmode=verify-full','postgres://a:b@db.example.invalid/cams?sslmode=require','pglite://memory','postgres://a:b@db.example.invalid/cams?sslmode=verify-full&sslmode=disable'])expect(()=>assertHostingerEnvironment({...base,DATABASE_URL})).toThrow();});
 it('rejects managed connection overrides and disabled certificate verification',()=>{
  expect(()=>pgRuntimeOptions(base.DATABASE_URL+'&channel_binding=require',base)).not.toThrow();
  for(const extra of ['&host=other.example.invalid','&ssl=false','&sslrootcert=/tmp/untrusted','&options=-csearch_path%3Dpublic','&user=other','&channel_binding=disable','&channel_binding=require&channel_binding=prefer'])expect(()=>pgRuntimeOptions(base.DATABASE_URL+extra,base)).toThrow();
  for(const url of ['postgresql://runtime@db.example.invalid/cams?sslmode=verify-full','postgresql://runtime:example@db.example.invalid:6432/cams?sslmode=verify-full',base.DATABASE_URL+'#fragment'])expect(()=>pgRuntimeOptions(url,base)).toThrow();
  expect(()=>pgRuntimeOptions(base.DATABASE_URL,{...base,NODE_TLS_REJECT_UNAUTHORIZED:'0'})).toThrow();
 });
 it('rejects incorrect origin, insecure secret and excessive pools',()=>{expect(()=>assertHostingerEnvironment({...base,APP_DOMAIN:'academy.rtiinstitute.id'})).toThrow();expect(()=>assertHostingerEnvironment({...base,SESSION_SECRET:'placeholder'.repeat(4)})).toThrow();expect(()=>pgRuntimeOptions(base.DATABASE_URL,{...base,CAMS_DB_POOL_MAX:'20'})).toThrow();});
});
