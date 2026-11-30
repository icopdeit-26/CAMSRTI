'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
type Device={id:string;createdAt:string;expiresAt:string;mfaVerified:boolean;userAgent:string|null;current:boolean};
export function SessionWorkspace(){
 const router=useRouter();
 const [rows,setRows]=useState<Device[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{
   const controller=new AbortController();
   fetch('/api/v1/auth/devices',{cache:'no-store',signal:controller.signal}).then(async r=>{
     const j=await r.json();if(!r.ok)throw new Error(j.error?.message??'Unable to load sessions');setRows(j.data.sessions);
   }).catch(e=>{if(!controller.signal.aborted)setError(String(e.message));}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
   return ()=>controller.abort();
 },[revision]);
 async function revoke(row:Device){
   if(!window.confirm(row.current?'Sign out this session?':'Revoke this session?'))return;
   setBusy(true);setError('');
   try{
     const r=await fetch('/api/v1/auth/devices',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId:row.id})});
     const j=await r.json();if(!r.ok)throw new Error(j.error?.message??'Unable to revoke session');
     if(row.current){router.replace('/login');router.refresh();return;}
     setLoading(true);setRevision(v=>v+1);
   }catch(e){setError(e instanceof Error?e.message:'Unable to revoke session');}finally{setBusy(false);}
 }
 return <section className="max-w-4xl rounded-xl border bg-white p-6 space-y-4">
   <h1 className="text-xl font-bold text-slate-900">Active sessions</h1>
   <p className="text-sm text-slate-600">Review or revoke your active sessions within this tenant. Browser descriptions are informational.</p>
   {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
   {loading?<p role="status">Loading sessions…</p>:rows.length===0?<p>No active sessions found.</p>:<div className="space-y-3">{rows.map(row=><article key={row.id} className="rounded-lg border p-4 flex flex-wrap justify-between items-center gap-3">
     <div className="min-w-0"><p className="font-semibold text-sm">{row.current?'Current session':'Other session'} · {row.mfaVerified?'MFA verified':'Standard'}</p><p className="text-xs break-all text-slate-600">{row.userAgent??'Unknown browser'}</p>
     <p className="text-xs text-slate-600">Created {new Date(row.createdAt).toLocaleString()} · Expires {new Date(row.expiresAt).toLocaleString()}</p></div>
     <button disabled={busy} type="button" onClick={()=>void revoke(row)} className="rounded border border-slate-300 px-3 py-2 text-sm font-semibold">{row.current?'Sign out':'Revoke'}</button>
   </article>)}</div>}
   <button disabled={busy||loading} type="button" onClick={()=>{setError('');setLoading(true);setRevision(v=>v+1);}} className="text-sm underline">Refresh</button>
 </section>;
}
