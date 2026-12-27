export const HOSTINGER_DOMAIN = 'cams.rtiinstitute.id';
export const HOSTINGER_PROFILE = 'hostinger-business';
export function isHostingerBusiness(env: NodeJS.ProcessEnv = process.env) {
  return env.CAMS_HOSTING_PROFILE === HOSTINGER_PROFILE;
}
export function pgRuntimeOptions(url: string, env: NodeJS.ProcessEnv = process.env) {
  const profile = isHostingerBusiness(env);
  if (profile) {
    const parsed = new URL(url);
    const allowed = new Set(['sslmode', 'channel_binding']);
    const channelBinding = parsed.searchParams.getAll('channel_binding');
    if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0' ||
        !['postgres:', 'postgresql:'].includes(parsed.protocol) || !parsed.hostname ||
        ['localhost','127.0.0.1','::1','[::1]'].includes(parsed.hostname) ||
        parsed.hash || !parsed.username || !parsed.password || !/^\/[^/]+$/.test(parsed.pathname) ||
        (parsed.port && parsed.port !== '5432') ||
        [...parsed.searchParams.keys()].some(key => !allowed.has(key)) ||
        channelBinding.length > 1 || (channelBinding.length === 1 && !['require','prefer'].includes(channelBinding[0]!)) ||
        parsed.searchParams.getAll('sslmode').length !== 1 ||
        parsed.searchParams.get('sslmode') !== 'verify-full') {
      throw new Error('Hostinger requires external PostgreSQL with sslmode=verify-full');
    }
  }
  const raw = env.CAMS_DB_POOL_MAX ?? (profile ? '4' : '20');
  if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > (profile ? 10 : 50)) {
    throw new Error('Invalid database pool limit');
  }
  return { max: Number(raw), idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 };
}
export function assertHostingerEnvironment(env: NodeJS.ProcessEnv = process.env) {
  if (!isHostingerBusiness(env)) return;
  if (env.NODE_ENV !== 'production') throw new Error('Managed runtime requires production mode');
  const stage=env.CAMS_DEPLOYMENT_STAGE??'production';
  if(stage==='production'){
    if(env.APP_URL!=='https://'+HOSTINGER_DOMAIN||env.APP_DOMAIN!==HOSTINGER_DOMAIN) throw new Error('Hostinger production origin mismatch');
  }else if(stage==='staging'){
    const origin=new URL(env.CAMS_STAGING_ORIGIN??'');
    // The formerly named staging branch is the confirmed live database.
    for(const raw of [env.DATABASE_URL,env.CAMS_AUDIT_READER_DATABASE_URL]) {
      if(raw && /^ep-shiny-star-bi436oxo(?:-pooler)?\./i.test(new URL(raw).hostname)) throw new Error('Live production database endpoint prohibited for staging');
    }
    if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||origin.port||origin.hostname===HOSTINGER_DOMAIN||env.APP_URL!==origin.origin||env.APP_DOMAIN!==origin.hostname)throw new Error('Staging origin must be explicitly isolated');
  }else throw new Error('Invalid deployment stage');
  if (!env.DATABASE_URL || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32 ||
      /placeholder|replace-with|dev-only/i.test(env.SESSION_SECRET)) throw new Error('Production secrets unavailable');
  pgRuntimeOptions(env.DATABASE_URL, env);
}

/** Public production readiness must never silently fall back to the generic
 * runtime checks. Origin/header hints only ADD restrictions; they never
 * authorize an exemption from managed-hosting checks.
 */
export function assertProductionReadinessProfile(request?: Request, env: NodeJS.ProcessEnv = process.env) {
  const canonicalHost = (value: string) => value.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '') === HOSTINGER_DOMAIN;
  const productionUrl = (value?: string) => {
    if (!value) return false;
    try { return canonicalHost(new URL(value).hostname); } catch { return false; }
  };
  const hostHints = [request?.headers.get('host'), request?.headers.get('x-forwarded-host')];
  const production = productionUrl(request?.url) || productionUrl(env.APP_URL) ||
    hostHints.some(value => value?.split(',').some(canonicalHost)) ||
    (env.NODE_ENV === 'production' && canonicalHost(env.APP_DOMAIN ?? ''));
  if (production && (!isHostingerBusiness(env) || (env.CAMS_DEPLOYMENT_STAGE ?? 'production') !== 'production')) {
    throw new Error('Canonical production readiness requires the managed production profile');
  }
}

/** A matching schema on a rehearsal branch is not proof of production identity. */
export function assertProductionDatabaseBinding(env: NodeJS.ProcessEnv = process.env) {
  if (!isHostingerBusiness(env) || (env.CAMS_DEPLOYMENT_STAGE ?? 'production') !== 'production') return;
  const approvedHost = /^ep-shiny-star-bi436oxo(?:-pooler)?\.c-5\.ap-southeast-1\.aws\.neon\.tech$/;
  const runtime = new URL(env.DATABASE_URL ?? '');
  const reader = new URL(env.CAMS_AUDIT_READER_DATABASE_URL ?? '');
  for (const url of [runtime, reader]) {
    pgRuntimeOptions(url.toString(), env);
    if (!approvedHost.test(url.hostname) || url.pathname !== '/camsrti') throw new Error('Production database binding mismatch');
  }
  if (runtime.username !== 'cams_runtime' || reader.username !== 'cams_audit_reader' ||
      runtime.hostname !== reader.hostname || runtime.port !== reader.port) {
    throw new Error('Production database role or endpoint mismatch');
  }
}


/** The online simulation has its own approved native endpoint. A different
 * database with a matching schema is not an acceptable simulation target.
 * Legacy empty staging bootstrap remains separate and cannot authorize this release.
 */
export function assertDedicatedSimulationBinding(env: NodeJS.ProcessEnv = process.env) {
  if (!isHostingerBusiness(env) || env.CAMS_DEPLOYMENT_STAGE !== 'staging') return;
  const origin = 'https://cams-staging.rtiinstitute.id';
  if (env.CAMS_STAGING_ORIGIN !== origin || env.APP_URL !== origin ||
      env.APP_DOMAIN !== 'cams-staging.rtiinstitute.id') throw new Error('Dedicated simulation origin mismatch');
  const host = 'ep-royal-grass-bi8wn738.c-5.ap-southeast-1.aws.neon.tech';
  const runtime = new URL(env.DATABASE_URL ?? '');
  const reader = new URL(env.CAMS_AUDIT_READER_DATABASE_URL ?? '');
  for (const url of [runtime, reader]) {
    pgRuntimeOptions(url.toString(), env);
    if (url.hostname !== host || url.pathname !== '/camsrti_simulation')
      throw new Error('Dedicated simulation database mismatch');
  }
  if (runtime.username !== 'cams_runtime' || reader.username !== 'cams_audit_reader' ||
      (runtime.port || '5432') !== (reader.port || '5432'))
    throw new Error('Dedicated simulation database role mismatch');
}
