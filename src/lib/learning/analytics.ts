export function summarizeLearning(total:number,completed:number,scores:(number|null)[]){
 const graded=scores.filter((s):s is number=>s!==null);
 return {totalModules:total,completedModules:completed,completionPct:total?Math.round(completed*100/total):0,gradedActivities:graded.length,totalActivities:scores.length,averageScore:graded.length?Math.round(graded.reduce((a,b)=>a+b,0)/graded.length):null};
}
