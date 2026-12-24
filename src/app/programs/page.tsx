import Link from 'next/link';
import { getDb } from '@/db/client';
import { programs, specializations, competencyLevels } from '@/db/schema';
import { and, eq, isNotNull } from 'drizzle-orm';
import { formatIDR } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function ProgramsPage() {
  const catalog = await (async () => {
    try {
      const db = getDb();
      const [progList, specList, levelList] = await Promise.all([
    db.select({ id: programs.id, code: programs.code, name: programs.name, summary: programs.summary,
      specializationId: programs.specializationId, competencyLevelId: programs.competencyLevelId,
      durationWeeks: programs.durationWeeks, theoryHours: programs.theoryHours, practicalHours: programs.practicalHours,
      assessmentHours: programs.assessmentHours, minAttendancePct: programs.minAttendancePct,
      minCompetencyScore: programs.minCompetencyScore, tuitionFee: programs.tuitionFee })
      .from(programs).where(and(eq(programs.status, 'published'), isNotNull(programs.approvedAt), isNotNull(programs.approvedBy))),
    db.select({ id: specializations.id, name: specializations.name }).from(specializations),
    db.select({ id: competencyLevels.id, name: competencyLevels.name }).from(competencyLevels),
      ]);
      return { progList, specList, levelList };
    } catch {
      // Do not leak database errors or present an unavailable catalog as empty.
      console.error('[programs] Public catalog unavailable; check database configuration and migrations.');
      return null;
    }
  })();
  const { progList, specList, levelList } = catalog ?? { progList: [], specList: [], levelList: [] };

  const specById = new Map(specList.map((s) => [s.id, s]));
  const levelById = new Map(levelList.map((l) => [l.id, l]));

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 h-16 flex items-center justify-between">
          <Link href="/" className="font-bold text-[#2B124C]">
            ← RTI CyberAcademy
          </Link>
          <div className="flex gap-4 text-sm font-medium">
            <Link href="/register" className="text-[#7047EB] font-semibold">
              Register / Consult
            </Link>
            <Link href="/login" className="text-slate-700">
              Portal Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-12 space-y-10">
        <div>
          <h1 className="text-3xl font-bold text-[#2B124C]">
            Academic Programs & Learning Pathways
          </h1>
          <p className="text-sm text-slate-600 mt-2 max-w-3xl">
            Configurable, version-controlled cybersecurity curriculum across Common Foundation,
            Offensive Security, Defensive Security, and IT Governance tracks.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {progList.map((p) => {
            const spec = specById.get(p.specializationId);
            const lvl = levelById.get(p.competencyLevelId);
            const totalHours = p.theoryHours + p.practicalHours + p.assessmentHours;
            return (
              <div
                key={p.id}
                className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-md bg-[#2B124C] px-2.5 py-1 text-xs font-bold text-[#F2A640]">
                      {p.code}
                    </span>
                    <span className="text-xs font-semibold text-[#7047EB] uppercase">
                      {spec?.name} · {lvl?.name}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold mt-3 text-[#111827]">{p.name}</h2>
                  <p className="text-sm text-slate-600 mt-2">{p.summary}</p>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-lg p-3 border border-slate-100">
                    <div>
                      <div className="text-slate-500">Duration</div>
                      <div className="font-semibold">{p.durationWeeks} Weeks</div>
                    </div>
                    <div>
                      <div className="text-slate-500">Total Hours</div>
                      <div className="font-semibold">
                        {totalHours}h ({p.practicalHours}h lab)
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Min Attendance / Score</div>
                      <div className="font-semibold">
                        {p.minAttendancePct}% / {p.minCompetencyScore}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-slate-500">Standard Tuition</div>
                    <div className="text-base font-bold text-[#2B124C]">{formatIDR(p.tuitionFee)}</div>
                  </div>
                  <Link
                    href={`/register?program=${p.code}`}
                    className="px-4 py-2 rounded-lg bg-[#7047EB] text-white text-xs font-semibold hover:bg-[#5b35d5]"
                  >
                    Apply for {p.code}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {catalog === null ? (
          <p role="status" className="text-sm text-slate-600">Live catalog information is temporarily unavailable. Please try again later or contact RTI Institute.</p>
        ) : progList.length === 0 ? (
          <p role="status" className="text-sm text-slate-600">No approved programs are currently published. Contact RTI Institute for upcoming offerings.</p>
        ) : null}
        <section className="rounded-xl bg-white border border-slate-200 p-6">
          <h2 className="text-lg font-bold text-[#111827]">Class Cohort Availability</h2>
          <p className="mt-2 text-sm text-slate-600">Contact RTI Institute for confirmed dates and enrollment availability.</p>
          <Link href="/register" className="mt-3 inline-block text-sm font-semibold text-[#7047EB]">Register / Consult →</Link>
        </section>
      </main>
    </div>
  );
}
