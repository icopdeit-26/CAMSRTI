import {describe,it,expect} from 'vitest';
import {canAccessReleasedModule} from '@/lib/learning/release-scope';
describe('cohort release isolation',()=>{
 const learningModule={moduleCode:'REL-example',programId:'p'};
 const own=[{programId:'p',cohortId:'a'}];
 it('denies invisible release even when program matches',()=>expect(canAccessReleasedModule(learningModule,undefined,own)).toBe(false));
 it('allows only matching cohort and program',()=>{expect(canAccessReleasedModule(learningModule,{cohortId:'a'},own)).toBe(true);expect(canAccessReleasedModule(learningModule,{cohortId:'b'},own)).toBe(false);expect(canAccessReleasedModule({...learningModule,programId:'q'},{cohortId:'a'},own)).toBe(false);});
 it('preserves access to shared modules only for owned programs',()=>{expect(canAccessReleasedModule({...learningModule,moduleCode:'SHARED'},undefined,own)).toBe(true);expect(canAccessReleasedModule({...learningModule,moduleCode:'SHARED',programId:'q'},undefined,own)).toBe(false);});
});
