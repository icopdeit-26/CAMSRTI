import Link from 'next/link';
import Image from 'next/image';
import { Shield, Terminal, Lock, Building2, Award, ArrowRight, CheckCircle2 } from 'lucide-react';
import { getDb } from '@/db/client';
import { programs } from '@/db/schema';
import { and, eq, isNotNull } from 'drizzle-orm';
import { formatIDR } from '@/lib/money';

export const dynamic = 'force-dynamic';

const navigation = [
  { href: '/programs', label: 'Programs & Pathways' },
  { href: '/register', label: 'Register & Consult' },
  { href: '/verify', label: 'Verify Certificate' },
  { href: '/login', label: 'Enterprise Portals' },
];

const tracks = [
  { code: 'OF', title: 'Offensive Security', subtitle: 'OF-B01 · OF-I01 · OF-A01', desc: 'Authorized ethical hacking, penetration testing and red team exercises in isolated cyber ranges.', icon: Terminal, color: 'bg-amber-50 text-amber-900', border: 'border-amber-100' },
  { code: 'DF', title: 'Defensive Security', subtitle: 'DF-B01 · DF-I01 · DF-A01', desc: 'SOC operations, SIEM correlation, threat hunting, incident response and digital forensics.', icon: Shield, color: 'bg-blue-50 text-blue-800', border: 'border-blue-100' },
  { code: 'GV', title: 'IT Governance & Assurance', subtitle: 'GV-B01 · GV-I01 · GV-A01', desc: 'IT governance, risk management, ISO/IEC 27001, internal audit and regulatory compliance.', icon: Lock, color: 'bg-slate-100 text-slate-800', border: 'border-slate-200' },
];

const benefits = [
  { icon: Award, title: 'Structured curriculum', description: 'Basic to advanced pathways' },
  { icon: Shield, title: 'Isolated Cyber Range', description: 'Hands-on lab practice' },
  { icon: Building2, title: 'Practitioner faculty', description: 'Professional learning' },
];

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-600';
const goldButton = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#FFBD43] px-5 py-3 text-sm font-bold text-[#101D33] transition-colors hover:bg-[#FFD078] ' + focus;

function CyberVisual() {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-md overflow-hidden rounded-3xl border border-white/10 bg-[#142946] p-5 sm:p-8">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,#254d72_0%,transparent_65%)]" />
      <svg viewBox="0 0 420 236" className="relative w-full" fill="none">
        <rect x="63" y="16" width="294" height="176" rx="13" fill="#09172A" stroke="#6685A6" strokeWidth="2" />
        <rect x="75" y="28" width="270" height="152" rx="6" fill="#112B48" />
        <path d="M94 48h54m-54 12h35m-35 12h45m-45 68h55m-55 12h38M273 48h52m-42 12h42m-52 12h52m-46 68h46m-36 12h36" stroke="#6084A6" strokeWidth="3" strokeLinecap="round" opacity=".7" />
        <circle cx="210" cy="104" r="57" stroke="#335E86" strokeDasharray="4 6" />
        <path d="M210 50l43 17v33c0 27-18 44-43 56-25-12-43-29-43-56V67l43-17z" fill="#183E5C" stroke="#FFBD43" strokeWidth="3" />
        <rect x="193" y="94" width="34" height="29" rx="5" fill="#FFBD43" />
        <path d="M199 94v-8a11 11 0 0122 0v8" stroke="#FFBD43" strokeWidth="4" />
        <path d="M210 105v8" stroke="#10243C" strokeWidth="4" strokeLinecap="round" />
        <path d="M63 192h294l39 23H24l39-23z" fill="#849AB2" />
        <path d="M24 215h372v5a5 5 0 01-5 5H29a5 5 0 01-5-5v-5z" fill="#435E7B" />
        <path d="M180 199h60l7 7h-74l7-7z" fill="#435E7B" />
      </svg>
      <div className="relative mt-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-200">
        <CheckCircle2 className="h-4 w-4 text-[#FFBD43]" /> Practical cybersecurity learning
      </div>
    </div>
  );
}

export default async function HomePage() {
  const data = await (async () => {
    try {
      const db = getDb();
      const programList = await db.select({ code: programs.code, tuitionFee: programs.tuitionFee })
        .from(programs).where(and(eq(programs.status, 'published'), isNotNull(programs.approvedAt), isNotNull(programs.approvedBy)));
      return { programList };
    } catch {
      console.error('[home] Public catalog unavailable; check database configuration and migrations.');
      return null;
    }
  })();
  const programList = data?.programList ?? [];
  const foundation = programList.find((p) => p.code === 'CF-001');

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#101D33]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
          <Link href="/" className={'flex min-w-0 shrink-0 items-center gap-2 rounded-lg ' + focus} aria-label="RTI Institute CyberAcademy home">
            <Image src="/rti-institute-logo.webp" alt="" width={64} height={78} className="h-9 w-auto sm:h-11" unoptimized />
            <div className="leading-tight">
              <div className="whitespace-nowrap text-[11px] font-extrabold tracking-tight sm:text-base"><span className="text-[#A84C08]">RTI</span>INSTITUTE</div>
              <div className="whitespace-nowrap text-[10px] font-medium text-slate-600 sm:text-xs">RTI CyberAcademy</div>
            </div>
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-5 text-sm font-medium text-slate-700 xl:flex">
            {navigation.map((item) => <Link key={item.href} href={item.href} className={'rounded hover:text-amber-800 ' + focus}>{item.label}</Link>)}
          </nav>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <Link href="/login" className={'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 px-2 text-xs font-semibold hover:bg-slate-50 sm:px-4 sm:text-sm ' + focus}>
              <span className="hidden sm:inline">Portal&nbsp;</span>Sign In
            </Link>
            <Link href="/register" className={'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg bg-[#FFBD43] px-2 text-xs font-bold hover:bg-[#FFD078] sm:px-4 sm:text-sm ' + focus}>
              Apply<span className="hidden sm:inline">&nbsp;Now</span>
            </Link>
            <details className="relative xl:hidden">
              <summary aria-label="Open navigation menu" className={'flex h-11 w-9 cursor-pointer list-none items-center justify-center rounded-lg text-[#101D33] hover:bg-slate-100 [&::-webkit-details-marker]:hidden ' + focus}>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
              </summary>
              <nav aria-label="Mobile navigation" className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                {navigation.map((item) => <Link key={item.href} href={item.href} className={'flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-slate-100 ' + focus}>{item.label}</Link>)}
              </nav>
            </details>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section className="bg-gradient-to-br from-[#0B172B] via-[#122744] to-[#10213A] text-white">
          <div className="mx-auto max-w-7xl px-5 pb-8 pt-10 sm:px-8 sm:pt-16 lg:pt-20">
            <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
              <div className="min-w-0">
                <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#FFBD43]/40 px-3 py-2 text-[11px] font-semibold leading-snug text-[#FFD078] sm:text-xs">
                  <Award aria-hidden="true" className="h-4 w-4 shrink-0" /> National Cybersecurity Profession School · Regional Network
                </p>
                <h1 className="mt-5 text-[clamp(1.875rem,7.4vw,3.75rem)] font-bold leading-[1.12] tracking-tight">
                  Build Verified <span className="text-[#FFBD43]">Cybersecurity</span> Competency Across Indonesia.
                </h1>
                <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base lg:text-lg">
                  Develop real-world skills in Offensive Security, Defensive Security and IT Governance through structured learning, isolated Cyber Range labs, practitioner faculty and Competency Passports.
                </p>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <Link href="/programs" className={goldButton}>
                    Explore {programList.length > 0 ? programList.length + ' ' : ''}Academic Programs <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
                  </Link>
                  <Link href="/register" className={'inline-flex min-h-12 items-center justify-center rounded-xl border border-white/40 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 ' + focus}>Request Consultation</Link>
                </div>
              </div>
              <CyberVisual />
            </div>
            <div className="mt-9 grid gap-3 border-t border-white/15 pt-6 sm:grid-cols-3 sm:gap-5">
              {benefits.map(({ icon: Icon, title, description }) => (
                <div key={title} className="flex items-center gap-3 rounded-xl bg-white/5 p-3 sm:bg-transparent sm:p-2">
                  <Icon aria-hidden="true" className="h-7 w-7 shrink-0 text-[#FFBD43]" />
                  <div><p className="text-sm font-semibold">{title}</p><p className="mt-1 text-xs text-slate-300">{description}</p></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {!data && <p role="status" className="mx-auto max-w-7xl px-5 py-4 text-sm text-slate-700">Live catalog information is temporarily unavailable. Please try again later.</p>}

        <section aria-labelledby="next-academy-heading" className="mx-auto w-full max-w-7xl px-5 pt-10 sm:px-8 sm:pt-14">
          <div className="flex flex-col gap-5 rounded-3xl bg-[#122744] p-6 text-white sm:p-9 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#FFD078]">RTI Institute × UAD TC · Yogyakarta</p>
              <h2 id="next-academy-heading" className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">NeXT Cybersecurity Academy – Basic 1</h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">Discover the planned foundational cybersecurity class in Yogyakarta. Formal registration is planned for February 2027; the class is planned for 3–25 April 2027, subject to organizer confirmation. Submit your interest directly in CAMSRTI.</p>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-3"><Link href="/next-academy/register" className={goldButton}>Daftar minat NeXT <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" /></Link><a href="https://rtiinstitute.id/next-academy" className="text-sm font-semibold text-[#FFD078] underline">Informasi program RTI Institute</a></div>
          </div>
        </section>

        <section aria-labelledby="programs-heading" className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-8 sm:py-16">
          <div className="mb-6 flex flex-col justify-between gap-3 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-800">Academic pathways</p>
              <h2 id="programs-heading" className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Our Academic Programs</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">Three specialization tracks, built on CF-001 with Basic, Intermediate and Advanced competency levels.</p>
            </div>
            <Link href="/programs" className={'inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded text-sm font-bold text-amber-900 hover:underline md:self-end ' + focus}>View catalog & tuition <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {tracks.map((track) => {
              const Icon = track.icon;
              return (
                <Link href="/programs" key={track.code} className={'group flex flex-col rounded-2xl border bg-white p-5 transition-colors hover:border-amber-500 sm:p-6 ' + track.border + ' ' + focus}>
                  <div className={'mb-4 flex h-12 w-12 items-center justify-center rounded-xl ' + track.color}><Icon aria-hidden="true" className="h-6 w-6" /></div>
                  <p className="text-xs font-semibold text-slate-600">{track.subtitle}</p>
                  <h3 className="mt-2 text-lg font-bold">{track.title}</h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{track.desc}</p>
                  <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-amber-900">Explore programs <ArrowRight aria-hidden="true" className="h-4 w-4" /></span>
                </Link>
              );
            })}
          </div>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            {data && <span><strong className="text-[#101D33]">{programList.length}</strong> published programs</span>}
            <span>12 role-based portals</span><span>35 enterprise modules</span><span>Isolated Cyber Ranges</span>
          </div>
        </section>

        <section aria-label="Academy information" className="border-t border-slate-200 bg-white py-10">
          <div className="mx-auto grid max-w-7xl gap-6 px-5 sm:px-8 md:grid-cols-3">
            <div className="flex gap-3">
              <Building2 aria-hidden="true" className="h-6 w-6 shrink-0 text-amber-800" />
              <div><h2 className="font-bold">Regional Partner Network</h2><p className="mt-1 text-sm leading-relaxed text-slate-600">Contact RTI Institute for confirmed regional campus information.</p></div>
            </div>
            <div className="flex gap-3">
              <Award aria-hidden="true" className="h-6 w-6 shrink-0 text-amber-800" />
              <div><h2 className="font-bold">Certificate Verification</h2><p className="mt-1 text-sm leading-relaxed text-slate-600">Verify internal RTI certificates and Competency Passports. <Link href="/verify" className={'rounded font-semibold text-amber-900 underline ' + focus}>Verify now</Link></p></div>
            </div>
            <div className="flex gap-3">
              <Shield aria-hidden="true" className="h-6 w-6 shrink-0 text-amber-800" />
              <div><h2 className="font-bold">Featured Program Tuition</h2><p className="mt-1 text-sm leading-relaxed text-slate-600">{foundation ? formatIDR(foundation.tuitionFee) : 'Contact RTI Institute for current tuition information.'}</p></div>
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-auto bg-[#0B172B] py-8 text-sm text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-5 sm:px-8 lg:flex-row lg:items-center">
          <p>© {new Date().getFullYear()} RTI Institute — RTI CyberAcademy</p>
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 gap-y-3 text-xs">
            {navigation.map((item) => <Link key={item.href} href={item.href} className={'rounded hover:text-white ' + focus}>{item.label}</Link>)}
          </nav>
        </div>
      </footer>
    </div>
  );
}
