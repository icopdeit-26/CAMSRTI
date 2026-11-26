'use client';

import { useState } from 'react';
import Link from 'next/link';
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
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-6 h-16 flex items-center justify-between">
          <Link href="/" className="font-bold text-[#2B124C]">
            ← RTI CyberAcademy
          </Link>
          <Link href="/login" className="text-sm font-semibold text-[#7047EB]">
            Portal Sign In
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-6 py-16 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-xl bg-[#2B124C] text-[#F2A640] flex items-center justify-center">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-[#111827]">Public Certificate Verification</h1>
          <p className="text-sm text-slate-600">
            Verify authentic RTI Institute internal academy graduation certificates by verification code.
          </p>
        </div>

        <form onSubmit={handleVerify} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <label className="block text-xs font-semibold uppercase text-slate-600">
            Verification Code
          </label>
          <div className="flex gap-3">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. VER-A1B2C3D4E5F6"
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#7047EB]"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7047EB] text-white text-sm font-semibold hover:bg-[#5b35d5] disabled:opacity-50"
            >
              <Search className="h-4 w-4" />
              {loading ? 'Checking...' : 'Verify'}
            </button>
          </div>
        </form>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-center gap-3 text-sm text-red-800">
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
