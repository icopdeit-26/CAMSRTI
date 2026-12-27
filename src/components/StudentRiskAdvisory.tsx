'use client';
import {useState} from 'react';
type Advisory={recommendation:string;rationale:string[];advisoryOnly:boolean;requiresHumanApproval:boolean};
export function StudentRiskAdvisory(){
 const [result,setResult]=useState<Advisory|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <section id="student-risk-advisory" className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 scroll-mt-4">
 <h3 className="font-bold">M34 · Student Risk Advisory (Rule Based)</h3>
 <p className="text-sm text-slate-600">Enter observed attendance and assessment percentages from verified records. This is a rule-based advisory, not an external AI assessment, and does not approve or update student records.</p>
 <form className="space-y-3" onSubmit={async e=>{e.preventDefault();const fields=new FormData(e.currentTarget);setBusy(true);setResult(null);setError('');try{const r=await fetch('/api/v1/governance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'ai_advisory',topic:'student_risk',context:{attendancePct:Number(fields.get('attendance')),score:Number(fields.get('score'))}})});const j=await r.json();if(!r.ok||!j.ok)throw new Error(j.error?.message??'Advisory rejected');setResult(j.data);}catch(e){setError(e instanceof Error?e.message:'Advisory unavailable');}finally{setBusy(false);}}}>
 <label className="block text-sm">Observed attendance (%)<input className="block w-full border rounded p-2" name="attendance" type="number" min="0" max="100" step="0.01" required/></label>
 <label className="block text-sm">Observed assessment score (%)<input className="block w-full border rounded p-2" name="score" type="number" min="0" max="100" step="0.01" required/></label>
 <button type="submit" disabled={busy} className="rounded bg-slate-900 text-white px-4 py-2 disabled:opacity-50">Evaluate advisory</button></form>
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 {result&&<div role="status" className="border rounded p-3 space-y-2"><p className="font-semibold">{result.recommendation}</p><ul className="list-disc pl-5">{result.rationale.map((line,i)=><li key={i}>{line}</li>)}</ul><p className="text-xs">Human review required. No automated decision.</p></div>}
 </section>;
}
