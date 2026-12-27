import {describe,it,expect} from 'vitest';
import {summarizePipelineStages} from '@/engines/sales-pipeline-summary';
describe('authorized sales pipeline summary',()=>{
 it('returns zero counts for an empty scope',()=>{const rows=summarizePipelineStages([]);expect(rows).toHaveLength(8);expect(rows.every(r=>r.count===0)).toBe(true);});
 it('counts each persisted lead once and isolates unknown statuses',()=>{const rows=summarizePipelineStages([{stage:'new'},{stage:'new'},{stage:'converted'},{stage:'lost'},{stage:'unexpected'},{stage:'__proto__'}]);expect(rows).toEqual(expect.arrayContaining([{stage:'new',count:2},{stage:'converted',count:1},{stage:'lost',count:1},{stage:'other',count:2}]));expect(rows.reduce((n,r)=>n+r.count,0)).toBe(6);});
});
