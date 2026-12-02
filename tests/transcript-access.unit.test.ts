import {describe,it,expect} from 'vitest';
import {validGraduationEvidence} from '@/lib/learning/transcript-access';
const now=new Date('2026-12-02T00:00:00Z'),g={eligibilityStatus:'graduated',tuitionCleared:true,approvedBy:'fixture-reviewer',graduatedAt:new Date('2026-12-01T00:00:00Z')};
describe('transcript graduation evidence',()=>{
 it('accepts a unique approved tuition-cleared graduation',()=>expect(validGraduationEvidence([g],now)).toBe(true));
 it('rejects missing, ambiguous, future, unapproved or uncleared evidence',()=>{for(const rows of [[],[g,g],[{...g,approvedBy:null}],[{...g,graduatedAt:null}],[{...g,graduatedAt:new Date('2027-01-01')}],[{...g,tuitionCleared:false}],[{...g,eligibilityStatus:'approved'}]])expect(validGraduationEvidence(rows,now)).toBe(false);});
});
