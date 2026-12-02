import {describe,it,expect} from 'vitest';
import {validateCohortCatalog} from '@/engines/cohort-catalog-policy';
const p={status:'published',currentVersion:'1.0.0',approvedBy:'reviewer',approvedAt:new Date('2026-01-01'),deliveryMethods:['hybrid']};
const v={status:'approved',approvedBy:'reviewer',approvedAt:new Date('2026-01-01')};
describe('cohort catalog publication gate',()=>{
 it('allows only approved current curriculum and supported delivery',()=>expect(()=>validateCohortCatalog(p,[v],'1.0.0','hybrid')).not.toThrow());
 it('rejects unapproved program, stale version, unsupported delivery and missing or ambiguous curriculum',()=>{for(const x of [{...p,status:'draft'},{...p,approvedBy:null},{...p,approvedAt:null},{...p,currentVersion:'2.0.0'},{...p,deliveryMethods:['offline']}])expect(()=>validateCohortCatalog(x,[v],'1.0.0','hybrid')).toThrow();for(const vs of [[],[v,v],[{...v,status:'superseded'}],[{...v,approvedAt:null}],[{...v,approvedBy:null}]])expect(()=>validateCohortCatalog(p,vs,'1.0.0','hybrid')).toThrow();});
});
