import {z} from 'zod';
import {D} from '@/lib/money';
const code=z.string().regex(/^[A-Z0-9][A-Z0-9._-]{1,31}$/);
const label=(max:number)=>z.string().trim().min(3).max(max);
const hours=z.number().int().min(0).max(10000);
const money=(max:string)=>z.string().regex(/^\d{1,16}\.\d{2}$/).refine(x=>D(x).gt(0)&&D(x).lte(max),'Positive amount within supported range required');
const percent=z.string().regex(/^\d{1,3}\.\d{2}$/).refine(x=>D(x).gt(0)&&D(x).lte(100));
const approver=z.object({userId:z.string().uuid(),password:z.string().min(1).refine(x=>Buffer.byteLength(x,'utf8')<=72),code:z.string().regex(/^\d{6}$/)}).strict();
export const academicMasterInput=z.object({
 tenantId:z.string().uuid(),approvalReference:z.string().regex(/^[A-Za-z0-9._/-]{8,120}$/),maker:approver,checker:approver,
 specialization:z.object({code,name:label(150),description:label(2000),displayOrder:z.number().int().min(1).max(1000)}).strict(),
 level:z.object({code,name:label(100),rankOrder:z.number().int().min(1).max(100)}).strict(),
 program:z.object({code,name:label(220),currentVersion:z.string().regex(/^\d{1,5}\.\d{1,5}\.\d{1,5}$/),summary:label(4000),prerequisites:z.array(label(200)).max(30),learningObjectives:z.array(label(300)).min(1).max(50),requiredCompetencies:z.array(label(150)).min(1).max(50),durationWeeks:z.number().int().min(1).max(104),academicCredits:money('9999.99'),theoryHours:hours,practicalHours:hours,assessmentHours:hours,minAttendancePct:percent,minCompetencyScore:percent,requiresCapstone:z.boolean(),deliveryMethods:z.array(z.enum(['online','offline','hybrid'])).min(1).max(3),tuitionFee:money('9999999999999999.99')}).strict(),
 curriculum:z.object({syllabusSummary:label(4000),modules:z.array(z.object({code,title:label(200),theoryHours:hours,practicalHours:hours}).strict()).min(1).max(100)}).strict()
}).strict().superRefine((d,ctx)=>{
 const fail=(message:string)=>ctx.addIssue({code:'custom',message});
 if(d.maker.userId===d.checker.userId)fail('Independent academic maker and checker required');
 if(new Set(d.curriculum.modules.map(x=>x.code)).size!==d.curriculum.modules.length)fail('Duplicate curriculum module code');
 if(new Set(d.program.deliveryMethods).size!==d.program.deliveryMethods.length)fail('Duplicate delivery method');
 if(d.curriculum.modules.some(x=>x.theoryHours+x.practicalHours===0))fail('Each curriculum module needs positive learning hours');
 if(d.program.theoryHours+d.program.practicalHours===0||d.curriculum.modules.reduce((s,x)=>s+x.theoryHours,0)!==d.program.theoryHours||d.curriculum.modules.reduce((s,x)=>s+x.practicalHours,0)!==d.program.practicalHours)fail('Curriculum hours must match program theory and practical hours');
});
