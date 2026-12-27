import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import type {Pool} from 'pg';
export async function certifyPublicTranscriptProof(pool:Pool){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  assert.equal(process.env.CI,'true');assert.equal((await c.query('SELECT current_database() AS db')).rows[0].db,'cams_ci');
  const {rows:[e]}=await c.query('SELECT id,tenant_id,student_id,cohort_id FROM enrollments LIMIT 1');assert.ok(e);
  const {rows:actors}=await c.query('SELECT id FROM users ORDER BY id LIMIT 2');assert.equal(actors.length,2);
  const code=randomBytes(32).toString('hex'),hash=createHash('sha256').update(code).digest('hex'),digest=createHash('sha256').update('{}').digest('hex');
  const {rows:[draft]}=await c.query('INSERT INTO lms_transcripts(tenant_id,enrollment_id,student_id,cohort_id,snapshot,digest,verification_code,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',[e.tenant_id,e.id,e.student_id,e.cohort_id,'{}',digest,code,actors[0].id]);
  await c.query('ALTER TABLE lms_transcripts ENABLE ROW LEVEL SECURITY');await c.query('ALTER TABLE lms_transcripts FORCE ROW LEVEL SECURITY');
  await c.query("CREATE POLICY cams_ci_transcript_proof_private ON lms_transcripts FOR ALL USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)");
  await c.query('SET LOCAL ROLE cams_hostinger_ci');
  await c.query("SELECT set_config('app.tenant_id',$1,true)",[e.tenant_id]);
  assert.equal((await c.query('SELECT valid FROM lms_transcript_public_proofs WHERE code_hash=$1',[hash])).rowCount,0);
  await c.query('UPDATE lms_transcripts SET approved_by=$2,issued_at=now() WHERE id=$1',[draft.id,actors[1].id]);
  await c.query("SELECT set_config('app.tenant_id','',true),set_config('app.transcript_proof_hash','',true)");
  assert.equal((await c.query('SELECT id FROM lms_transcripts')).rowCount,0);
  assert.equal((await c.query('SELECT valid FROM lms_transcript_public_proofs')).rowCount,0);
  await c.query("SELECT set_config('app.transcript_proof_hash',$1,true)",[hash]);
  assert.deepEqual((await c.query('SELECT valid FROM lms_transcript_public_proofs WHERE code_hash=$1',[hash])).rows,[{valid:true}]);
  assert.equal((await c.query('SELECT id FROM lms_transcripts')).rowCount,0);
  await c.query('SAVEPOINT denied_public_write');
  assert.equal((await c.query('UPDATE lms_transcript_public_proofs SET valid=false WHERE code_hash=$1',[hash])).rowCount,0);
  await c.query('ROLLBACK TO SAVEPOINT denied_public_write');
  await c.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.transcript_proof_hash','',true)",[e.tenant_id]);
  await c.query('SAVEPOINT immutable_evidence');
  await assert.rejects(c.query("UPDATE lms_transcripts SET snapshot='{\"changed\":true}' WHERE id=$1",[draft.id]),/immutable/);
  await c.query('ROLLBACK TO SAVEPOINT immutable_evidence');
  await c.query('UPDATE lms_transcripts SET revoked_at=now(),revoked_by=$2 WHERE id=$1',[draft.id,actors[1].id]);
  await c.query("SELECT set_config('app.tenant_id','',true),set_config('app.transcript_proof_hash',$1,true)",[hash]);
  assert.deepEqual((await c.query('SELECT valid FROM lms_transcript_public_proofs WHERE code_hash=$1',[hash])).rows,[{valid:false}]);
  await c.query("SELECT set_config('app.transcript_proof_hash',$1,true)",['f'.repeat(64)]);
  assert.equal((await c.query('SELECT valid FROM lms_transcript_public_proofs')).rowCount,0);
  await c.query('ROLLBACK');
  console.log('PASS public transcript proof lifecycle and restricted runtime role exact lookup, private transcript denial, tamper rejection and revocation; fixtures rolled back');
 }finally{await c.query('ROLLBACK').catch(()=>undefined);c.release();}
}
