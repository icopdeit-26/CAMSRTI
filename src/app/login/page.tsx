'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Lock, AlertCircle, KeyRound } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <div className="min-h-screen bg-[#111827] flex flex-col justify-center items-center px-6 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-3 text-white">
            <div className="h-10 w-10 rounded-xl bg-[#2B124C] border border-[#7047EB] flex items-center justify-center text-[#F2A640] font-bold">
              RTI
            </div>
            <span className="font-bold text-xl">RTI CyberAcademy</span>
          </Link>
          <p className="text-xs text-slate-400 mt-2">
            Centralized Multi-Tenant & Role-Based Enterprise Portal Sign In
          </p>
        </div>

        <div className="rounded-2xl bg-white p-8 shadow-xl space-y-5">
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex gap-2 items-start">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Enterprise Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => {setEmail(e.target.value);setMemberships([]);setMembership('');setTotpCode('');setNeedsMfa(false);}}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#111827]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#111827]"
              />
            </div>

            {needsMfa && (
              <div>
                <label className="block text-xs font-semibold text-[#2B124C] mb-1 flex items-center gap-1">
                  <KeyRound className="h-3.5 w-3.5" /> TOTP MFA Code
                </label>
                <input
                  type="text"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="6-digit authenticator code"
                  className="w-full rounded-lg border border-[#7047EB] px-3 py-2 text-sm text-[#111827]"
                />
              </div>
            )}

            {memberships.length>0&&<label className="block text-xs font-semibold">Tenant and role<select required value={membership} onChange={e=>setMembership(e.target.value)} className="block w-full rounded-lg border p-2"><option value="">Select membership</option>{memberships.map(m=><option key={m.tenantId+':'+m.roleId} value={m.tenantId+':'+m.roleId}>{m.tenantName} — {m.roleName}</option>)}</select></label>}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#2B124C] py-2.5 text-sm font-semibold text-white hover:bg-[#3d1b6b] disabled:opacity-50"
            >
              <Lock className="h-4 w-4 text-[#F2A640]" />
              {loading ? 'Authenticating...' : 'Sign In to RTI CAMS'}
            </button>
          </form>

        </div>
      </div>
    </div>
  );
}
