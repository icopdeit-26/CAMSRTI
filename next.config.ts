import type { NextConfig } from 'next';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

function assertSafeDistDir(distDir: string) {
  const buildRoot = path.resolve(process.cwd(), distDir);
  const publicRoot = path.resolve(process.cwd(), 'public');
  const overlaps = (a: string, b: string) => {
    const relative = path.relative(a, b);
    return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
  };

  // A build output directory must never overlap the statically served public root.
  if (overlaps(buildRoot, publicRoot) || overlaps(publicRoot, buildRoot)) {
    throw new Error('Unsafe Next.js distDir: build output must not overlap the public directory.');
  }
}

function releaseSha() {
  let gitSha = '';
  try { gitSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore','pipe','ignore'] }).trim(); } catch { /* managed builder may omit .git */ }
  const declared = process.env.CAMS_RELEASE_SHA?.trim() ?? '';
  const validSha = /^[a-f0-9]{40}$/;
  const strict = process.env.CAMS_RELEASE_SHA_STRICT === 'true';
  const expected = process.env.CAMS_EXPECTED_RELEASE_SHA?.trim() ?? '';
  if (expected && !validSha.test(expected)) throw new Error('Invalid CAMS_EXPECTED_RELEASE_SHA');
  // Managed hosting can retain environment variables across deployments.
  // The actual checkout is authoritative whenever Git metadata is available.
  if (validSha.test(gitSha)) {
    if (expected && expected !== gitSha) {
      if (strict) throw new Error('Expected release SHA differs from checkout');
      console.warn('[CAMSRTI] Ignoring stale CAMS_EXPECTED_RELEASE_SHA; using Git checkout SHA.');
    }
    if (declared && declared !== gitSha) {
      if (strict) throw new Error('Release SHA differs from checkout');
      console.warn('[CAMSRTI] Ignoring stale or invalid CAMS_RELEASE_SHA; using Git checkout SHA.');
    }
    return gitSha;
  }
  // Builders without Git metadata must supply a current full SHA for readiness.
  if (declared && !validSha.test(declared)) throw new Error('Invalid CAMS_RELEASE_SHA');
  if (expected && expected !== declared) throw new Error('Expected release SHA differs from declared SHA');
  if (strict && !declared) throw new Error('Release SHA unavailable');
  return declared || 'unknown';
}

const distDir = '.next';
assertSafeDistDir(distDir);

const securityHeaders = [
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  distDir,
  experimental: { cpus: 2, workerThreads: false },
  env: { NEXT_PUBLIC_CAMS_BUILD_SHA: releaseSha() },
  outputFileTracingIncludes: { '/api/ready': ['./drizzle/*.sql'] },
  typescript: { tsconfigPath: 'tsconfig.build.json' },
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
