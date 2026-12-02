import {canAccessReleasedModule} from './release-scope';
type Module={id:string;moduleCode:string;programId:string;publicationStatus:string;curriculumVersion:string|null};
type Release={moduleId:string;cohortId:string};
type Enrollment={programId:string;cohortId:string;curriculumVersion:string};
/** Missing RLS-visible release must never turn a scoped release into global content. */
export function eligibleAnalyticsModules<T extends Module>(modules:readonly T[],releases:readonly Release[],enrollment:Enrollment):T[]{
 return modules.filter(m=>m.programId===enrollment.programId&&m.publicationStatus==='published'&&(!m.curriculumVersion||m.curriculumVersion===enrollment.curriculumVersion)&&canAccessReleasedModule(m,releases.find(r=>r.moduleId===m.id),[enrollment]));
}
