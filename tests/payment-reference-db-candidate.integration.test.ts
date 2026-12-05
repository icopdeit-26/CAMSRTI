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
