import type { NextConfig } from 'next';
import { execFileSync } from 'node:child_process';

function releaseSha() {
  let gitSha = '';
  try { gitSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore','pipe','ignore'] }).trim(); } catch { /* managed builder may omit .git */ }
  const declared = process.env.CAMS_RELEASE_SHA ?? '';
  if (declared && !/^[a-f0-9]{40}$/.test(declared)) throw new Error('Invalid CAMS_RELEASE_SHA');
  if (gitSha && declared && gitSha !== declared) throw new Error('Release SHA differs from checkout');
  return /^[a-f0-9]{40}$/.test(gitSha) ? gitSha : declared || 'unknown';
}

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
