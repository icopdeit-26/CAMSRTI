// Run on Hostinger cron every minute; use dedicated token in process environment.
const origin=process.env.CAMS_SCHEDULER_ORIGIN,token=process.env.RTICORE_SCHEDULER_TOKEN;
if(!origin||!token||token.length<32)throw new Error('Scheduler origin and token required');
const url=new URL(origin);
if(process.env.CAMS_HOSTING_PROFILE==='hostinger-business' && url.origin!=='https://cams.rtiinstitute.id')throw new Error('Scheduler origin mismatch');
if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Invalid scheduler origin');
const res=await fetch(new URL('/api/v1/integrations/rticore/scheduler',url),{method:'POST',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(55000)});
if(!res.ok)throw new Error('Scheduler HTTP '+res.status);
const body=await res.json();if(!body.ok)throw new Error('Scheduler rejected');
console.log(JSON.stringify({selected:body.data.selected,results:body.data.results.map(r=>({action:r.action,status:r.status}))}));
