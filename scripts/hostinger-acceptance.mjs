// Read-only release verification; does not sign in or claim business UAT.
const origin=process.env.CAMS_ACCEPTANCE_ORIGIN??'https://cams.rtiinstitute.id';
const expected=process.env.CAMS_EXPECTED_SHA;
const url=new URL(origin);
if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!expected||!/^[a-f0-9]{40}$/.test(expected))throw new Error('HTTPS origin and exact expected SHA required');
const get=path=>fetch(new URL(path,url),{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
const health=await get('/api/health');if(!health.ok||(await health.json()).status!=='healthy')throw new Error('Health failed');
const ready=await get('/api/ready');if(!ready.ok)throw new Error('Readiness failed');const state=await ready.json();
if(state.ready!==true||state.commit!==expected)throw new Error('Readiness or deployment SHA mismatch');
const denied=await get('/api/v1/learning');if(denied.status!==401)throw new Error('Anonymous API denial failed');
const login=await get('/login');if(!login.ok)throw new Error('Login page failed');
console.log(JSON.stringify({origin:url.origin,commit:expected,health:'PASS',readiness:'PASS',anonymousDenial:'PASS',loginPage:'PASS',authenticatedUat:'NOT RUN'}));
