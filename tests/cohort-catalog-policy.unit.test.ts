import {describe,it,expect} from 'vitest';
import {validateCohortCatalog,validateCohortSchedule} from '@/engines/cohort-catalog-policy';
const p={status:'published',currentVersion:'1.0.0',approvedBy:'reviewer',approvedAt:new Date('2026-01-01'),deliveryMethods:['hybrid']};
const v={status:'approved',approvedBy:'reviewer',approvedAt:new Date('2026-01-01')};
describe('cohort catalog publication gate',()=>{
 it('allows only approved current curriculum and supported delivery',()=>expect(()=>validateCohortCatalog(p,[v],'1.0.0','hybrid')).not.toThrow());
 it('rejects unapproved program, stale version, unsupported delivery and missing or ambiguous curriculum',()=>{for(const x of [{...p,status:'draft'},{...p,approvedBy:null},{...p,approvedAt:null},{...p,currentVersion:'2.0.0'},{...p,deliveryMethods:['offline']}])expect(()=>validateCohortCatalog(x,[v],'1.0.0','hybrid')).toThrow();for(const vs of [[],[v,v],[{...v,status:'superseded'}],[{...v,approvedAt:null}],[{...v,approvedBy:null}]])expect(()=>validateCohortCatalog(p,vs,'1.0.0','hybrid')).toThrow();});
});

describe('cohort schedule and capacity gate',()=>{
 const now=new Date('2026-12-06T00:00:00Z');
 const valid={startDate:new Date('2026-12-05T00:00:00Z'),endDate:new Date('2026-12-10T00:00:00Z'),minEnrollment:10,maxCapacity:25};
 it('accepts valid ongoing or future cohort',()=>{
  expect(()=>validateCohortSchedule(valid,now)).not.toThrow();
  expect(()=>validateCohortSchedule({...valid,startDate:new Date('2026-12-07T00:00:00Z')},now)).not.toThrow();
 });
 it('rejects elapsed, equal, reversed and invalid dates',()=>{
  for(const row of [{...valid,endDate:now},{...valid,endDate:new Date('2026-12-04')},{...valid,startDate:valid.endDate},{...valid,startDate:new Date('invalid')}])expect(()=>validateCohortSchedule(row,now)).toThrow();
 });
 it('rejects invalid capacity',()=>{
  for(const patch of [{minEnrollment:0},{minEnrollment:26},{maxCapacity:25.5},{maxCapacity:100001},{maxCapacity:0}])expect(()=>validateCohortSchedule({...valid,...patch},now)).toThrow();
 });
});
