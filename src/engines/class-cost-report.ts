// Operational register, not reconciled GL expenses. Currency is not stored on source rows.
type Cohort={id:string;tenantId:string;cohortCode:string;name:string;status:string;approvedBy:string|null;approvedBudgetAmount:string};
type Cost={id:string;tenantId:string;cohortId:string;costCategory:string;description:string;plannedAmount:string;actualAmount:string;sourceReference:string|null};
const categories=new Set(['trainer_cost','lab_cost','facility_cost','learning_material','certification_cost','marketing_cost','sales_commission','partner_share','admin_other']);
function cents(v:string):bigint|null{if(!/^\d{1,16}(?:\.\d{1,2})?$/.test(v))return null;const [w,f='']=v.split('.');return BigInt(w!)*100n+BigInt(f.padEnd(2,'0'));}
function format(v:bigint):string{const n=v<0n?-v:v;return (v<0n?'-':'')+(n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0');}
function key(a:string,b:string){return JSON.stringify([a,b]);}
export function buildClassCostReport(cohorts:readonly Cohort[],costs:readonly Cost[]){
 const byCohort=new Map(cohorts.map(c=>[key(c.tenantId,c.id),c]));
 const grouped=new Map<string,{actual:bigint;invalid:number;missingRef:number;count:number}>();
 const details:Array<{tenantId:string;cohortCode:string;costCategory:string;description:string;plannedAmount:string;actualAmount:string;evidenceStatus:string}>=[];
 let unlinked=0;
 for(const c of costs){
  const k=key(c.tenantId,c.cohortId),co=byCohort.get(k);if(!co){unlinked++;continue;}
  const g=grouped.get(k)??{actual:0n,invalid:0,missingRef:0,count:0};g.count++;
  const planned=cents(c.plannedAmount),actual=cents(c.actualAmount);
  const valid=categories.has(c.costCategory)&&planned!==null&&actual!==null;
  const missingRef=actual!==null&&actual>0n&&!c.sourceReference?.trim();
  if(!valid)g.invalid++;else g.actual+=actual!;
  if(missingRef)g.missingRef++;
  grouped.set(k,g);
  details.push({tenantId:c.tenantId,cohortCode:co.cohortCode,costCategory:c.costCategory,description:c.description,plannedAmount:c.plannedAmount,actualAmount:c.actualAmount,evidenceStatus:!valid?'invalid_record':missingRef?'missing_source_reference':'recorded_not_reconciled'});
 }
 const budgets=cohorts.map(c=>{
  const g=grouped.get(key(c.tenantId,c.id)),budget=cents(c.approvedBudgetAmount);
  const approved=!!c.approvedBy&&['budget_approved','open','in_progress','completed','closed'].includes(c.status)&&budget!==null;
  const complete=!!g&&g.count>0&&g.invalid===0&&g.missingRef===0;
  const actual=complete?g.actual:null;
  const usable=approved&&actual!==null;
  const pct=usable&&budget!>0n?format((actual!*10000n+budget!/2n)/budget!):null;
  return {tenantId:c.tenantId,cohortCode:c.cohortCode,status:c.status,approvedBudgetAmount:approved?format(budget!):null,recordedActualAmount:actual===null?null:format(actual),utilizationPct:pct,remainingBudget:usable?format(budget!-actual!):null,evidenceStatus:!approved?'budget_not_approved':!g?'no_cost_records':!complete?'incomplete_cost_evidence':budget===0n?'zero_approved_budget':'recorded_not_reconciled'};
 });
 return {details,budgets,unlinked};
}
