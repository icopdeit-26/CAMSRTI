import {describe,it,expect} from 'vitest';
import {hashPassword,verifyPassword,generateTotpSecret,generateCurrentTotpCode,verifyTotpCode} from '@/lib/security/auth';
import {redactSensitiveData} from '@/lib/security/logger';
describe('V7 credential and log safety',()=>{
 it('rejects bcrypt truncation including multibyte input',async()=>{
   const password='a'.repeat(72);
   const hash=await hashPassword(password);
   expect(await verifyPassword(password,hash)).toBe(true);
   expect(await verifyPassword(password+'x',hash)).toBe(false);
   await expect(hashPassword('é'.repeat(37))).rejects.toThrow();
   expect(await verifyPassword('é'.repeat(37),hash)).toBe(false);
 });
 it('rejects malformed MFA input without throwing',()=>{
   const {secret}=generateTotpSecret('test@example.invalid');
   expect(verifyTotpCode(secret,generateCurrentTotpCode(secret))).toBe(true);
   expect(verifyTotpCode(secret,'12345')).toBe(false);
   expect(verifyTotpCode('invalid secret','123456')).toBe(false);
 });
 it('redacts normalized secret keys recursively',()=>{
   expect(redactSensitiveData({nested:{'mfa_code':'123456','DATABASE_URL':'example','Set-Cookie':'example','recovery-codes':['x'],safe:'visible'}}))
     .toEqual({nested:{'mfa_code':'[REDACTED]','DATABASE_URL':'[REDACTED]','Set-Cookie':'[REDACTED]','recovery-codes':'[REDACTED]',safe:'visible'}});
 });
});
