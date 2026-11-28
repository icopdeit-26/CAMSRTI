import {describe,it,expect} from 'vitest';
import {summarizeLearning} from '../src/lib/learning/analytics';
describe('Learning analytics',()=>{
 it('handles no activity without NaN',()=>expect(summarizeLearning(0,0,[])).toEqual({totalModules:0,completedModules:0,completionPct:0,gradedActivities:0,totalActivities:0,averageScore:null}));
 it('excludes ungraded results and retains zero scores',()=>expect(summarizeLearning(4,3,[0,80,null])).toEqual({totalModules:4,completedModules:3,completionPct:75,gradedActivities:2,totalActivities:3,averageScore:40}));
});
