import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

const checkout = 'a'.repeat(40);
const stale = 'b'.repeat(40);

describe('Next.js release SHA managed hosting policy', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('CAMS_RELEASE_SHA', '');
    vi.stubEnv('CAMS_EXPECTED_RELEASE_SHA', '');
    vi.stubEnv('CAMS_RELEASE_SHA_STRICT', 'false');
    vi.mocked(execFileSync).mockReset();
    vi.mocked(execFileSync).mockReturnValue(checkout + '\n');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('uses actual Git SHA when both managed host variables are stale', async () => {
    vi.stubEnv('CAMS_RELEASE_SHA', stale);
    vi.stubEnv('CAMS_EXPECTED_RELEASE_SHA', stale);
    const config = (await import('../next.config')).default;
    expect(config.env?.NEXT_PUBLIC_CAMS_BUILD_SHA).toBe(checkout);
    expect(console.warn).toHaveBeenCalledTimes(2);
  });

  it('rejects mismatched expected SHA in strict mode', async () => {
    vi.stubEnv('CAMS_RELEASE_SHA_STRICT', 'true');
    vi.stubEnv('CAMS_EXPECTED_RELEASE_SHA', stale);
    await expect(import('../next.config')).rejects.toThrow('Expected release SHA differs from checkout');
  });

  it('rejects mismatched declared SHA in strict mode', async () => {
    vi.stubEnv('CAMS_RELEASE_SHA_STRICT', 'true');
    vi.stubEnv('CAMS_RELEASE_SHA', stale);
    await expect(import('../next.config')).rejects.toThrow('Release SHA differs from checkout');
  });

  it('accepts exact checkout in strict mode', async () => {
    vi.stubEnv('CAMS_RELEASE_SHA_STRICT', 'true');
    vi.stubEnv('CAMS_RELEASE_SHA', checkout);
    vi.stubEnv('CAMS_EXPECTED_RELEASE_SHA', checkout);
    expect((await import('../next.config')).default.env?.NEXT_PUBLIC_CAMS_BUILD_SHA).toBe(checkout);
  });

  it('rejects conflicting pins when Git metadata is unavailable', async () => {
    vi.mocked(execFileSync).mockImplementation(() => { throw new Error('no Git'); });
    vi.stubEnv('CAMS_RELEASE_SHA', checkout);
    vi.stubEnv('CAMS_EXPECTED_RELEASE_SHA', stale);
    await expect(import('../next.config')).rejects.toThrow('Expected release SHA differs from declared SHA');
  });

  it('accepts exact declared and expected pins when Git metadata is unavailable', async () => {
    vi.mocked(execFileSync).mockImplementation(() => { throw new Error('no Git'); });
    vi.stubEnv('CAMS_RELEASE_SHA_STRICT', 'true');
    vi.stubEnv('CAMS_RELEASE_SHA', checkout);
    vi.stubEnv('CAMS_EXPECTED_RELEASE_SHA', checkout);
    expect((await import('../next.config')).default.env?.NEXT_PUBLIC_CAMS_BUILD_SHA).toBe(checkout);
  });

  it('rejects missing release identity without Git in strict mode', async () => {
    vi.mocked(execFileSync).mockImplementation(() => { throw new Error('no Git'); });
    vi.stubEnv('CAMS_RELEASE_SHA_STRICT', 'true');
    await expect(import('../next.config')).rejects.toThrow('Release SHA unavailable');
  });

  it('does not fabricate a release identity without Git or a declared pin', async () => {
    vi.mocked(execFileSync).mockImplementation(() => { throw new Error('no Git'); });
    expect((await import('../next.config')).default.env?.NEXT_PUBLIC_CAMS_BUILD_SHA).toBe('unknown');
  });

  it('rejects malformed declared SHA without Git metadata', async () => {
    vi.mocked(execFileSync).mockImplementation(() => { throw new Error('no Git'); });
    vi.stubEnv('CAMS_RELEASE_SHA', 'invalid');
    await expect(import('../next.config')).rejects.toThrow('Invalid CAMS_RELEASE_SHA');
  });

  it('rejects malformed expected SHA', async () => {
    vi.stubEnv('CAMS_EXPECTED_RELEASE_SHA', 'invalid');
    await expect(import('../next.config')).rejects.toThrow('Invalid CAMS_EXPECTED_RELEASE_SHA');
  });
});
