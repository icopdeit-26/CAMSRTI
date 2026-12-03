import {describe,it,expect} from 'vitest';import {MODULE_REGISTRY,modulesForPortal} from '@/config/module-registry';import {ENTERPRISE_PORTALS} from '@/config/portals';import type {SessionPayload} from '@/lib/security/auth';
describe('V4 module registry',()=>{it('has unique stable IDs for all 35 modules and 444 submenus',()=>{expect(MODULE_REGISTRY).toHaveLength(35);const ids=MODULE_REGISTRY.flatMap(m=>m.submenus.map(s=>s.id));expect(ids).toHaveLength(444);expect(new Set(ids).size).toBe(ids.length);});it('does not expose unmapped or unauthorized links',()=>{const p=ENTERPRISE_PORTALS.find(p=>p.key==='sales_marketing')!;const s={roleCode:'sales_executive',permissions:['crm:view'],isPrivileged:false} as SessionPayload;expect(modulesForPortal(p,s).flatMap(m=>m.submenus.map(x=>x.id))).toEqual(['M05-06','M06-01','M07-01']);expect(modulesForPortal(p,{...s,permissions:[]})).toEqual([]);expect(modulesForPortal(p,{...s,roleCode:'student'})).toEqual([]);expect(modulesForPortal(p,s,'unmatched')).toEqual([]);});});

import { readFileSync } from 'node:fs';
it('consolidated shell exposes only mounted navigation anchors',()=>{
 const shell=readFileSync('src/components/PortalShell.tsx','utf8');
 const match=shell.match(/const LIVE_ANCHORS = new Set\((\[[^\n]+\])\);/);
 expect(match).not.toBeNull();
 if(!match?.[1])throw new Error('Live anchor declaration missing');
 const anchors=JSON.parse(match[1]) as string[];
 const registry=new Set(MODULE_REGISTRY.flatMap(m=>m.submenus.map(s=>s.anchor).filter(Boolean)));
 const components=['PortalWorkspace','ModuleOperations','TrainerTransactions','RefundOperations','LearningActivityWorkspace','LearningResourcesWorkspace','LearningAnalyticsWorkspace','CohortProposalWorkspace','StudentRiskAdvisory','TuitionPaymentOperations'].map(n=>readFileSync('src/components/'+n+'.tsx','utf8')).join('\n');
 expect(new Set(anchors).size).toBe(anchors.length);
 for(const anchor of anchors){expect(registry.has(anchor)).toBe(true);expect(components.includes('id="'+anchor+'"')||components.includes('anchor="'+anchor+'"')).toBe(true);}
});

it('exposes existing student learning workspaces only to authorized portal sessions',()=>{
 const portal=ENTERPRISE_PORTALS.find(p=>p.key==='student_learning')!;
 const session={roleCode:'student',permissions:['learning:view'],isPrivileged:false} as SessionPayload;
 const expected=['M19-07','M19-08','M19-09','M23-10'];
 const ids=(s:SessionPayload)=>modulesForPortal(portal,s).flatMap(m=>m.submenus.map(x=>x.id));
 expect(ids(session)).toEqual(expect.arrayContaining(expected));
 expect(ids({...session,permissions:[]})).toEqual([]);
 expect(ids({...session,roleCode:'sales_executive'})).toEqual([]);
 expect(ids({...session,roleCode:'super_admin',isPrivileged:true,mfaVerified:false})).toEqual([]);
});

it('restricts academic attendance and cohort navigation to authorized academic portal sessions',()=>{
 const portal=ENTERPRISE_PORTALS.find(p=>p.key==='academic_management')!;
 const session={roleCode:'class_coordinator',permissions:['academic:view'],isPrivileged:false} as SessionPayload;
 const ids=(s:SessionPayload)=>modulesForPortal(portal,s).flatMap(m=>m.submenus.map(x=>x.id));
 expect(ids(session)).toEqual(expect.arrayContaining(['M12-05','M13-03']));
 expect(ids({...session,permissions:[]})).toEqual([]);
 expect(ids({...session,roleCode:'student'})).toEqual([]);
 expect(ids({...session,isPrivileged:true,mfaVerified:false})).toEqual([]);
});

it('exposes student master, approved budgets and quality findings only within authorized portal scopes',()=>{
 const ids=(key:string,s:SessionPayload)=>modulesForPortal(ENTERPRISE_PORTALS.find(p=>p.key===key)!,s).flatMap(m=>m.submenus.map(x=>x.id));
 const admission={roleCode:'admission_officer',permissions:['admission:view'],isPrivileged:false} as SessionPayload;
 const finance={roleCode:'national_finance_staff',permissions:['finance:view'],isPrivileged:false} as SessionPayload;
 const audit={roleCode:'internal_auditor',permissions:['governance:audit'],isPrivileged:false,isHeadquarters:true,mfaVerified:true} as SessionPayload;
 expect(ids('admission_student',admission)).toContain('M10-01');
 expect(ids('admission_student',{...admission,permissions:[]})).not.toContain('M10-01');
 expect(ids('finance_settlement',finance)).toContain('M26-04');
 expect(ids('finance_settlement',{...finance,permissions:[]})).not.toContain('M26-04');
 expect(ids('governance_admin',audit)).toContain('M32-01');
 expect(ids('governance_admin',{...audit,isHeadquarters:false})).not.toContain('M32-01');
 expect(ids('governance_admin',{...audit,mfaVerified:false})).not.toContain('M32-01');
 expect(ids('governance_admin',{...audit,roleCode:'system_operator'})).not.toContain('M32-01');
 expect(ids('governance_admin',{...audit,permissions:[]})).not.toContain('M32-01');
});

it('restricts sales reporting, trainer certification and personal alumni profile navigation',()=>{
 const ids=(key:string,s:SessionPayload)=>modulesForPortal(ENTERPRISE_PORTALS.find(p=>p.key===key)!,s).flatMap(m=>m.submenus.map(x=>x.id));
 const sales={roleCode:'sales_executive',permissions:['crm:view'],isPrivileged:false} as SessionPayload;
 const trainer={roleCode:'trainer',permissions:['trainer:view'],isPrivileged:false} as SessionPayload;
 const alumni={roleCode:'alumni',permissions:['career:view'],isPrivileged:false} as SessionPayload;
 expect(ids('sales_marketing',sales)).toContain('M07-01');
 expect(ids('sales_marketing',{...sales,permissions:[]})).not.toContain('M07-01');
 expect(ids('trainer_faculty',trainer)).toContain('M18-10');
 expect(ids('trainer_faculty',{...trainer,permissions:[]})).not.toContain('M18-10');
 expect(ids('career_alumni',alumni)).toContain('M31-02');
 expect(ids('career_alumni',{...alumni,roleCode:'employer'})).not.toContain('M31-02');
 expect(ids('career_alumni',{...alumni,permissions:[]})).not.toContain('M31-02');
});

it('gates the remaining organization, discussion, lab report and advisory navigation',()=>{
 const ids=(key:string,s:SessionPayload)=>modulesForPortal(ENTERPRISE_PORTALS.find(p=>p.key===key)!,s).flatMap(m=>m.submenus.map(x=>x.id));
 const hq={roleCode:'academy_director',permissions:['executive:view','governance:audit','ai:advisory'],isPrivileged:true,isHeadquarters:true,mfaVerified:true} as SessionPayload;
 const student={roleCode:'student',permissions:['learning:view'],isPrivileged:false} as SessionPayload;
 const audit={roleCode:'internal_auditor',permissions:['governance:audit'],isPrivileged:false,isHeadquarters:true,mfaVerified:true} as SessionPayload;
 expect(ids('headquarters',hq)).toEqual(expect.arrayContaining(['M02-01','M34-09']));
 expect(ids('headquarters',{...hq,permissions:['executive:view','governance:audit']})).not.toContain('M34-09');
 expect(ids('headquarters',{...hq,mfaVerified:false})).not.toContain('M34-09');
 expect(ids('headquarters',{...hq,isHeadquarters:false})).not.toContain('M34-09');
 expect(ids('student_learning',student)).toContain('M20-02');
 expect(ids('student_learning',{...student,permissions:[]})).not.toContain('M20-02');
 expect(ids('governance_admin',audit)).toContain('M33-11');
 expect(ids('governance_admin',{...audit,mfaVerified:false})).not.toContain('M33-11');
 expect(ids('governance_admin',{...audit,roleCode:'system_operator'})).not.toContain('M33-11');
});

it('requires both finance read and posting permissions for payment verification',()=>{const portal=ENTERPRISE_PORTALS.find(p=>p.key==='finance_settlement')!;const session={roleCode:'national_finance_staff',permissions:['finance:view','finance:post'],isPrivileged:false} as SessionPayload;const ids=(s:SessionPayload)=>modulesForPortal(portal,s).flatMap(m=>m.submenus.map(x=>x.id));expect(ids(session)).toContain('M25-05');expect(ids({...session,permissions:['finance:view']})).not.toContain('M25-05');expect(ids({...session,permissions:['finance:post']})).not.toContain('M25-05');expect(ids({...session,isPrivileged:true,mfaVerified:false})).not.toContain('M25-05');});

it('exposes read-only financial period and recognition status only with finance view',()=>{const portal=ENTERPRISE_PORTALS.find(p=>p.key==='finance_settlement')!;const session={roleCode:'national_finance_staff',permissions:['finance:view'],isPrivileged:false} as SessionPayload;const ids=(s:SessionPayload)=>modulesForPortal(portal,s).flatMap(m=>m.submenus.map(x=>x.id));expect(ids(session)).toEqual(expect.arrayContaining(['M28-09','M28-12']));expect(ids({...session,permissions:[]})).not.toContain('M28-09');expect(ids({...session,permissions:[]})).not.toContain('M28-12');expect(ids({...session,isPrivileged:true,mfaVerified:false})).not.toContain('M28-12');});

it('restricts outstanding and aging receivable reports to finance view',()=>{const p=ENTERPRISE_PORTALS.find(p=>p.key==='finance_settlement')!;const s={roleCode:'national_finance_staff',permissions:['finance:view'],isPrivileged:false} as SessionPayload;const ids=(x:SessionPayload)=>modulesForPortal(p,x).flatMap(m=>m.submenus.map(y=>y.id));expect(ids(s)).toEqual(expect.arrayContaining(['M25-07','M25-09']));expect(ids({...s,permissions:[]})).toEqual([]);expect(ids({...s,isPrivileged:true,mfaVerified:false})).toEqual([]);});

it('gates payment evidence and billing history navigation by finance view',()=>{const p=ENTERPRISE_PORTALS.find(p=>p.key==='finance_settlement')!;const s={roleCode:'national_finance_staff',permissions:['finance:view'],isPrivileged:false} as SessionPayload;const ids=(x:SessionPayload)=>modulesForPortal(p,x).flatMap(m=>m.submenus.map(y=>y.id));expect(ids(s)).toEqual(expect.arrayContaining(['M25-12','M25-13']));expect(ids({...s,permissions:[]})).toEqual([]);expect(ids({...s,isPrivileged:true,mfaVerified:false})).toEqual([]);});

it('restricts class cost and budget monitoring navigation to authorized finance users',()=>{const p=ENTERPRISE_PORTALS.find(p=>p.key==='finance_settlement')!;const s={roleCode:'national_finance_staff',permissions:['finance:view'],isPrivileged:false} as SessionPayload;const ids=(x:SessionPayload)=>modulesForPortal(p,x).flatMap(m=>m.submenus.map(y=>y.id));expect(ids(s)).toEqual(expect.arrayContaining(["M26-05","M26-06","M26-07","M26-08","M26-09","M26-12","M26-13"]));expect(ids({...s,permissions:[]})).toEqual([]);expect(ids({...s,isPrivileged:true,mfaVerified:false})).toEqual([]);});
