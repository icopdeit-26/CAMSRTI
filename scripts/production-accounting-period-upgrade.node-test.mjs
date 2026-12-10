import test from 'node:test';
import assert from 'node:assert/strict';
import {upgradeMode,validateUpgradeApproval,verifyAppliedFinanceLedger,assertAppliedFinanceState} from './production-accounting-period-upgrade.mjs';
import {PREVIOUS,MIGRATION} from './production-accounting-period-preflight.mjs';
const entries=[...Array.from({length:17},(_,i)=>({filename:'historical-'+i,checksum:'a'.repeat(64)})),{filename:PREVIOUS,checksum:'b'.repeat(64)},{filename:MIGRATION,checksum:'c'.repeat(64)}];
const files=new Map(entries.map(x=>[x.filename,x.checksum]));
test('only explicit apply or read-only postflight mode',()=>{
 assert.equal(upgradeMode([]),'apply');
 assert.equal(upgradeMode(['--postflight-only']),'postflight');
 for(const args of [['--force'],['--apply'],['--postflight-only','--force']])assert.throws(()=>upgradeMode(args));
});
test('finance upgrade requires independent change and recovery references',()=>{
 const env={CAMS_FINANCE_UPGRADE_CONFIRM:'ACCOUNTING_PERIOD_0015',CAMS_CHANGE_APPROVAL_REFERENCE:'fixture-change',CAMS_RECOVERY_REFERENCE:'fixture-recovery'};
 assert.doesNotThrow(()=>validateUpgradeApproval(env));
 for(const key of Object.keys(env))assert.throws(()=>validateUpgradeApproval({...env,[key]:' '}));
});
test('postflight rejects absent, altered, duplicate or extra ledger entries',()=>{
 assert.doesNotThrow(()=>verifyAppliedFinanceLedger(entries,files));
 for(const rows of [entries.slice(0,18),[...entries,entries[0]],[...entries.slice(0,18),entries[0]],[...entries.slice(0,18),{filename:MIGRATION,checksum:'d'.repeat(64)}]])assert.throws(()=>verifyAppliedFinanceLedger(rows,files));
});
test('postflight requires exact index, no duplicates and both RLS controls',()=>{
 const valid={index_exact:true,duplicate_free:true,period_rls:true,proof_rls:true};
 assert.doesNotThrow(()=>assertAppliedFinanceState(valid));
 for(const key of Object.keys(valid))assert.throws(()=>assertAppliedFinanceState({...valid,[key]:false}));
 assert.throws(()=>assertAppliedFinanceState(undefined));
});
