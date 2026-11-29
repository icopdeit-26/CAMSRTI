import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {Pool} from 'pg';
const url=process.env.DATABASE_URL;
if(process.env.CI!=='true'||!url||new URL(url).pathname!=='/ci_build'||!['127.0.0.1','localhost'].includes(new URL(url).hostname))throw new Error('Disposable CI database required');
const dir='ci-evidence/schema-candidate/meta';
const files=readdirSync(dir).filter(n=>n.endsWith('_snapshot.json'));
if(files.length!==1)throw new Error('Expected one generated candidate snapshot');
const snapshot=JSON.parse(readFileSync(dir+'/'+files[0],'utf8'));
const pool=new Pool({connectionString:url});
try{
 const {rows}=await pool.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,column_name");
 const physical=new Map();for(const r of rows){if(!physical.has(r.table_name))physical.set(r.table_name,new Set());physical.get(r.table_name).add(r.column_name);}
 const missing=[],extra=[],declared=new Map();
 for(const t of Object.values(snapshot.tables)){if(t.schema&&t.schema!=='public')continue;const cols=new Set(Object.values(t.columns).map(c=>c.name));declared.set(t.name,cols);for(const name of cols)if(!physical.get(t.name)?.has(name))missing.push(t.name+'.'+name);}
 for(const [table,cols] of physical)for(const name of cols)if(!declared.get(table)?.has(name))extra.push(table+'.'+name);
 const report={mode:'candidate-only; not applied; no historical snapshot replacement',declaredTables:declared.size,physicalTables:physical.size,missingDeclaredColumns:missing,extraPhysicalColumns:extra,limitations:'Types, defaults, constraints, indexes, SQL-only tables and historical ledger require separate review.'};
 writeFileSync('ci-evidence/schema-reconciliation.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
 if(missing.length)throw new Error('ORM declared columns missing in migrated database');
}finally{await pool.end();}
