import {describe,it,expect} from 'vitest';
import {transcriptDigest} from '../src/lib/learning/transcript';
describe('Transcript integrity',()=>{it('is independent of JSON key order',()=>expect(transcriptDigest({a:1,b:2})).toBe(transcriptDigest({b:2,a:1})));it('detects grade changes',()=>expect(transcriptDigest({score:80})).not.toBe(transcriptDigest({score:81})));});
