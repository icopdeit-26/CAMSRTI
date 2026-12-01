import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const policyKeys = /^(npm_config_registry|npm_config_strict_ssl|node_tls_reject_unauthorized|esbuild_binary_path)$/i;
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !policyKeys.test(key)));

describe('pre-install supply-chain environment policy', () => {
  it.each([
    ['NPM_CONFIG_REGISTRY', 'https://example.invalid', 'unapproved registry environment override'],
    ['NpM_CoNfIg_ReGiStRy', 'https://example.invalid', 'unapproved registry environment override'],
    ['NpM_CoNfIg_StRiCt_SsL', 'false', 'insecure npm TLS environment override'],
    ['Node_Tls_Reject_Unauthorized', '0', 'TLS verification required'],
    ['Esbuild_Binary_Path', '/unreviewed/binary', 'unreviewed esbuild binary override'],
  ])('rejects %s before invoking npm', (key, value, diagnostic) => {
    const result = spawnSync(process.execPath, ['scripts/verify-supply-chain.mjs'], {
      env: { ...cleanEnv, NODE_ENV: 'test', [key]: value },
      encoding: 'utf8',
      timeout: 10_000,
    });
    expect(result.error).toBeUndefined();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(diagnostic);
    expect(result.stdout).not.toContain('PASS:');
  });
});
