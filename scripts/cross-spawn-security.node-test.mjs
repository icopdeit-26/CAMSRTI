import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));

function versionTuple(value) {
  const match = String(value).match(/^(?:\^|~|>=|=)?(\d+)\.(\d+)\.(\d+)/);
  assert.ok(match, `Expected a concrete semantic version, received: ${value}`);
  return match.slice(1).map(Number);
}

function atLeast(actual, minimum) {
  const a = versionTuple(actual);
  const b = versionTuple(minimum);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

test('cross-spawn is pinned to a patched release', () => {
  const override = packageJson.overrides?.['cross-spawn'];
  assert.ok(override, 'package.json must keep an explicit cross-spawn override');
  assert.ok(atLeast(override, '7.1.1'), `cross-spawn override ${override} is below 7.1.1`);
});

test('every locked cross-spawn installation is patched', () => {
  const entries = Object.entries(lock.packages ?? {})
    .filter(([name]) => name === 'node_modules/cross-spawn' || name.endsWith('/node_modules/cross-spawn'));

  assert.ok(entries.length > 0, 'package-lock.json must contain the resolved cross-spawn package');
  for (const [name, entry] of entries) {
    assert.ok(atLeast(entry.version, '7.1.1'), `${name} resolves to vulnerable cross-spawn ${entry.version}`);
  }
});
