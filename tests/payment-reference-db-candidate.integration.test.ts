import {readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {describe,it,expect} from 'vitest';

const url=process.env.CAMS_CI_POSTGRES_URL;
describe.skipIf(!url)('Payment reference uniqueness candidate on native PostgreSQL',()=>{
 it('enforces normalized tenant/channel uniqueness and rolls back all fixture and DDL changes',async()=>{
  const target=new URL(url!);
  if(!['localhost','127.0.0.1'].includes(target.hostname)||target.pathname!=='/cams_ci_test'||target.username!=='cams_ci')throw new Error('Only isolated CI is accepted');
  const pool=new Pool({connectionString:url});
  const client=await pool.connect();
  const index='cams_payments_tenant_channel_reference_uq';
  try{
   await client.query('BEGIN');
   await client.query("SET LOCAL lock_timeout='5s'");
   await client.query("SELECT set_config('cams.payment_reference_rehearsal','isolated-ci',true)");
   const {rows:[invoice]}=await client.query("SELECT id,tenant_id FROM public.invoices WHERE invoice_number='INV-2026-0001'");
   expect(invoice).toBeDefined();
   await client.query(await readFile('ops/payment-reference-unique-candidate.sql','utf8'));
   const key=crypto.randomUUID();
   const insert=(suffix:string,channel:string,reference:string|null)=>client.query('INSERT INTO public.payments (tenant_id,invoice_id,payment_number,idempotency_key,amount,payment_channel,external_reference) VALUES ($1,$2,$3,$4,1,$5,$6) RETURNING id',[invoice.tenant_id,invoice.id,'P-'+key+'-'+suffix,key+'-'+suffix,channel,reference]);
   const receipt='R-'+key;
   await insert('a','bank_transfer',receipt);
   await client.query('SAVEPOINT duplicate_insert');
   await expect(insert('b','bank_transfer',' '+receipt+' ')).rejects.toMatchObject({code:'23505',constraint:index});
   await client.query('ROLLBACK TO SAVEPOINT duplicate_insert');
   await insert('c','virtual_account',receipt);
   await insert('d','bank_transfer',null);
   await insert('e','bank_transfer',null);
   await insert('f','bank_transfer','   ');
   const changed=await insert('g','bank_transfer','different-'+key);
   await client.query('SAVEPOINT duplicate_update');
   await expect(client.query('UPDATE public.payments SET external_reference=$1 WHERE id=$2',[receipt,changed.rows[0].id])).rejects.toMatchObject({code:'23505',constraint:index});
   await client.query('ROLLBACK TO SAVEPOINT duplicate_update');
   const {rows:[counts]}=await client.query('SELECT count(*)::int AS n FROM public.payments WHERE idempotency_key LIKE $1',[key+'-%']);
   expect(counts.n).toBe(6);
   await client.query('ROLLBACK');
   const {rows:[state]}=await client.query('SELECT to_regclass($1) IS NULL AS absent',['public.'+index]);
   expect(state.absent).toBe(true);
   const {rows:[after]}=await client.query('SELECT count(*)::int AS n FROM public.payments WHERE idempotency_key LIKE $1',[key+'-%']);
   expect(after.n).toBe(0);
  }finally{await client.query('ROLLBACK').catch(()=>undefined);client.release();await pool.end();}
 },60000);
});

describe.skipIf(!url)('Accounting period uniqueness migration on native PostgreSQL',()=>{
 it('rejects legacy duplicates during migration and enforces the permanent unique index',async()=>{
  const target=new URL(url!);
  if(!['localhost','127.0.0.1'].includes(target.hostname)||target.pathname!=='/cams_ci_test'||target.username!=='cams_ci')throw new Error('Only isolated CI is accepted');
  const pool=new Pool({connectionString:url});
  const client=await pool.connect();
  const index='cams_accounting_period_tenant_code_uq';
  try{
   await client.query('BEGIN');
   await client.query("SET LOCAL lock_timeout='5s'");
   const {rows:[identity]}=await client.query("SELECT current_database() AS db,current_user AS role");
   expect(identity).toEqual({db:'cams_ci_test',role:'cams_ci'});
   const {rows:[catalog]}=await client.query("SELECT indisunique AS unique_index,indisvalid AS valid,indisready AS ready FROM pg_index WHERE indexrelid=to_regclass($1)",['public.'+index]);
   expect(catalog).toEqual({unique_index:true,valid:true,ready:true});
   const {rows:tenants}=await client.query('SELECT id FROM public.tenants ORDER BY id LIMIT 2');
   expect(tenants).toHaveLength(2);
   const a=tenants[0].id,b=tenants[1].id;
   const insert=(tenant:string,period:string)=>{
    const start=new Date(period+'-01T00:00:00.000Z');
    const end=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,1)-1);
    return client.query('INSERT INTO public.accounting_periods (tenant_id,period_code,start_date,end_date) VALUES ($1,$2,$3,$4) RETURNING id',[tenant,period,start,end]);
   };
   const {rows:[before]}=await client.query("SELECT count(*)::int AS n FROM public.accounting_periods WHERE period_code IN ('2099-11','2099-12')");
   expect(before.n).toBe(0);
   await client.query('SAVEPOINT baseline');
   // Only the disposable CI database: reconstruct the pre-0015 state inside a savepoint.
   await client.query('DROP INDEX public.cams_accounting_period_tenant_code_uq');
   await insert(a,'2099-11');
   await insert(a,'2099-11');
   await expect(client.query(await readFile('drizzle/0015_accounting_period_uniqueness.sql','utf8'))).rejects.toMatchObject({code:'23505'});
   await client.query('ROLLBACK TO SAVEPOINT baseline');
   // Rollback restored the migrated index; verify constraints on the normal schema.
   await insert(a,'2099-11');
   await client.query('SAVEPOINT duplicate_insert');
   await expect(insert(a,'2099-11')).rejects.toMatchObject({code:'23505',constraint:index});
   await client.query('ROLLBACK TO SAVEPOINT duplicate_insert');
   await insert(b,'2099-11');
   const changed=await insert(a,'2099-12');
   await client.query('SAVEPOINT duplicate_update');
   await expect(client.query("UPDATE public.accounting_periods SET period_code='2099-11' WHERE id=$1",[changed.rows[0].id])).rejects.toMatchObject({code:'23505',constraint:index});
   await client.query('ROLLBACK TO SAVEPOINT duplicate_update');
   const {rows:[during]}=await client.query("SELECT count(*)::int AS n FROM public.accounting_periods WHERE period_code='2099-11'");
   expect(during.n).toBe(2);
   await client.query('ROLLBACK');
   const {rows:[after]}=await client.query("SELECT to_regclass($1) IS NOT NULL AS present,(SELECT count(*)::int FROM public.accounting_periods WHERE period_code IN ('2099-11','2099-12')) AS n",['public.'+index]);
   expect(after.present).toBe(true);
   expect(after.n).toBe(0);
  }finally{await client.query('ROLLBACK').catch(()=>undefined);client.release();await pool.end();}
 },60000);
});

describe.skipIf(!url)('COA least privilege candidate on isolated PostgreSQL',()=>{
 it('preserves owner provisioning while a dedicated runtime fixture can only read COA',async()=>{
  const target=new URL(url!);
  if(!['localhost','127.0.0.1'].includes(target.hostname)||target.pathname!=='/cams_ci_test'||target.username!=='cams_ci')throw new Error('Only isolated CI is accepted');
  const pool=new Pool({connectionString:url});
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   await client.query("SET LOCAL lock_timeout='5s'");
   const {rows:[identity]}=await client.query("SELECT current_database() AS db,current_user AS role");
   expect(identity).toEqual({db:'cams_ci_test',role:'cams_ci'});
   // Synthetic NOLOGIN role only; production runtime privileges are not changed.
   await client.query('CREATE ROLE cams_coa_readonly_ci NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB');
   await client.query('GRANT USAGE ON SCHEMA public TO cams_coa_readonly_ci');
   await client.query('GRANT SELECT ON public.chart_of_accounts TO cams_coa_readonly_ci');
   const key='CI-COA-'+crypto.randomUUID().slice(0,8);
   const {rows:[account]}=await client.query("INSERT INTO public.chart_of_accounts(account_code,account_name,account_type,normal_balance) VALUES ($1,'Synthetic COA','asset','debit') RETURNING id",[key]);
   await client.query('SET LOCAL ROLE cams_coa_readonly_ci');
   const {rows:[priv]}=await client.query("SELECT has_table_privilege(current_user,'public.chart_of_accounts','SELECT') AS readable,has_table_privilege(current_user,'public.chart_of_accounts','INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER') AS writable");
   expect(priv).toEqual({readable:true,writable:false});
   expect((await client.query('SELECT id FROM public.chart_of_accounts WHERE account_code=$1',[key])).rows).toEqual([{id:account.id}]);
   const denied=[
    ['INSERT INTO public.chart_of_accounts(account_code,account_name,account_type,normal_balance) VALUES ($1,\'Denied\',\'asset\',\'debit\')',[key+'-D']],
    ['UPDATE public.chart_of_accounts SET account_name=\'Denied\' WHERE id=$1',[account.id]],
    ['DELETE FROM public.chart_of_accounts WHERE id=$1',[account.id]]
   ] as const;
   for(const [statement,params] of denied){
    await client.query('SAVEPOINT denied_coa');
    await expect(client.query(statement,[...params])).rejects.toMatchObject({code:'42501'});
    await client.query('ROLLBACK TO SAVEPOINT denied_coa');
    await client.query('RELEASE SAVEPOINT denied_coa');
   }
   await client.query('RESET ROLE');
   expect((await client.query('SELECT account_name FROM public.chart_of_accounts WHERE id=$1',[account.id])).rows).toEqual([{account_name:'Synthetic COA'}]);
   await client.query('ROLLBACK');
   const {rows:[after]}=await client.query("SELECT NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='cams_coa_readonly_ci') AS role_absent,NOT EXISTS(SELECT 1 FROM public.chart_of_accounts WHERE account_code=$1) AS fixture_absent",[key]);
   expect(after).toEqual({role_absent:true,fixture_absent:true});
  }finally{await client.query('ROLLBACK').catch(()=>undefined);client.release();await pool.end();}
 },60000);
});
