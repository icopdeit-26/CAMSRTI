import { describe, expect, it } from 'vitest';
import { canToggleFeature, externalIntegrationFlags } from '../src/lib/security/integration-gates';
describe('external integration release gates', () => {
  it.each(externalIntegrationFlags)('blocks activation of %s', flag => {
    expect(canToggleFeature(flag, true)).toBe(false);
    expect(canToggleFeature(flag.toLowerCase().replace('feature_', ''), true)).toBe(false);
    expect(canToggleFeature(flag, false)).toBe(true);
  });
  it('allows non-external configuration', () => expect(canToggleFeature('internal_dashboard', true)).toBe(true));
});
