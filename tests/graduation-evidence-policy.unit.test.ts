import {describe,it,expect} from 'vitest';
import {isVerifiedCapstoneEvidence,type CapstoneEvidence} from '@/engines/graduation-evidence-policy';
const valid:CapstoneEvidence={assessmentType:'capstone',publicationStatus:'published',authoredBy:'maker',publishedBy:'checker',score:'80.00',passingScore:'75.00',maxScore:'100.00',passed:true,gradedBy:'grader',evidenceUri:'cams-submission:sub',submissionId:'sub',submissionStatus:'graded',verifiedBy:'grader'};
describe('graduation capstone evidence',()=>{
 it('accepts a published independently reviewed passed capstone linked to graded submission',()=>expect(isVerifiedCapstoneEvidence(valid)).toBe(true));
 it('rejects unrelated, legacy, unpublished, self-published, ungraded or unverified evidence',()=>{for(const patch of [{assessmentType:'practical_exam'},{publicationStatus:'legacy'},{publicationStatus:'draft'},{publishedBy:'maker'},{passed:false},{gradedBy:null},{verifiedBy:'other'},{submissionStatus:'submitted'},{evidenceUri:'cams-submission:other'},{score:'74.99'},{score:'101'},{score:'NaN'},{passingScore:'101'}])expect(isVerifiedCapstoneEvidence({...valid,...patch})).toBe(false);});
});
