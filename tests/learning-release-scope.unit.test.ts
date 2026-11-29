import {describe,it,expect} from 'vitest';
import {canAccessReleasedModule} from '@/lib/learning/release-scope';
describe('cohort release isolation',()=>{
 const module={moduleCode:'REL-example',programId:'p'};
 const own=[{programId:'p',cohortId:'a'}];
 it('denies invisible release even when program matches',()=>expect(canAccessReleasedModule(module,undefined,own)).toBe(false));
 it('allows only matching cohort and program',()=>{expect(canAccessReleasedModule(module,{cohortId:'a'},own)).toBe(true);expect(canAccessReleasedModule(module,{cohortId:'b'},own)).toBe(false);expect(canAccessReleasedModule({...module,programId:'q'},{cohortId:'a'},own)).toBe(false);});
 it('preserves access to shared modules only for owned programs',()=>{expect(canAccessReleasedModule({...module,moduleCode:'SHARED'},undefined,own)).toBe(true);expect(canAccessReleasedModule({...module,moduleCode:'SHARED',programId:'q'},undefined,own)).toBe(false);});
});
