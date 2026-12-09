import {describe,expect,it} from 'vitest';
import {academicMasterInput} from '@/db/academic-master-policy';

const fixture=()=>({
 tenantId:'10000000-0000-4000-8000-000000000001',
 approvalReference:'TEST-ACADEMIC-001',
 maker:{userId:'10000000-0000-4000-8000-000000000002',password:'synthetic-test-only',code:'123456'},
 checker:{userId:'10000000-0000-4000-8000-000000000003',password:'synthetic-test-only',code:'654321'},
 specialization:{code:'OF',name:'Offensive Security',description:'Synthetic specialization',displayOrder:1},
 level:{code:'BASIC',name:'Basic',rankOrder:1},
 program:{code:'OF-B01',name:'Foundation program',currentVersion:'1.0.0',summary:'Synthetic program',prerequisites:[],learningObjectives:['Understand core principles'],requiredCompetencies:['Demonstrate safe lab practice'],durationWeeks:2,academicCredits:'2.00',theoryHours:4,practicalHours:6,assessmentHours:2,minAttendancePct:'80.00',minCompetencyScore:'75.00',requiresCapstone:false,deliveryMethods:['hybrid'],tuitionFee:'1000000.00'},
 curriculum:{syllabusSummary:'Synthetic syllabus',modules:[{code:'M01',title:'Theory and practice',theoryHours:4,practicalHours:6}]}
});

describe('Academic master manifest validation',()=>{
 it('accepts a coherent program and curriculum',()=>{
  expect(academicMasterInput.safeParse(fixture()).success).toBe(true);
 });
 it('rejects theory or practical hours that do not reconcile',()=>{
  const f=fixture();
  f.curriculum.modules[0]!.theoryHours=3;
  expect(academicMasterInput.safeParse(f).success).toBe(false);
  const g=fixture();
  g.curriculum.modules[0]!.practicalHours=5;
  expect(academicMasterInput.safeParse(g).success).toBe(false);
 });
 it('rejects duplicate curriculum codes even if totals reconcile',()=>{
  const f=fixture();
  f.curriculum.modules=[{code:'M01',title:'Module one',theoryHours:2,practicalHours:3},{code:'M01',title:'Module two',theoryHours:2,practicalHours:3}];
  expect(academicMasterInput.safeParse(f).success).toBe(false);
 });
 it('rejects empty learning modules even if totals reconcile',()=>{
  const f=fixture();
  f.curriculum.modules.push({code:'M02',title:'Empty module',theoryHours:0,practicalHours:0});
  expect(academicMasterInput.safeParse(f).success).toBe(false);
 });
 it('rejects duplicate delivery methods',()=>{
  const f=fixture();f.program.deliveryMethods=['hybrid','hybrid'];
  expect(academicMasterInput.safeParse(f).success).toBe(false);
 });
 it('accepts numeric limits matching the physical schema',()=>{
  const f=fixture();f.program.academicCredits='9999.99';f.program.tuitionFee='9999999999999999.99';f.program.minAttendancePct='100.00';
  expect(academicMasterInput.safeParse(f).success).toBe(true);
 });
 it('rejects numeric overflow and unsupported percentages',()=>{
  const f=fixture();f.program.academicCredits='10000.00';
  expect(academicMasterInput.safeParse(f).success).toBe(false);
  const g=fixture();g.program.tuitionFee='10000000000000000.00';
  expect(academicMasterInput.safeParse(g).success).toBe(false);
  const h=fixture();h.program.minCompetencyScore='100.01';
  expect(academicMasterInput.safeParse(h).success).toBe(false);
 });
 it('rejects zero tuition and fractional learning hours',()=>{
  const f=fixture();f.program.tuitionFee='0.00';
  expect(academicMasterInput.safeParse(f).success).toBe(false);
  const g=fixture();g.program.theoryHours=4.5;
  expect(academicMasterInput.safeParse(g).success).toBe(false);
 });
 it('rejects unrecognized fields instead of silently accepting them',()=>{
  expect(academicMasterInput.safeParse({...fixture(),unexpected:'unsupported'}).success).toBe(false);
 });
});
