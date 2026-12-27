'use client';

import { useState } from 'react';
import { AcademyHeader } from '@/components/AcademyHeader';
import { ShieldCheck, Search, AlertCircle } from 'lucide-react';

interface VerifiedCert {
  certificateNumber: string;
  verificationCode: string;
  recipientName: string;
  programTitle: string;
  issuerType: string;
  issuerName: string;
  status: string;
  issuedAt: string;
  revocationReason: string | null;
}

export default function VerifyCertificatePage() {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifiedCert | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`/api/v1/graduation?verify=${encodeURIComponent(code.trim())}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? 'Certificate not found.');
      } else {
        setResult(json.data);
      }
    } catch {
      setError('Unable to reach verification service.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-[#17334c]">
      <AcademyHeader />

      <main id="main-content" className="mx-auto max-w-2xl px-5 py-12 space-y-7 sm:py-20">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#e8e2d5] text-[#865d26]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="academy-editorial mt-4 text-4xl sm:text-5xl">Public Certificate Verification</h1>
          <p className="text-sm text-slate-600">
            Verify authentic RTI Institute internal academy graduation certificates by verification code.
          </p>
        </div>

        <form onSubmit={handleVerify} className="academy-panel space-y-4 p-6 sm:p-8">
          <label htmlFor="verification-code" className="academy-label">
            Verification Code
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              id="verification-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. VER-A1B2C3D4E5F6"
              className="academy-field min-w-0 flex-1"
            />
            <button
              type="submit"
              disabled={loading}
              className="academy-button academy-button-primary disabled:opacity-50"
            >
              <Search className="h-4 w-4" />
              {loading ? 'Checking...' : 'Verify'}
            </button>
          </div>
        </form>

        {error && (
          <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-center gap-3 text-sm text-red-800">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="rounded-xl bg-white border border-emerald-200 p-6 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                Status: {result.status}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                Type: {result.issuerType === 'rti_internal' ? 'RTI Internal Certificate' : 'External Certification'}
              </span>
            </div>
            <div className="text-lg font-bold text-[#111827]">{result.recipientName}</div>
            <div className="text-sm text-slate-700">{result.programTitle}</div>
            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
              <div>
                <div className="text-slate-500">Certificate Number</div>
                <div className="font-mono font-semibold">{result.certificateNumber}</div>
              </div>
              <div>
                <div className="text-slate-500">Issuing Authority</div>
                <div className="font-semibold">{result.issuerName}</div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
