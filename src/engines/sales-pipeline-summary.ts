const PIPELINE_STAGES=['new','contacted','qualified','consultation','proposal','converted','lost'] as const;
/** Aggregate only leads already selected inside the caller's authorized tenant scope. */
export function summarizePipelineStages(leads:ReadonlyArray<{stage:string}>){
 const counts=new Map<string,number>(PIPELINE_STAGES.map(stage=>[stage,0]));
 let other=0;
 for(const lead of leads){if(counts.has(lead.stage))counts.set(lead.stage,(counts.get(lead.stage)??0)+1);else other++;}
 return [...counts].map(([stage,count])=>({stage,count})).concat([{stage:'other',count:other}]);
}
