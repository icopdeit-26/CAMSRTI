import { z } from 'zod';
export const questionSchema = z.object({id:z.string().uuid(),prompt:z.string().trim().min(3).max(2000),options:z.array(z.string().trim().min(1).max(500)).min(2).max(6),correctIndex:z.number().int().min(0)}).refine(q=>q.correctIndex<q.options.length && new Set(q.options).size===q.options.length);
export const questionsSchema=z.array(questionSchema).min(1).max(100).refine(q=>new Set(q.map(x=>x.id)).size===q.length);
export type Question=z.infer<typeof questionSchema>;
export function publicQuestions(questions:Question[]){return questions.map(q=>({id:q.id,prompt:q.prompt,options:q.options}));}
export function scoreExam(questions:Question[],answers:Record<string,number>):number {
 if(!questions.length || Object.keys(answers).length!==questions.length || questions.some(q=>{const answer=answers[q.id];return answer===undefined||!Number.isInteger(answer)||answer<0||answer>=q.options.length;})) throw new Error('Complete all valid answers.');
 return Math.round(100*questions.filter(q=>answers[q.id]===q.correctIndex).length/questions.length);
}
export function isOpen(opens:Date,closes:Date,now:Date){return now>=opens && now<closes;}
