import { DomainValidationError } from '@/lib/http/api';

export function assertIndependentPublication(status:string,maker:string|null,checker:string) {
  if(status!=='draft'||!maker)throw new DomainValidationError('A persisted draft with maker identity is required.','PUBLICATION_STATE_INVALID',409);
  if(maker===checker)throw new DomainValidationError('Author cannot publish own draft.','PUBLICATION_SELF_APPROVAL',403);
}
export function assertAssessmentWindow(status:string,opens:Date|null,closes:Date|null,now=new Date()) {
  if(status!=='published'||!opens||!closes||!Number.isFinite(opens.getTime())||!Number.isFinite(closes.getTime())||closes<=opens||now<opens||now>=closes)throw new DomainValidationError('Assessment is not open.','ASSESSMENT_WINDOW_CLOSED',409);
}
export function gradeAssessmentScore(score:number,max:number,pass:number) {
  if(![score,max,pass].every(Number.isFinite)||max<=0||pass<0||pass>max||score<0||score>max||Math.abs(Math.round(score*100)-score*100)>1e-7)throw new DomainValidationError('Score or grading scale is invalid.','INVALID_ASSESSMENT_SCORE');
  return {score:score.toFixed(2),passed:score>=pass};
}
