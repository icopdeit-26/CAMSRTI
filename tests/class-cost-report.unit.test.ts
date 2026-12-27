import {describe,it,expect} from 'vitest';
import {buildClassCostReport} from '@/engines/class-cost-report';
const c={id:'c',tenantId:'t',cohortCode:'C1',name:'Class',status:'open',approvedBy:'u',approvedBudgetAmount:'100.10'};
const cost={id:'x',tenantId:'t',cohortId:'c',costCategory:'trainer_cost',description:'Recorded cost',plannedAmount:'20.00',actualAmount:'25.05',sourceReference:'fixture'};
describe('class cost operational register',()=>{
 it('calculates exact actual, remaining budget and utilization without mixing tenants',()=>{const r=buildClassCostReport([c,{...c,tenantId:'t2'}],[cost,{...cost,id:'y'},{...cost,tenantId:'t2'}]);expect(r.budgets[0]).toMatchObject({recordedActualAmount:'50.10',remainingBudget:'50.00',utilizationPct:'50.05'});expect(r.budgets[1]?.recordedActualAmount).toBe('25.05');});
 it('does not turn missing, invalid or unreferenced records into zero or favorable variance',()=>{for(const rows of [[],[{...cost,actualAmount:'-1.00'}],[{...cost,sourceReference:null}],[{...cost,costCategory:'unknown'}]])expect(buildClassCostReport([c],rows).budgets[0]).toMatchObject({recordedActualAmount:null,remainingBudget:null,utilizationPct:null});});
 it('flags unlinked, unapproved and zero-budget cases and negative remaining budget',()=>{expect(buildClassCostReport([c],[{...cost,tenantId:'other'}]).unlinked).toBe(1);expect(buildClassCostReport([{...c,approvedBy:null}],[cost]).budgets[0]?.remainingBudget).toBeNull();expect(buildClassCostReport([{...c,approvedBudgetAmount:'0.00'}],[cost]).budgets[0]).toMatchObject({remainingBudget:'-25.05',utilizationPct:null,evidenceStatus:'zero_approved_budget'});});
});
