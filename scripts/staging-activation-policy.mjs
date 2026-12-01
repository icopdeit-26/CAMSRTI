import assert from 'node:assert/strict';
import {isIP} from 'node:net';

export function activationTargets(env){
 assert.equal(env.NODE_ENV,'production');
 assert.equal(env.CAMS_HOSTING_PROFILE,'hostinger-business');
 assert.equal(env.CAMS_DEPLOYMENT_STAGE,'staging');
 assert.equal(env.CAMS_STAGING_ACTIVATION_CONFIRM,'HUMAN_BOOTSTRAP_STAGING_V1');
 assert.ok(!env.CI,'interactive protected operator required');
 assert.ok(env.NODE_TLS_REJECT_UNAUTHORIZED!=='0','TLS verification must remain enabled');
 const origin=new URL(env.CAMS_STAGING_ORIGIN??'');
 assert.ok(origin.protocol==='https:'&&!origin.username&&!origin.password&&!origin.port&&origin.pathname==='/'&&!origin.search&&!origin.hash&&origin.hostname!=='cams.rtiinstitute.id'&&origin.hostname!=='localhost'&&!isIP(origin.hostname),'separate HTTPS staging origin required');
 assert.equal(env.APP_URL,origin.origin);assert.equal(env.APP_DOMAIN,origin.hostname);
 assert.equal(env.CAMS_BOOTSTRAP_EXPECTED_DATABASE,'camsrti');
 assert.ok(typeof env.SESSION_SECRET==='string'&&env.SESSION_SECRET.length>=32&&!/placeholder|replace-with|dev-only/i.test(env.SESSION_SECRET),'protected staging session secret required before bootstrap');
 const host=env.CAMS_BOOTSTRAP_EXPECTED_HOST??'';
 assert.ok(host&&host===host.toLowerCase()&&!host.includes('-pooler')&&!isIP(host)&&host!=='localhost','explicit direct staging DB host required');
 assert.ok(!/^ep-shiny-star-bi436oxo(?:-pooler)?\./i.test(host),'Confirmed live production endpoint is prohibited for staging activation');
 const allowed=new Set(['sslmode','channel_binding']);
 const targets=[
  ['operator','cams_migrator',env.CAMS_MIGRATION_DATABASE_URL],
  ['runtime','cams_staging_app',env.DATABASE_URL],
  ['reader','cams_audit_reader',env.CAMS_AUDIT_READER_DATABASE_URL],
 ].map(([purpose,role,raw])=>{
   const url=new URL(raw??'');
   assert.ok(['postgres:','postgresql:'].includes(url.protocol)&&url.username===role&&url.password&&url.pathname==='/camsrti'&&!url.hash,'invalid database target');
   assert.ok(url.hostname===host,'use the independently verified direct staging endpoint for activation');
   assert.ok(!url.port||url.port==='5432','unexpected PostgreSQL port');
   assert.ok(url.searchParams.getAll('sslmode').length===1&&url.searchParams.get('sslmode')==='verify-full'&&[...url.searchParams.keys()].every(k=>allowed.has(k)),'TLS verify-full and approved query parameters required');
   return {purpose,role,url};
 });
 return {origin:origin.origin,targets};
}
