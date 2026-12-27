import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {MODULE_REGISTRY} from '@/config/module-registry';
describe('V7 UAT definition inventory (not execution)',()=>{
 it('contains 525 unique planned scenarios, 15 per module and no fabricated result',()=>{
  const register=JSON.parse(readFileSync('docs/evidence/v7-uat-register.json','utf8')) as {scenarios:Array<{id:string;moduleId:string;role:string;action:string;steps:string[];expected:string;status:string;actual:unknown;evidence:unknown;businessOwnerSignOff:unknown}>};
  expect(register.scenarios).toHaveLength(525);
  expect(new Set(register.scenarios.map(s=>s.id)).size).toBe(525);
  for(const m of MODULE_REGISTRY)expect(register.scenarios.filter(s=>s.moduleId===m.id)).toHaveLength(15);
  for(const s of register.scenarios){
    expect(s.role&&s.action&&s.expected&&s.steps.length>0).toBeTruthy();
    expect(s.status).toBe('NOT RUN');expect(s.actual).toBeNull();expect(s.evidence).toBeNull();expect(s.businessOwnerSignOff).toBeNull();
  }
 });
});
