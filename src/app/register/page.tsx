'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, AlertCircle } from 'lucide-react';

export default function RegisterPage() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [leadType, setLeadType] = useState<'individual' | 'corporate'>('individual');
  const [interestedProgramCode, setInterestedProgramCode] = useState('OF-I01');
  const [submitting, setSubmitting] = useState(false);
  const [createdLead, setCreatedLead] = useState<{ leadCode: string; score: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setCreatedLead(null);
    try {
      const res = await fetch('/api/v1/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          organizationName: organizationName || undefined,
          leadType,
          interestedProgramCode,
          source: 'public_website',
          publicInquiry: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? 'Submission failed.');
      } else {
        setCreatedLead(json.data);
      }
    } catch {
      setError('Network error while submitting registration.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-6 h-16 flex items-center justify-between">
          <Link href="/" className="font-bold text-[#2B124C]">
            ← RTI CyberAcademy
          </Link>
          <Link href="/programs" className="text-sm font-semibold text-[#7047EB]">
            View Programs
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-6 py-12">
        <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-sm space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#2B124C]">
              Student Registration & Academic Consultation
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Submit your inquiry directly to the RTI CyberAcademy CRM & Admission pipeline (duplicate-protected and scored).
            </p>
          </div>

          {createdLead && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 flex gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <div className="font-bold">Registration Received — {createdLead.leadCode}</div>
                <div className="text-xs mt-1">
                  Lead score: {createdLead.score}/100. An RTI Admission Officer will contact you for placement test scheduling.
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex gap-3">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                required
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="e.g. Andi Pratama"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="andi@company.co.id"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone / WhatsApp</label>
                <input
                  required
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="+62-812-xxxx-xxxx"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Applicant Type</label>
                <select
                  value={leadType}
                  onChange={(e) => setLeadType(e.target.value as 'individual' | 'corporate')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="individual">Individual / Career Switcher</option>
                  <option value="corporate">Corporate / HR / L&D</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Program</label>
                <select
                  value={interestedProgramCode}
                  onChange={(e) => setInterestedProgramCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="CF-001">CF-001 — Common Cybersecurity Foundation</option>
                  <option value="OF-B01">OF-B01 — Ethical Hacking Fundamentals</option>
                  <option value="OF-I01">OF-I01 — Penetration Testing Specialist</option>
                  <option value="OF-A01">OF-A01 — Advanced Offensive & Red Team</option>
                  <option value="DF-B01">DF-B01 — Cyber Defense Fundamentals</option>
                  <option value="DF-I01">DF-I01 — SOC Analyst & Incident Response</option>
                  <option value="DF-A01">DF-A01 — Advanced Cyber Defense & DFIR</option>
                  <option value="GV-B01">GV-B01 — IT Governance Fundamentals</option>
                  <option value="GV-I01">GV-I01 — IT Risk, Audit & Compliance</option>
                  <option value="GV-A01">GV-A01 — Cyber Governance & Risk Management</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Organization / University (Optional)
              </label>
              <input
                type="text"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Company or campus name"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#7047EB] py-2.5 text-sm font-semibold text-white hover:bg-[#5b35d5] disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Registration Inquiry'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
