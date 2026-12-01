import {D} from '@/lib/money';
export interface CapstoneEvidence {
 assessmentType:string;publicationStatus:string;authoredBy:string|null;publishedBy:string|null;
 score:string;passingScore:string;maxScore:string;passed:boolean;gradedBy:string|null;
 evidenceUri:string|null;submissionId:string;submissionStatus:string;verifiedBy:string;
}
export function isVerifiedCapstoneEvidence(e:CapstoneEvidence):boolean{
 if(e.assessmentType!=='capstone'||e.publicationStatus!=='published'||!e.authoredBy||!e.publishedBy||e.authoredBy===e.publishedBy||!e.passed||!e.gradedBy||e.verifiedBy!==e.gradedBy||e.submissionStatus!=='graded'||e.evidenceUri!=='cams-submission:'+e.submissionId)return false;
 try{const score=D(e.score),pass=D(e.passingScore),max=D(e.maxScore);return score.isFinite()&&pass.isFinite()&&max.isFinite()&&max.gt(0)&&pass.gte(0)&&pass.lte(max)&&score.gte(pass)&&score.lte(max);}catch{return false;}
}
