import { describe,it,expect } from 'vitest';
import { assertIndependentPublication,assertAssessmentWindow,gradeAssessmentScore } from '@/engines/learning-publication-policy';
describe('Publication and assessment controls',()=>{
 it('allows independent publication',()=>expect(()=>assertIndependentPublication('draft','maker','checker')).not.toThrow());
 it.each(['published','legacy','rejected'])('rejects %s publication',s=>expect(()=>assertIndependentPublication(s,'maker','checker')).toThrow());
 it('rejects self publication',()=>expect(()=>assertIndependentPublication('draft','maker','maker')).toThrow());
 it('rejects absent maker',()=>expect(()=>assertIndependentPublication('draft',null,'checker')).toThrow());
 const start=new Date('2026-12-01T09:00:00Z'),end=new Date('2026-12-01T10:00:00Z');
 it('allows start boundary',()=>expect(()=>assertAssessmentWindow('published',start,end,start)).not.toThrow());
 it('denies end boundary',()=>expect(()=>assertAssessmentWindow('published',start,end,end)).toThrow());
 it('denies before open',()=>expect(()=>assertAssessmentWindow('published',start,end,new Date(start.getTime()-1))).toThrow());
 it('denies draft',()=>expect(()=>assertAssessmentWindow('draft',start,end,start)).toThrow());
 it('denies null times',()=>expect(()=>assertAssessmentWindow('published',null,end,start)).toThrow());
 it('denies inverted window',()=>expect(()=>assertAssessmentWindow('published',end,start,start)).toThrow());
 it.each([0,74.99,75,100])('grades %s against threshold',v=>expect(gradeAssessmentScore(v,100,75)).toEqual({score:v.toFixed(2),passed:v>=75}));
 it.each([-1,101,NaN,Infinity,75.001])('rejects invalid score %s',v=>expect(()=>gradeAssessmentScore(v,100,75)).toThrow());
 it('rejects invalid scale',()=>expect(()=>gradeAssessmentScore(70,50,75)).toThrow());
});
