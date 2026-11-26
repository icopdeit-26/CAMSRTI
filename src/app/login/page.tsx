'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Lock, AlertCircle, KeyRound } from 'lucide-react';

const UAT_ACCOUNTS = [
  { label: 'National Finance Manager (No MFA)', email: 'finance.mgr@rtiinstitute.id', role: 'national_finance_manager' },
  { label: 'Faculty Manager (No MFA)', email: 'faculty.mgr@rtiinstitute.id', role: 'faculty_manager' },
  { label: 'National Academic Manager (No MFA)', email: 'academic.mgr@rtiinstitute.id', role: 'national_academic_manager' },
  { label: 'Lead Trainer (No MFA)', email: 'trainer.lead@rtiinstitute.id', role: 'lead_trainer' },
  { label: 'Jakarta Regional Partner Admin', email: 'partner.jkt@rtiinstitute.id', role: 'partner_administrator' },
  { label: 'Cyber Lab Administrator', email: 'lab.admin@rtiinstitute.id', role: 'lab_administrator' },
  { label: 'Student Demo', email: 'student.demo@rtiinstitute.id', role: 'student' },
  { label: 'Academy Director (MFA Required)', email: 'director@rtiinstitute.id', role: 'academy_director' },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('faculty.mgr@rtiinstitute.id');
  const [password, setPassword] = useState('RtiCyber#2026!');
  const [totpCode, setTotpCode] = useState('');
  const [needsMfa, setNeedsMfa] = useState(false);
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
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (json.error?.code === 'MFA_CODE_REQUIRED') {
          setNeedsMfa(true);
          setError('This privileged account requires a 6-digit TOTP MFA verification code.');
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
                onChange={(e) => setEmail(e.target.value)}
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

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#2B124C] py-2.5 text-sm font-semibold text-white hover:bg-[#3d1b6b] disabled:opacity-50"
            >
              <Lock className="h-4 w-4 text-[#F2A640]" />
              {loading ? 'Authenticating...' : 'Sign In to RTI CAMS'}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-200">
            <div className="text-[11px] font-semibold uppercase text-slate-500 mb-2">
              UAT / Seed Role Quick Select (Password: RtiCyber#2026!)
            </div>
            <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto">
              {UAT_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('RtiCyber#2026!');
                    setNeedsMfa(false);
                    setError(null);
                  }}
                  className="text-left px-2.5 py-1.5 rounded border border-slate-200 hover:border-[#7047EB] hover:bg-slate-50 text-xs flex justify-between items-center"
                >
                  <span className="font-medium text-slate-800">{acc.label}</span>
                  <span className="font-mono text-[10px] text-slate-500">{acc.role}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
