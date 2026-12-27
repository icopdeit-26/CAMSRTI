/** A scoped release that is invisible under RLS is not a shared module. */
export function canAccessReleasedModule(module:{moduleCode:string;programId:string},release:{cohortId:string}|undefined,owned:readonly {cohortId:string;programId:string}[]):boolean{
 if(!release)return !module.moduleCode.startsWith('REL-')&&owned.some(e=>e.programId===module.programId);
 return owned.some(e=>e.cohortId===release.cohortId&&e.programId===module.programId);
}
