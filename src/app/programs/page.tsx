import Link from 'next/link';
import { AcademyHeader } from '@/components/AcademyHeader';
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
      console.error('[programs] Public catalog unavailable; check database configuration and migrations.');
      return null;
    }
  })();
  const { progList, specList, levelList } = catalog ?? { progList: [], specList: [], levelList: [] };

  const specById = new Map(specList.map((s) => [s.id, s]));
  const levelById = new Map(levelList.map((l) => [l.id, l]));

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-[#17334c]">
      <AcademyHeader />

      <main id="main-content" className="academy-wrap academy-section space-y-10">
        <div>
          <h1 className="academy-editorial max-w-3xl text-4xl sm:text-5xl">
            Academic Programs & Learning Pathways
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-[#52616c]">
            Configurable, version-controlled cybersecurity curriculum across Common Foundation,
            Offensive Security, Defensive Security, and IT Governance tracks.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {progList.map((p) => {
            const spec = specById.get(p.specializationId);
            const lvl = levelById.get(p.competencyLevelId);
            const totalHours = p.theoryHours + p.practicalHours + p.assessmentHours;
            return (
              <div
                key={p.id}
                className="academy-panel flex min-w-0 flex-col justify-between p-6 sm:p-8"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#865d26]">
                      {p.code}
                    </span>
                    <span className="text-xs font-semibold text-[#52616c]">
                      {spec?.name} · {lvl?.name}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold mt-3 text-[#111827]">{p.name}</h2>
                  <p className="text-sm text-slate-600 mt-2">{p.summary}</p>
                  <div className="mt-5 grid grid-cols-2 gap-4 border-y border-[#dedfd9] py-4 text-xs sm:grid-cols-3">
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

                <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[11px] text-slate-500">Standard Tuition</div>
                    <div className="text-lg font-bold text-[#17334c]">{formatIDR(p.tuitionFee)}</div>
                  </div>
                  <Link
                    href={`/register?program=${p.code}`}
                    className="academy-button academy-button-primary"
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
        <section className="rounded-[2rem] bg-[#e9e3d4] p-7 sm:p-10">
          <h2 className="text-lg font-bold text-[#111827]">Class Cohort Availability</h2>
          <p className="mt-2 text-sm text-slate-600">Contact RTI Institute for confirmed dates and enrollment availability.</p>
          <Link href="/register" className="academy-button academy-button-primary mt-5">Register / Consult →</Link>
        </section>
      </main>
    </div>
  );
}
