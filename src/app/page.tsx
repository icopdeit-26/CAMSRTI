import Link from 'next/link';
import Image from 'next/image';
import { Shield, Terminal, Lock, Building2, Award, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, MapPin } from 'lucide-react';
import { getDb } from '@/db/client';
import { programs } from '@/db/schema';
import { and, eq, isNotNull } from 'drizzle-orm';
import { formatIDR } from '@/lib/money';
import { AcademyHeader, academyNavigation } from '@/components/AcademyHeader';

export const dynamic = 'force-dynamic';

const tracks = [
  { code: 'OF', title: 'Offensive Security', subtitle: 'OF-B01 · OF-I01 · OF-A01', desc: 'Authorized ethical security assessment and practical exercises in isolated cyber ranges.', icon: Terminal, color: 'bg-[#f6e8cf] text-[#825b25]' },
  { code: 'DF', title: 'Defensive Security', subtitle: 'DF-B01 · DF-I01 · DF-A01', desc: 'SOC operations, monitoring, incident response and digital forensics.', icon: Shield, color: 'bg-[#e2ebee] text-[#25526e]' },
  { code: 'GV', title: 'IT Governance & Assurance', subtitle: 'GV-B01 · GV-I01 · GV-A01', desc: 'IT governance, risk management, ISO/IEC 27001, internal audit and regulatory compliance.', icon: Lock, color: 'bg-[#e7e9df] text-[#49634e]' },
];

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
  const foundation = programList.find(p => p.code === 'CF-001');

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f6f2] text-[#17334c]">
      <AcademyHeader />
      <main id="main-content">
        <section className="academy-wrap grid items-center gap-9 py-9 sm:py-16 lg:grid-cols-[.91fr_1.09fr] lg:gap-14 lg:py-[4.25rem]">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#956525]">RTI Institute · Cybersecurity Education</p>
            <h1 className="academy-editorial mt-5 text-[clamp(2.65rem,5vw,4.85rem)]">Build real skills.<br className="hidden sm:block" /> <span className="text-[#865d26]">Secure the future.</span></h1>
            <p className="mt-6 max-w-lg text-base leading-[1.8] text-[#52616c] sm:text-lg">Grow your cybersecurity competency through structured academic pathways, guided practice in isolated Cyber Range labs, and practitioner-led learning.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/programs" className="academy-button academy-button-primary">{programList.length > 0 ? `Explore ${programList.length} Academic Programs` : 'Explore Academic Pathways'} <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" /></Link>
              <Link href="/register" className="academy-button academy-button-outline">Request Consultation</Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-[#dedfd9] pt-5 text-xs font-medium text-[#52616c] sm:text-sm">
              <span className="inline-flex items-center gap-2"><BookOpen aria-hidden="true" className="h-5 w-5 text-[#865d26]" /> Structured curriculum</span>
              <span className="inline-flex items-center gap-2"><Shield aria-hidden="true" className="h-5 w-5 text-[#865d26]" /> Isolated practice labs</span>
            </div>
          </div>
          <figure className="relative min-w-0">
            <div className="academy-photo aspect-[5/4] bg-[#e4e2d9] sm:aspect-[16/11]">
              <Image src="/images/academy-learning.webp" alt="Illustration of Indonesian adult learners collaborating on laptops with a cybersecurity mentor" fill priority unoptimized sizes="(min-width: 1024px) 53vw, 100vw" className="object-cover object-[68%_center]" />
            </div>
            <figcaption className="mt-3 flex items-center justify-between gap-3 text-xs text-[#616c70]"><span>Illustrative learning environment</span><span className="hidden sm:inline">RTI CyberAcademy</span></figcaption>
          </figure>
        </section>
        {!data && <p role="status" className="academy-wrap pb-4 text-sm text-slate-700">Live catalog information is temporarily unavailable. Please try again later.</p>}

        <section aria-labelledby="next-academy-heading" className="academy-wrap pb-12 sm:pb-16">
          <div className="relative overflow-hidden rounded-[2rem] bg-[#e9e3d4] text-[#17334c] lg:grid lg:grid-cols-[1fr_.76fr] lg:rounded-[3rem]">
            <div className="relative z-10 px-6 py-9 sm:p-10 lg:p-12">
              <p className="text-sm font-semibold text-[#865d26]">RTI Institute × UAD TC · Yogyakarta</p>
              <h2 id="next-academy-heading" className="academy-editorial mt-4 text-[clamp(2rem,4vw,3.45rem)]">NeXT Cybersecurity<br className="hidden sm:block" /> Academy – Basic 1</h2>
              <p className="mt-4 max-w-xl leading-relaxed text-[#495b64]">Mulai langkah pertama Anda dalam keamanan siber. Rencana kelas Februari 2027. Pendaftaran awal dibuka sekarang dengan kuota terbatas; tanggal pasti dan biaya akan dikonfirmasi penyelenggara.</p>
              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-[#344e60]"><span className="inline-flex items-center gap-2"><CalendarDays aria-hidden="true" className="h-4 w-4 text-[#865d26]"/> Rencana Februari 2027</span><span className="inline-flex items-center gap-2"><MapPin aria-hidden="true" className="h-4 w-4 text-[#865d26]"/> Jogja · Hybrid</span></div>
              <div className="mt-7 flex flex-wrap items-center gap-4"><Link href="/next-academy/register" className="academy-button academy-button-primary">Daftar NeXT sekarang <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link><a href="https://rtiinstitute.id/next-academy" className="academy-link text-sm underline">Informasi program RTI Institute</a></div>
            </div>
            <div className="relative min-h-48 overflow-hidden lg:min-h-full lg:rounded-l-[5rem]">
              <Image src="/images/academy-detail.webp" alt="Illustration of a notebook and laptop used during a practical course" fill unoptimized sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover object-center" />
            </div>
          </div>
        </section>

        <section aria-labelledby="programs-heading" className="border-y border-[#dedfd9] bg-white">
          <div className="academy-wrap academy-section">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <p className="text-sm font-semibold text-[#865d26]">Your learning pathways</p>
                <h2 id="programs-heading" className="academy-editorial mt-3 text-4xl sm:text-5xl">Our Academic Programs</h2>
                <p className="mt-4 max-w-2xl leading-relaxed text-[#52616c]">Three specialization tracks, built on CF-001 with Basic, Intermediate and Advanced competency levels.</p>
              </div>
              <Link href="/programs" className="academy-link inline-flex min-h-11 shrink-0 items-center gap-2 self-start text-sm underline md:self-end">View catalog & tuition <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
            </div>
            <div className="mt-10 grid divide-y divide-[#dedfd9] md:grid-cols-3 md:divide-x md:divide-y-0">
              {tracks.map(({ code, title, subtitle, desc, icon: Icon, color }) => (
                <article key={code} className="flex flex-col py-7 first:pt-0 md:px-7 md:py-1 md:first:pl-0 md:first:pt-1 md:last:pr-0">
                  <span className={'flex h-14 w-14 items-center justify-center rounded-[1.25rem] ' + color}><Icon aria-hidden="true" className="h-7 w-7" /></span>
                  <h3 className="mt-5 text-xl font-semibold tracking-tight">{title}</h3>
                  <p className="mt-2 text-xs font-medium text-[#6a757a]">{subtitle}</p>
                  <p className="mt-4 flex-1 leading-relaxed text-[#52616c]">{desc}</p>
                  <Link href="/programs" className="academy-link mt-5 inline-flex min-h-11 items-center gap-2 self-start text-sm" aria-label={'Explore ' + title}>Explore programs <ArrowUpRight aria-hidden="true" className="h-4 w-4" /></Link>
                </article>
              ))}
            </div>
            {data && <p role="status" className="mt-9 border-t border-[#dedfd9] pt-5 text-sm text-[#52616c]">{programList.length > 0 ? <><strong className="text-[#17334c]">{programList.length}</strong> published programs. Browse the current catalog for details.</> : 'No approved programs are currently published. Contact RTI Institute for upcoming offerings.'}</p>}
          </div>
        </section>

        <section aria-label="Academy information" className="academy-wrap academy-section">
          <div className="grid gap-8 lg:grid-cols-[.85fr_1.15fr] lg:gap-16">
            <div>
              <h2 className="academy-editorial text-4xl sm:text-5xl">Find the support you need.</h2>
              <p className="mt-4 max-w-sm leading-relaxed text-[#52616c]">From selecting a pathway to verifying your certificate, CAMS connects you with the appropriate academy services.</p>
            </div>
            <div className="divide-y divide-[#dedfd9]">
              <div className="flex gap-4 pb-5"><Building2 aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-[#865d26]" /><div className="flex-1"><h3 className="font-semibold">Regional Partner Network</h3><p className="mt-1 text-sm leading-relaxed text-[#52616c]">Contact RTI Institute for confirmed regional campus information.</p><Link href="/register" className="academy-link mt-3 inline-block text-sm underline">Contact the academy</Link></div></div>
              <div className="flex gap-4 py-5"><Award aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-[#865d26]" /><div className="flex-1"><h3 className="font-semibold">Certificate Verification</h3><p className="mt-1 text-sm leading-relaxed text-[#52616c]">Verify internal RTI certificates and Competency Passports.</p><Link href="/verify" className="academy-link mt-3 inline-block text-sm underline">Verify now</Link></div></div>
              <div className="flex gap-4 pt-5"><Shield aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-[#865d26]" /><div className="flex-1"><h3 className="font-semibold">Featured Program Tuition</h3><p className="mt-1 text-sm leading-relaxed text-[#52616c]">{foundation ? formatIDR(foundation.tuitionFee) : 'Contact RTI Institute for current tuition information.'}</p></div></div>
            </div>
          </div>
        </section>
      </main>
      <footer className="mt-auto bg-[#17334c] py-9 text-white">
        <div className="academy-wrap flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <p className="text-sm">© {new Date().getFullYear()} RTI Institute — RTI CyberAcademy</p>
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 gap-y-3 text-sm text-[#dde6eb]">{academyNavigation.map(item => <Link key={item.href} href={item.href} className="hover:underline">{item.label}</Link>)}<Link href="/login" className="hover:underline">Enterprise Portals</Link></nav>
        </div>
      </footer>
    </div>
  );
}
