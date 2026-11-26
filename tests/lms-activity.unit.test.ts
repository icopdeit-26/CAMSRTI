import {describe,it,expect} from 'vitest';
import {questionsSchema,publicQuestions,scoreExam,isOpen} from '../src/lib/learning/activity';
const q=[{id:'00000000-0000-4000-8000-000000000001',prompt:'Question one?',options:['A','B'],correctIndex:1},{id:'00000000-0000-4000-8000-000000000002',prompt:'Question two?',options:['A','B'],correctIndex:0}];
describe('LMS exam integrity',()=>{
 it('never exposes answer keys in student projection',()=>expect(publicQuestions(q).every(x=>!('correctIndex' in x))).toBe(true));
 it('grades server side',()=>expect(scoreExam(q,{[q[0]!.id]:1,[q[1]!.id]:1})).toBe(50));
 it('rejects incomplete or extraneous answers',()=>{expect(()=>scoreExam(q,{})).toThrow();expect(()=>scoreExam(q,{[q[0]!.id]:1,[q[1]!.id]:0,extra:0})).toThrow();});
 it('rejects invalid keys and duplicate question ids',()=>{expect(questionsSchema.safeParse([{...q[0]!,correctIndex:2}]).success).toBe(false);expect(questionsSchema.safeParse([q[0]!,q[0]!]).success).toBe(false);});
 it('enforces opening and closing boundaries',()=>{const start=new Date(0),end=new Date(1000);expect(isOpen(start,end,start)).toBe(true);expect(isOpen(start,end,end)).toBe(false);});
});
