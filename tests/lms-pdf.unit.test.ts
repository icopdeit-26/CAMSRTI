import {describe,it,expect} from 'vitest';
import {verificationUrl} from '../src/lib/learning/pdf';
describe('Transcript QR URL',()=>{it('uses the configured HTTPS origin and opaque code',()=>expect(verificationUrl('a'.repeat(64),'https://academy.example.com')).toBe('https://academy.example.com/api/v1/learning/transcripts?verify='+'a'.repeat(64)));it('rejects insecure origins and invalid codes',()=>{expect(()=>verificationUrl('a'.repeat(64),'http://academy.example.com')).toThrow();expect(()=>verificationUrl('invalid','https://academy.example.com')).toThrow();});});
