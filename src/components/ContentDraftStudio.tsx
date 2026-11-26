'use client';
import { useState, useEffect } from 'react';

export function ContentDraftStudio({ programs }: { programs: Array<{ id: string; name: string }> }) {
  const [programId, setProgramId] = useState('');
  const [title, setTitle] = useState('');
  const [contentType, setContentType] = useState('lesson');
  const [contentBody, setContentBody] = useState('');
  const [drafts, setDrafts] = useState<Array<{id:string; title:string; contentType:string}>>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    fetch('/api/v1/learning/drafts').then(async r => {
      const j = await r.json();
      if (active && r.ok) setDrafts(j.data.drafts);
      else if (active) setMessage('Draft access unavailable.');
    }).catch(() => { if (active) setMessage('Unable to load drafts.'); });
    return () => { active = false; };
  }, []);
  return <section className="bg-white rounded-xl border p-5 space-y-3">
    <h3 className="font-bold">Learning Content Draft Studio</h3>
    <p className="text-sm">Drafts are private to authorized headquarters staff and are not published to students.</p>
    <form className="grid gap-2" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setMessage('');
      try {
        const res = await fetch('/api/v1/learning/drafts', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({programId,title,contentType,contentBody}) });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error?.message ?? 'Save failed.');
        setDrafts(old => [json.data, ...old]); setTitle(''); setContentBody(''); setMessage('Draft saved.');
      } catch (err) { setMessage(err instanceof Error ? err.message : 'Save failed.'); } finally { setBusy(false); }
    }}>
      <label>Program<select required value={programId} onChange={e=>setProgramId(e.target.value)} className="block border rounded p-2 w-full"><option value="">Select program</option>{programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Title<input required maxLength={220} value={title} onChange={e=>setTitle(e.target.value)} className="block border rounded p-2 w-full"/></label>
      <label>Type<select value={contentType} onChange={e=>setContentType(e.target.value)} className="block border rounded p-2 w-full"><option value="lesson">Lesson</option><option value="reading">Reading</option><option value="video">Video notes</option></select></label>
      <label>Content<textarea required maxLength={50000} value={contentBody} onChange={e=>setContentBody(e.target.value)} className="block border rounded p-2 w-full" rows={6}/></label>
      <button disabled={busy} className="bg-[#2B124C] text-white rounded p-2">{busy?'Saving...':'Save draft'}</button>
    </form>
    <p role="status">{message}</p>
    <ul>{drafts.map(d=><li key={d.id} className="border-b py-2">{d.title} · {d.contentType}</li>)}</ul>
  </section>;
}
