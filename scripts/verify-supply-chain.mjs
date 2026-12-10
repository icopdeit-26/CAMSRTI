// Pre-install dependency policy: never execute dependency lifecycle scripts before this check.
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';
const lock = JSON.parse(readFileSync('package-lock.json','utf8'));
assert.equal(lock.lockfileVersion,3,'review unexpected lockfile format');
const packages = lock.packages;
const registry = 'https://registry.npmjs.org';
// Check every case variant before invoking npm. Conflicting aliases can be
// interpreted differently by npm and child processes on different platforms.
for (const [key, value] of Object.entries(process.env)) {
  if (/^npm_config_registry$/i.test(key)) {
    assert.ok(value.replace(/\/$/, '') === registry, 'unapproved registry environment override');
  }
  if (/^npm_config_strict_ssl$/i.test(key)) {
    assert.ok(value === 'true', 'insecure npm TLS environment override');
  }
  if (/^node_tls_reject_unauthorized$/i.test(key)) {
    assert.ok(value !== '0', 'TLS verification required');
  }
  if (/^esbuild_binary_path$/i.test(key)) {
    assert.ok(!value, 'unreviewed esbuild binary override');
  }
}
function npmConfig(key) {
  if (process.platform === 'win32') {
    const bundledNpmCli = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
    if (existsSync(bundledNpmCli)) {
      return execFileSync(process.execPath, [bundledNpmCli, 'config', 'get', key], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    }
    return execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm.cmd', 'config', 'get', key], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  }
  return execFileSync('npm',['config','get',key],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
}
assert.equal(npmConfig('registry').replace(/\/$/,''),registry,'unapproved npm registry');
assert.equal(npmConfig('strict-ssl'),'true','npm TLS verification required');
assert.ok(!process.env.ESBUILD_BINARY_PATH,'unreviewed esbuild binary override');
assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED,'0','TLS verification required');
let bundled=0, external=0;
function verified(p) {
  return typeof p?.resolved==='string' && p.resolved.startsWith(registry+'/') &&
    /^sha512-[A-Za-z0-9+/]+={0,2}$/.test(p.integrity??'');
}
for(const [name,p] of Object.entries(packages)){
  if(!name) continue;
  if(p.inBundle){
    // Bundled dependencies inherit the integrity of the enclosing registry tarball.
    const marker=name.lastIndexOf('/node_modules/');
    const parent=marker<0?'':name.slice(0,marker);
    assert.ok(parent && verified(packages[parent]),'unverified bundled parent: '+name);
    bundled++; continue;
  }
  assert.ok(verified(p),'missing registry SHA-512 metadata: '+name);
  external++;
}
const esbuild = Object.entries(packages).filter(([name])=>/(^|\/)node_modules\/esbuild$/.test(name));
assert.ok(esbuild.length,'esbuild inventory unexpectedly empty');
for(const [name,p] of esbuild){
  assert.equal(p.dev,true,'review production esbuild applicability: '+name);
  assert.ok(verified(p),'esbuild integrity missing: '+name);
  console.log('esbuild npm package:',name,p.version,'development-only');
}
// Detect newly introduced Deno tooling/imports in tracked executable/config files.
const scan=spawnSync('git',['grep','-nI','-E','deno\\.land|jsr:|setup-deno|(^|[[:space:]])deno[[:space:]]+(run|task|test|install|eval|compile)|Deno\\.(env|Command|readFile|writeFile)|deno-esbuild','--','src','ops','scripts','.github','package.json','Dockerfile','next.config.ts',':!scripts/verify-supply-chain.mjs'],{encoding:'utf8'});
assert.ok(scan.status===1,'Deno usage or incomplete source scan requires manual security review');
console.log('PASS: registry/TLS policy, '+external+' external lock entries, '+bundled+' bundled entries; tracked Deno usage scan clear.');
