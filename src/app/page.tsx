import Link from 'next/link';
import { Shield, Terminal, Lock, Building2, Award, ArrowRight, CheckCircle2 } from 'lucide-react';
import { getDb } from '@/db/client';
import { programs, regionalOffices } from '@/db/schema';
import { formatIDR } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const data = await (async () => {
    try {
      const db = getDb();
      const [programList, officeList] = await Promise.all([
        db.select().from(programs),
        db.select().from(regionalOffices),
      ]);
      return { programList, officeList };
    } catch {
      console.error('[home] Public catalog unavailable; check database configuration and migrations.');
      return null;
    }
  })();
  const programList = data?.programList ?? [];
  const officeList = data?.officeList ?? [];

  const tracks = [
    {
      code: 'OF',
      title: 'Offensive Security Track',
      subtitle: 'OF-B01 · OF-I01 · OF-A01',
      desc: 'Authorized ethical hacking, penetration testing, and red team adversary emulation in isolated cyber ranges.',
      icon: Terminal,
    },
    {
      code: 'DF',
      title: 'Defensive Security Track',
      subtitle: 'DF-B01 · DF-I01 · DF-A01',
      desc: 'Cyber defense fundamentals, SOC Analyst Tier-1/2 operations, SIEM correlation, threat hunting & DFIR.',
      icon: Shield,
    },
    {
      code: 'GV',
      title: 'IT Governance Track',
      subtitle: 'GV-B01 · GV-I01 · GV-A01',
      desc: 'Enterprise IT governance, risk management, ISO/IEC 27001, internal audit, and regulatory compliance.',
      icon: Lock,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#111827]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#2B124C] flex items-center justify-center text-[#F2A640] font-bold">
              RTI
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight text-[#111827]">RTI CyberAcademy</div>
              <div className="text-[11px] text-slate-500">by RTI Institute</div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-700">
            <Link href="/programs" className="hover:text-[#7047EB] transition-colors">
              Programs & Pathways
            </Link>
            <Link href="/register" className="hover:text-[#7047EB] transition-colors">
              Register & Consult
            </Link>
            <Link href="/verify" className="hover:text-[#7047EB] transition-colors">
              Verify Certificate
            </Link>
            <Link href="/login" className="hover:text-[#7047EB] transition-colors">
              Enterprise Portals
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 rounded-lg text-sm font-semibold text-[#2B124C] border border-slate-300 hover:bg-slate-50 transition-colors"
            >
              Portal Sign In
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#7047EB] text-white hover:bg-[#5b35d5] transition-colors"
            >
              Apply Now
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-gradient-to-br from-[#111827] via-[#2B124C] to-[#111827] text-white">
        <div className="mx-auto max-w-7xl px-6 py-20 lg:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-xs font-semibold text-[#F2A640] border border-white/15">
              National Cybersecurity Profession School · {data ? `${officeList.length} Regional Campuses` : "Regional Network"}
            </span>
            <h1 className="text-4xl lg:text-5xl font-bold tracking-tight leading-tight">
              Build Verified Cybersecurity Competency Across Indonesia.
            </h1>
            <p className="text-base lg:text-lg text-slate-300 max-w-2xl leading-relaxed">
              RTI CyberAcademy integrates structured Offensive, Defensive, and IT Governance curricula
              with isolated Cyber Range labs, practitioner faculty, and Competency Passports
              governed by RTI Institute National Headquarters.
            </p>
            <div className="flex flex-wrap gap-4 pt-2">
              <Link
                href="/programs"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#F2A640] text-[#111827] font-semibold text-sm hover:bg-[#e59830] transition-colors"
              >
                Explore {data ? programList.length : ""} Academic Programs
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-white/10 border border-white/20 text-white font-semibold text-sm hover:bg-white/15 transition-colors"
              >
                Request Consultation / Corporate Academy
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-white/5 border border-white/15 p-6 backdrop-blur space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#F2A640]">
                RTI CAMS Enterprise Ecosystem
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl bg-white/5 p-4 border border-white/10">
                  <div className="text-2xl font-bold">{data ? programList.length : "—"}</div>
                  <div className="text-xs text-slate-300 mt-1">Structured Programs</div>
                </div>
                <div className="rounded-xl bg-white/5 p-4 border border-white/10">
                  <div className="text-2xl font-bold">12</div>
                  <div className="text-xs text-slate-300 mt-1">Role-Based Portals</div>
                </div>
                <div className="rounded-xl bg-white/5 p-4 border border-white/10">
                  <div className="text-2xl font-bold">35</div>
                  <div className="text-xs text-slate-300 mt-1">Enterprise Modules</div>
                </div>
                <div className="rounded-xl bg-white/5 p-4 border border-white/10">
                  <div className="text-2xl font-bold">100%</div>
                  <div className="text-xs text-slate-300 mt-1">Isolated Cyber Ranges</div>
                </div>
              </div>
              <div className="pt-2 text-xs text-slate-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>Evidence-backed Competency Passports & QR-verified RTI Certificates</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {!data && <p role="status" className="mx-auto max-w-7xl px-6 py-4 text-sm text-slate-700">Live catalog information is temporarily unavailable. Please try again later.</p>}
      {/* 3 Specialization Tracks */}
      <section className="mx-auto max-w-7xl px-6 py-16 w-full">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#111827]">
              Three Specialization Tracks · Three Competency Levels
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Built upon the Common Cybersecurity Foundation (CF-001) with Basic, Intermediate, and Advanced progressions.
            </p>
          </div>
          <Link href="/programs" className="text-sm font-semibold text-[#7047EB] hover:underline">
            View full catalog & tuition →
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {tracks.map((track) => {
            const Icon = track.icon;
            return (
              <div
                key={track.code}
                className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm hover:border-[#7047EB] transition-colors"
              >
                <div className="h-11 w-11 rounded-lg bg-[#2B124C] text-[#F2A640] flex items-center justify-center mb-4">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="text-xs font-semibold text-[#7047EB]">{track.subtitle}</div>
                <h3 className="text-lg font-bold mt-1 text-[#111827]">{track.title}</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{track.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Regional Network & Trust Strip */}
      <section className="bg-white border-t border-slate-200 py-14">
        <div className="mx-auto max-w-7xl px-6 grid md:grid-cols-3 gap-8">
          <div className="flex gap-4">
            <Building2 className="h-6 w-6 text-[#7047EB] shrink-0" />
            <div>
              <h4 className="font-bold text-sm">Regional Partner Network</h4>
              <p className="text-xs text-slate-600 mt-1">
                {data && officeList.length ? `Operating across ${officeList.map((o) => o.city).join(', ')} with strict HQ academic governance and multi-tenant data isolation.` : 'Regional network information is temporarily unavailable.'}
              </p>
            </div>
          </div>
          <div className="flex gap-4">
            <Award className="h-6 w-6 text-[#7047EB] shrink-0" />
            <div>
              <h4 className="font-bold text-sm">Certificate Verification</h4>
              <p className="text-xs text-slate-600 mt-1">
                Employers can verify internal RTI CyberAcademy certificates and Competency Passports publicly in real time.{' '}
                <Link href="/verify" className="text-[#7047EB] font-semibold underline">
                  Verify now
                </Link>
              </p>
            </div>
          </div>
          <div className="flex gap-4">
            <Shield className="h-6 w-6 text-[#7047EB] shrink-0" />
            <div>
              <h4 className="font-bold text-sm">Featured Program Tuition</h4>
              <p className="text-xs text-slate-600 mt-1">
                {programList.find((p) => p.code === 'CF-001') ? formatIDR(programList.find((p) => p.code === 'CF-001')!.tuitionFee) : 'Contact RTI Institute for current tuition information.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-[#111827] text-slate-400 py-8 text-xs">
        <div className="mx-auto max-w-7xl px-6 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div>
            © {new Date().getFullYear()} RTI Institute — RTI CyberAcademy (RTI CAMS). Target Domain: cams.rtiinstitute.id
          </div>
          <div className="flex gap-6">
            <Link href="/programs" className="hover:text-white">
              Programs
            </Link>
            <Link href="/register" className="hover:text-white">
              Partnership & Registration
            </Link>
            <Link href="/verify" className="hover:text-white">
              Verify Certificate
            </Link>
            <Link href="/login" className="hover:text-white">
              Staff & Student Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
