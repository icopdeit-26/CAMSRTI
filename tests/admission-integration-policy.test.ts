import { describe, it, expect } from 'vitest';
import { validateAdmissionReview, validateEnrollmentEligibility } from '@/engines/admission-policy';
import { evaluateIntegrationReadiness, INTEGRATION_REQUIREMENTS } from '@/engines/integration-readiness';

const review = { status:'submitted',maker:'maker',reviewer:'checker',decision:'approve' as const,documentsVerified:true,score:80 };
describe('M08 admission review',()=>{
  it('approves verified evidence by independent checker',()=>expect(validateAdmissionReview(review)).toBe('approved'));
  it('rejects a submitted application',()=>expect(validateAdmissionReview({...review,decision:'reject',documentsVerified:false})).toBe('rejected'));
  it.each(['approved','rejected','enrolled'])('blocks review from %s',status=>expect(()=>validateAdmissionReview({...review,status})).toThrow());
  it('blocks self-review',()=>expect(()=>validateAdmissionReview({...review,reviewer:'maker'})).toThrow());
  it('blocks missing maker',()=>expect(()=>validateAdmissionReview({...review,maker:null})).toThrow());
  it('blocks unverified documents',()=>expect(()=>validateAdmissionReview({...review,documentsVerified:false})).toThrow());
  it.each([undefined,-1,101,NaN,Infinity])('blocks invalid score %s',score=>expect(()=>validateAdmissionReview({...review,score})).toThrow());
  it.each([0,100])('accepts boundary score %s',score=>expect(validateAdmissionReview({...review,score})).toBe('approved'));
});
describe('M09 enrollment eligibility',()=>{
  const admission={tenantId:'A',status:'approved',documentsVerified:'verified',programCode:'OF-I01'};
  const cohort={tenantId:'A',status:'open'};
  it('accepts eligible matching application',()=>expect(()=>validateEnrollmentEligibility(admission,cohort,'OF-I01')).not.toThrow());
  it('blocks mismatched tenant',()=>expect(()=>validateEnrollmentEligibility(admission,{...cohort,tenantId:'B'},'OF-I01')).toThrow());
  it.each(['submitted','rejected','enrolled'])('blocks application in %s',status=>expect(()=>validateEnrollmentEligibility({...admission,status},cohort,'OF-I01')).toThrow());
  it('blocks unverified documents',()=>expect(()=>validateEnrollmentEligibility({...admission,documentsVerified:'pending'},cohort,'OF-I01')).toThrow());
  it.each(['proposed','in_progress','completed','cancelled'])('blocks cohort in %s',status=>expect(()=>validateEnrollmentEligibility(admission,{...cohort,status},'OF-I01')).toThrow());
  it('blocks program mismatch',()=>expect(()=>validateEnrollmentEligibility(admission,cohort,'DF-I01')).toThrow());
});
describe('M35 integration fail-closed readiness',()=>{
  it.each(INTEGRATION_REQUIREMENTS)('disables $target by default',s=>expect(evaluateIntegrationReadiness({},{}).find(r=>r.target===s.target)?.status).toBe('disabled'));
  it.each(INTEGRATION_REQUIREMENTS)('requires both flags and configuration for $target',s=>{
    const flags={[s.flag]:true};
    expect(evaluateIntegrationReadiness(flags,{}).find(r=>r.target===s.target)?.status).toBe('disabled');
    expect(evaluateIntegrationReadiness(flags,{[s.flag]:'true'}).find(r=>r.target===s.target)?.status).toBe('configuration_incomplete');
    const env=Object.fromEntries([[s.flag,'true'],...s.required.map(k=>[k,k.endsWith('_URL')?'https://example.test':'configured'])]);
    const result=evaluateIntegrationReadiness(flags,env).find(r=>r.target===s.target);
    expect(result?.status).toBe('configured_unverified');
    expect(JSON.stringify(result)).not.toContain('https://example.test');
  });
  it.each(['http://example.test','not-a-url','https://user:secret@example.test'])('rejects insecure URL %s',url=>{
    const flag='FEATURE_TRAINLIVE_INTEGRATION';
    expect(evaluateIntegrationReadiness({[flag]:true},{[flag]:'true',TRAINLIVE_API_URL:url,TRAINLIVE_API_TOKEN:'secret'})[0]?.status).toBe('configuration_incomplete');
  });
});
