import { createHash } from 'node:crypto';
import { readFileSync,readdirSync } from 'node:fs';
import { join } from 'node:path';
const dir='drizzle';
const manifest=JSON.parse(readFileSync(join(dir,'migration-manifest.json'),'utf8'));
const actual=readdirSync(dir).filter(name=>name.endsWith('.sql')).sort();
const expected=manifest.migrations.map(row=>row.filename).sort();
if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error('Migration manifest inventory mismatch');
for(const row of manifest.migrations){const bytes=readFileSync(join(dir,row.filename));const gitBlob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');if(gitBlob!==row.gitBlob)throw new Error('Migration manifest blob mismatch: '+row.filename);}
console.log('PASS migration inventory and immutable Git blob identities ('+actual.length+' SQL files)');
