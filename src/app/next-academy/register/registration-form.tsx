'use client';

import { useRef, useState, type FormEvent } from 'react';
import { NEXT_ACADEMY_PROFILES, NEXT_ACADEMY_CONSENT } from '@/lib/next-academy';

const field = 'mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-slate-700 focus:outline-2 focus:outline-offset-2 focus:outline-slate-700';
const label = 'block text-sm font-semibold text-slate-800';

export default function RegistrationForm() {
  const [status, setStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  const sending = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = { name: data.get('name'), email: data.get('email'), whatsapp: data.get('whatsapp'),
      organization: data.get('organization'), profile: data.get('profile'), city: data.get('city'),
      message: data.get('message'), website: data.get('website'),
      adult: data.get('adult') === 'on', pdpConsent: data.get('pdpConsent') === 'on' };
    sending.current = true;
    setStatus('pending');
    try {
      const res = await fetch('/api/v1/next-academy/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (res.status !== 202) throw new Error('Submission failed');
      const result = await res.json();
      if (result?.data?.received !== true) throw new Error('Submission failed');
      form.reset();
      setStatus('success');
    } catch { setStatus('error'); } finally { sending.current = false; }
  }

  if (status === 'success') return (
    <div role="status" className="rounded-2xl bg-emerald-50 p-5 text-emerald-950">
      <p className="text-lg font-bold">Minat Anda telah diterima.</p>
      <p className="mt-2 text-sm leading-relaxed">Terima kasih. Tim RTI Institute akan menindaklanjuti informasi program dan pendaftaran resmi. Anda belum terdaftar sebagai peserta terkonfirmasi.</p>
      <a className="mt-4 inline-block font-semibold underline" href="https://rtiinstitute.id/next-academy">Kembali ke informasi program</a>
    </div>
  );
  return (
    <form method="post" action="/api/v1/next-academy/register" onSubmit={submit} className="space-y-4">
      <label className={label}>Nama lengkap *<input name="name" autoComplete="name" required minLength={2} maxLength={120} className={field} /></label>
      <label className={label}>Email *<input name="email" type="email" autoComplete="email" required maxLength={180} className={field} /></label>
      <label className={label}>Nomor WhatsApp (opsional)<input name="whatsapp" type="tel" autoComplete="tel" maxLength={40} className={field} /></label>
      <label className={label}>Institusi/perusahaan (opsional)<input name="organization" autoComplete="organization" maxLength={160} className={field} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>Profil *<select name="profile" required defaultValue="" className={field}><option value="" disabled>Pilih profil</option>{NEXT_ACADEMY_PROFILES.map(p => <option key={p}>{p}</option>)}</select></label>
        <label className={label}>Kota domisili *<input name="city" autoComplete="address-level2" required minLength={2} maxLength={100} className={field} /></label>
      </div>
      <label className={label}>Tujuan belajar (opsional)<textarea name="message" maxLength={500} rows={3} className={field} /></label>
      <div hidden aria-hidden="true"><label>Situs web<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <label className="flex items-start gap-3 text-sm"><input name="adult" type="checkbox" required className="mt-1 size-5 shrink-0 accent-[#122744]" />Saya berusia 18 tahun atau lebih. *</label>
      <label className="flex items-start gap-3 text-sm"><input name="pdpConsent" type="checkbox" required className="mt-1 size-5 shrink-0 accent-[#122744]" /><span>{NEXT_ACADEMY_CONSENT} *</span></label>
      <p className="text-xs leading-relaxed text-slate-600">Baca <a className="font-semibold underline" href="https://rtiinstitute.id/privasi">Kebijakan Privasi RTI Institute</a>. Jangan cantumkan NIK, kata sandi, atau data sensitif dalam formulir.</p>
      {status === 'error' && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">Pra-pendaftaran belum berhasil. Periksa data Anda dan coba lagi.</p>}
      <button disabled={status === 'pending'} type="submit" className="min-h-12 w-full rounded-full bg-[#122744] px-5 py-3 font-bold text-white hover:bg-[#203d64] focus:outline-2 focus:outline-offset-2 focus:outline-[#122744] disabled:opacity-60">{status === 'pending' ? 'Mengirim…' : 'Kirim minat pendaftaran'}</button>
    </form>
  );
}
