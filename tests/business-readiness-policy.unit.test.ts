import {describe,it,expect} from 'vitest';
import {evaluateBusinessPrerequisites,type BusinessPrerequisites} from '@/engines/business-readiness-policy';
const complete:BusinessPrerequisites={admin:true,program:true,cohort:true,academic_users:true,finance_users:true,coa:true,period:true};
describe('operational prerequisite gate',()=>{
 it('requires every verified prerequisite',()=>{expect(evaluateBusinessPrerequisites(complete,true,true)).toBe(true);for(const k of Object.keys(complete) as Array<keyof BusinessPrerequisites>)expect(evaluateBusinessPrerequisites({...complete,[k]:false},true,true)).toBe(false);});
 it('does not treat published masters as evidence of independent academic approvers',()=>{expect(evaluateBusinessPrerequisites({...complete,academic_users:false},true,true)).toBe(false);});
 it('requires independent technical and audit signals',()=>{expect(evaluateBusinessPrerequisites(complete,false,true)).toBe(false);expect(evaluateBusinessPrerequisites(complete,true,false)).toBe(false);});
});
