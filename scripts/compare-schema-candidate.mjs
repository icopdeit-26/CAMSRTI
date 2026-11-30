import {declaredFkSignature,physicalFkSignature} from './schema-foreign-key.mjs';
import {normalizePgType} from './schema-type-normalization.mjs';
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
 const catalog=await pool.query("SELECT c.relname AS table_name,a.attname AS column_name,pg_catalog.format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull AS not_null,pg_get_expr(d.adbin,d.adrelid) AS default_expression FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum");
 const constraints=await pool.query("SELECT c.relname AS table_name,k.conname AS name,k.contype AS type,pg_get_constraintdef(k.oid) AS definition FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' ORDER BY c.relname,k.conname");
 const foreignKeys=await pool.query("SELECT c.relname AS table_name,k.conname AS name,f.relname AS table_to,ARRAY(SELECT a.attname::text FROM unnest(k.conkey) WITH ORDINALITY u(num,ord) JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=u.num ORDER BY u.ord) AS columns_from,ARRAY(SELECT a.attname::text FROM unnest(k.confkey) WITH ORDINALITY u(num,ord) JOIN pg_attribute a ON a.attrelid=k.confrelid AND a.attnum=u.num ORDER BY u.ord) AS columns_to,k.confupdtype AS update_action,k.confdeltype AS delete_action,k.convalidated AS validated FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_class f ON f.oid=k.confrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_namespace nf ON nf.oid=f.relnamespace WHERE k.contype='f' AND n.nspname='public' AND nf.nspname='public'");
 const semanticFks=new Map(foreignKeys.rows.filter(f=>f.validated).map(f=>[physicalFkSignature(f),f.name]));
 const semanticForeignKeyMissing=[],foreignKeyNameAliases=[];
 const indexes=await pool.query("SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname");
 const indexCatalog=await pool.query("SELECT t.relname AS tablename,i.relname AS indexname,x.indisvalid AS valid,x.indisready AS ready,x.indisunique AS unique_index,am.amname AS method FROM pg_index x JOIN pg_class t ON t.oid=x.indrelid JOIN pg_class i ON i.oid=x.indexrelid JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_am am ON am.oid=i.relam WHERE n.nspname='public' ORDER BY t.relname,i.relname");
 const indexByKey=new Map(indexCatalog.rows.map(x=>[x.tablename+'.'+x.indexname,x]));
 const normalize=normalizePgType;
 const actualByKey=new Map(catalog.rows.map(x=>[x.table_name+'.'+x.column_name,x]));
 const typeDifferences=[],nullabilityDifferences=[],declaredIndexMissing=[],declaredIndexDifferences=[],declaredConstraintMissing=[];
 const indexNames=new Set(indexes.rows.map(x=>x.tablename+'.'+x.indexname));
 const constraintNames=new Set(constraints.rows.map(x=>x.table_name+'.'+x.name));
 for(const t of Object.values(snapshot.tables)){if(t.schema&&t.schema!=='public')continue;for(const col of Object.values(t.columns)){const key=t.name+'.'+col.name;const actual=actualByKey.get(key);if(!actual)continue;if(normalize(col.type)!==normalize(actual.type))typeDifferences.push({key,declared:col.type,physical:actual.type});if(Boolean(col.notNull||col.primaryKey)!==actual.not_null)nullabilityDifferences.push({key,declared:col.notNull,physical:actual.not_null});}for(const x of Object.values(t.indexes??{})){const key=t.name+'.'+x.name;const actual=indexByKey.get(key);if(!indexNames.has(key)||!actual){declaredIndexMissing.push(key);continue;}if(!actual.valid||!actual.ready)declaredIndexDifferences.push({key,attribute:'valid/ready',declared:true,physical:{valid:actual.valid,ready:actual.ready}});if(typeof x.isUnique==='boolean'&&x.isUnique!==actual.unique_index)declaredIndexDifferences.push({key,attribute:'unique',declared:x.isUnique,physical:actual.unique_index});if(typeof x.method==='string'&&x.method!==actual.method)declaredIndexDifferences.push({key,attribute:'method',declared:x.method,physical:actual.method});}for(const x of Object.values(t.foreignKeys??{})){if(!constraintNames.has(t.name+'.'+x.name))declaredConstraintMissing.push(t.name+'.'+x.name);const found=semanticFks.get(declaredFkSignature(t.name,x));if(!found)semanticForeignKeyMissing.push({table:t.name,declared:x});else if(found!==x.name)foreignKeyNameAliases.push({table:t.name,declared:x.name,physical:found});}}
 writeFileSync('ci-evidence/schema-physical-catalog.json',JSON.stringify({columns:catalog.rows,constraints:constraints.rows,foreignKeys:foreignKeys.rows,indexes:indexes.rows,indexCatalog:indexCatalog.rows},null,2)+'\n');
 const report={typeDifferences,nullabilityDifferences,declaredIndexMissing,declaredIndexDifferences,declaredConstraintMissing,semanticForeignKeyMissing,foreignKeyNameAliases,mode:'candidate-only; not applied; no historical snapshot replacement',declaredTables:declared.size,physicalTables:physical.size,missingDeclaredColumns:missing,extraPhysicalColumns:extra,limitations:'FK names are diagnostic; semantic FK columns and actions compared independently. Index readiness, validity, declared uniqueness and access method are checked; column/expression order, predicates, defaults, SQL-only tables and historical ledger require independent review.'};
 writeFileSync('ci-evidence/schema-reconciliation.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
 if(missing.length||typeDifferences.length||nullabilityDifferences.length||semanticForeignKeyMissing.length||declaredIndexMissing.length||declaredIndexDifferences.length)throw new Error('Declared schema structural mismatch; inspect reconciliation evidence');
}finally{await pool.end();}
