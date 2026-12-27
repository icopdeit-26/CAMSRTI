import {describe,it,expect} from 'vitest';
import {eligibleAnalyticsModules} from '@/lib/learning/analytics-policy';
const e={programId:'p',cohortId:'c',curriculumVersion:'1.0.0'};
const m={id:'m',moduleCode:'M-01',programId:'p',publicationStatus:'published',curriculumVersion:'1.0.0'};
describe('LMS analytics eligibility',()=>{
 it('counts published matching curriculum and legacy shared modules only',()=>{expect(eligibleAnalyticsModules([m,{...m,id:'legacy',curriculumVersion:null},{...m,id:'draft',publicationStatus:'draft'},{...m,id:'other',programId:'p2'},{...m,id:'stale',curriculumVersion:'2.0.0'}],[],e).map(x=>x.id)).toEqual(['m','legacy']);});
 it('fails closed when release is hidden or belongs to another cohort',()=>{const r={...m,moduleCode:'REL-01'};expect(eligibleAnalyticsModules([r],[],e)).toEqual([]);expect(eligibleAnalyticsModules([r],[{moduleId:r.id,cohortId:'other'}],e)).toEqual([]);expect(eligibleAnalyticsModules([r],[{moduleId:r.id,cohortId:'c'}],e)).toEqual([r]);});
});
