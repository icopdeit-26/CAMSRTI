import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizePgType as normalize} from './schema-type-normalization.mjs';
test('PostgreSQL aliases normalize without changing unrelated types',()=>{
  for (const [left,right] of [['varchar(100)','character varying(100)'],['VARCHAR','character varying'],['timestamptz','timestamp with time zone'],['bool','boolean']]) assert.equal(normalize(left),normalize(right));
  assert.notEqual(normalize('varchar(100)'),normalize('varchar(200)'));
  assert.notEqual(normalize('timestamp'),normalize('timestamptz'));
  assert.notEqual(normalize('boolean[]'),normalize('bool'));
});
