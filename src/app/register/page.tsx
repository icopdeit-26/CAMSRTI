'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { AcademyHeader } from '@/components/AcademyHeader';

export default function RegisterPage() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [leadType, setLeadType] = useState<'individual' | 'corporate'>('individual');
  const [interestedProgramCode, setInterestedProgramCode] = useState('OF-I01');
  const [submitting, setSubmitting] = useState(false);
  const [received, setReceived] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setReceived(false);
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
        setReceived(true);
      }
    } catch {
      setError('Network error while submitting registration.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-[#17334c]">
      <AcademyHeader />

      <main id="main-content" className="academy-wrap grid items-start gap-9 py-10 sm:py-16 lg:grid-cols-[.82fr_1.18fr] lg:gap-14">
        <div>
          <h1 className="academy-editorial text-[clamp(2.5rem,5vw,4.35rem)]">Student Registration &amp; Academic Consultation</h1>
          <p className="mt-5 max-w-md leading-relaxed text-[#52616c]">Tell us about your learning goals or your organization’s training needs. Our academy team will help you explore the appropriate pathway.</p>
          <div className="mt-7 border-y border-[#dedfd9] py-5">
            <p className="font-semibold">Looking for NeXT Academy in Yogyakarta?</p>
            <p className="mt-2 text-sm leading-relaxed text-[#52616c]">Use its dedicated registration form for Basic 1.</p>
            <Link href="/next-academy/register" className="academy-link mt-4 inline-flex items-center gap-2 text-sm underline">Daftar minat NeXT <ArrowRight aria-hidden="true" className="h-4 w-4"/></Link>
          </div>
        </div>
        <div className="academy-panel space-y-6 p-5 sm:p-8 lg:p-10">
          <h2 className="text-2xl font-semibold">Your inquiry</h2>

          {received && (
            <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 flex gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <div className="font-bold">Registration Received</div>
                <div className="text-xs mt-1">
                  Thank you. The academy team can use your contact information to follow up regarding the program. This is an inquiry, not a confirmed enrollment.
                </div>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex gap-3">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="full-name" className="academy-label">Full Name</label>
              <input
                required
                type="text"
                id="full-name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="academy-field"
                placeholder="e.g. Andi Pratama"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="inquiry-email" className="academy-label">Email</label>
                <input
                  required
                  type="email"
                  id="inquiry-email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="academy-field"
                  placeholder="andi@company.co.id"
                />
              </div>
              <div>
                <label htmlFor="inquiry-phone" className="academy-label">Phone / WhatsApp</label>
                <input
                  required
                  type="tel"
                  id="inquiry-phone"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="academy-field"
                  placeholder="+62-812-xxxx-xxxx"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="applicant-type" className="academy-label">Applicant Type</label>
                <select
                  id="applicant-type"
                  value={leadType}
                  onChange={(e) => setLeadType(e.target.value as 'individual' | 'corporate')}
                  className="academy-field"
                >
                  <option value="individual">Individual / Career Switcher</option>
                  <option value="corporate">Corporate / HR / L&D</option>
                </select>
              </div>
              <div>
                <label htmlFor="target-program" className="academy-label">Target Program</label>
                <select
                  id="target-program"
                  value={interestedProgramCode}
                  onChange={(e) => setInterestedProgramCode(e.target.value)}
                  className="academy-field"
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
              <label htmlFor="inquiry-organization" className="academy-label">
                Organization / University (Optional)
              </label>
              <input
                type="text"
                id="inquiry-organization"
                autoComplete="organization"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="academy-field"
                placeholder="Company or campus name"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="academy-button academy-button-primary w-full disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Registration Inquiry'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
