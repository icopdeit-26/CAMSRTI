import {describe,it,expect,vi,afterEach} from 'vitest';
import {mediaDigest,saveScannedMedia,readMedia} from '../src/lib/learning/media';
import {renderTranscriptPdf} from '../src/lib/learning/pdf';
import {boundedBody,serviceConfig} from '../src/lib/learning/external-service';
const bytes=Buffer.from('%PDF-1.7 test');
const key='11111111-2222-3333-4444-555555555555';
function configure(){vi.stubEnv('CAMS_HOSTING_PROFILE','hostinger-business');for(const name of ['LMS_EXTERNAL_SCAN','LMS_PRIVATE_STORAGE','LMS_PDF_RENDER']){vi.stubEnv(name+'_URL','https://'+name.toLowerCase().replaceAll('_','-')+'.example.invalid/api');vi.stubEnv(name+'_TOKEN','x'.repeat(32));}vi.stubEnv('APP_URL','https://cams.rtiinstitute.id');}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe('managed private services',()=>{
 it('rejects unsafe endpoints and oversize responses',async()=>{expect(()=>serviceConfig('http://example.invalid','x'.repeat(32))).toThrow();await expect(boundedBody(new Response('abcdef'),3)).rejects.toThrow();});
 it('never stores unverified or infected bytes',async()=>{configure();const f=vi.fn().mockResolvedValue(new Response(JSON.stringify({verdict:'infected',sha256:mediaDigest(bytes)})));vi.stubGlobal('fetch',f);await expect(saveScannedMedia(key,bytes)).rejects.toThrow();expect(f).toHaveBeenCalledTimes(1);});
 it('requires matching scan digest before private create and verifies downloads',async()=>{configure();const f=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({verdict:'clean',sha256:mediaDigest(bytes)}))).mockResolvedValueOnce(new Response(null,{status:201})).mockResolvedValueOnce(new Response(new Uint8Array(bytes)));vi.stubGlobal('fetch',f);await saveScannedMedia(key,bytes);expect(f.mock.calls[1]?.[1]?.method).toBe('PUT');expect(f.mock.calls[1]?.[1]?.redirect).toBe('error');await expect(readMedia(key,mediaDigest(bytes))).resolves.toEqual(bytes);});
 it('uses managed PDF renderer, rejects incorrect response',async()=>{configure();const record={id:key,issuedAt:'2026-01-01',snapshot:{},digest:'a'.repeat(64),verificationCode:'b'.repeat(64)};vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('not a PDF',{headers:{'Content-Type':'application/pdf'}})));await expect(renderTranscriptPdf(record)).rejects.toThrow();});
});
