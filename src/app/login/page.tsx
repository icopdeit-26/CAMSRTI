'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { AcademyBrand } from '@/components/AcademyHeader';
import { Lock, AlertCircle, KeyRound, Eye, EyeOff, ArrowLeft } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [needsMfa, setNeedsMfa] = useState(false);
  const [memberships,setMemberships]=useState<Array<{tenantId:string;roleId:string;tenantName:string;roleName:string}>>([]);
  const [membership,setMembership]=useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          totpCode: totpCode || undefined,
          tenantId: membership.split(':')[0] || undefined,
          roleId: membership.split(':')[1] || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (json.error?.code === 'MFA_CODE_REQUIRED') {
          setNeedsMfa(true);
          setError('This privileged account requires a 6-digit TOTP MFA verification code.');
        } else if (json.error?.code === 'MEMBERSHIP_SELECTION_REQUIRED' && Array.isArray(json.memberships)) {
          setMemberships(json.memberships);setMembership('');setError('Select a tenant and role, then sign in again.');
        } else {
          setError(json.error?.message ?? 'Authentication failed.');
        }
      } else {
        router.push('/portal');
        router.refresh();
      }
    } catch {
      setError('Network error during authentication.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f6f2] px-5 py-6 text-[#17334c] sm:px-8 lg:grid lg:grid-cols-[1fr_1fr] lg:gap-8 lg:p-8">
      <div className="flex min-w-0 flex-col">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-3">
          <AcademyBrand />
          <Link href="/" className="academy-link inline-flex min-h-11 items-center gap-1 text-sm"><ArrowLeft aria-hidden="true" className="h-4 w-4"/> Back to site</Link>
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12 sm:py-16">
          <h1 className="academy-editorial text-[clamp(2.75rem,5vw,4rem)]">Welcome back.</h1>
          <p className="mt-4 leading-relaxed text-[#52616c]">Sign in to your RTI CAMS account to manage your learning and academy workspace.</p>
          <div className="mt-8 space-y-5">
            {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true"/><span>{error}</span></div>}
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="enterprise-email" className="academy-label">Enterprise Email</label>
                <input id="enterprise-email" type="email" required autoComplete="username" value={email} onChange={e=>{setEmail(e.target.value);setMemberships([]);setMembership('');setTotpCode('');setNeedsMfa(false);}} className="academy-field" />
              </div>
              <div>
                <label htmlFor="enterprise-password" className="academy-label">Password</label>
                <div className="relative">
                  <input id="enterprise-password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} className="academy-field !pr-14" />
                  <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)} className="absolute right-1 top-1 flex h-10 w-11 items-center justify-center rounded-full text-[#52616c] hover:bg-[#eef1ef]">{showPassword?<EyeOff aria-hidden="true" className="h-5 w-5"/>:<Eye aria-hidden="true" className="h-5 w-5"/>}</button>
                </div>
              </div>
              {needsMfa && <div>
                <label htmlFor="enterprise-totp" className="academy-label flex items-center gap-1"><KeyRound aria-hidden="true" className="h-4 w-4"/> TOTP MFA Code</label>
                <input id="enterprise-totp" type="text" inputMode="numeric" autoComplete="one-time-code" value={totpCode} onChange={e=>setTotpCode(e.target.value)} placeholder="6-digit authenticator code" className="academy-field" />
              </div>}
              {memberships.length>0 && <label className="academy-label">Tenant and role<select required value={membership} onChange={e=>setMembership(e.target.value)} className="academy-field mt-2"><option value="">Select membership</option>{memberships.map(m=><option key={m.tenantId+':'+m.roleId} value={m.tenantId+':'+m.roleId}>{m.tenantName} — {m.roleName}</option>)}</select></label>}
              <button type="submit" disabled={loading} className="academy-button academy-button-primary w-full disabled:opacity-50"><Lock aria-hidden="true" className="h-4 w-4 text-[#e7bc77]"/>{loading ? 'Authenticating...' : 'Sign In to RTI CAMS'}</button>
            </form>
          </div>
        </div>
      </div>
      <aside className="relative hidden min-h-[calc(100svh-4rem)] overflow-hidden rounded-[3rem] bg-[#17334c] lg:block" aria-label="Academy learning illustration">
        <Image src="/images/academy-learning.webp" alt="Illustrative cybersecurity training session" fill unoptimized sizes="50vw" className="object-cover object-[66%_center]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#10283c] via-[#10283c]/15 to-transparent"/>
        <div className="absolute inset-x-0 bottom-0 p-10 text-white"><p className="academy-editorial max-w-sm text-4xl">Learn. Practice. Progress.</p><p className="mt-3 text-sm text-white/90">RTI Institute CyberAcademy · Illustrative learning environment</p></div>
      </aside>
    </main>
  );
}
