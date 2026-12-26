'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { ContentDraftStudio } from './ContentDraftStudio';
import { LearningActivityWorkspace } from './LearningActivityWorkspace';
import { LearningResourcesWorkspace } from './LearningResourcesWorkspace';
import { LearningAnalyticsWorkspace } from './LearningAnalyticsWorkspace';
import { StudentRiskAdvisory } from './StudentRiskAdvisory';
import { FinanceDockingOperations } from '@/components/FinanceDockingOperations';
import { ContentOperations, AssessmentOperations } from '@/components/AcademicOperations';
import { RefundOperations } from '@/components/RefundOperations';
import { RevenueReviewOperations } from '@/components/RevenueReviewOperations';
import { TuitionPaymentOperations } from '@/components/TuitionPaymentOperations';
import { TrainerTransactions } from '@/components/TrainerTransactions';
import { AdmissionOperations } from '@/components/AdmissionOperations';
import { CohortProposalWorkspace } from '@/components/CohortProposalWorkspace';
import { CampaignOperations, LearnerOperations } from '@/components/ModuleOperations';
import { NEXT_ACADEMY_CODE, NEXT_ACADEMY_SOURCE } from '@/lib/next-academy';
import { formatIDR } from '@/lib/money';
import { portalReadResult } from '@/lib/http/portal-read';
import type { SessionPayload } from '@/lib/security/auth';
import { AlertCircle, CheckCircle2, ShieldAlert, RefreshCw } from 'lucide-react';

interface PortalWorkspaceProps {
  portalKey: string;
  session: SessionPayload;
}

export function PortalWorkspace({ portalKey, session }: PortalWorkspaceProps) {
  const pendingAction = useRef(false);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Record<string, unknown>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Interactive form states
  const [simStudents, setSimStudents] = useState(20);
  const [simTuition, setSimTuition] = useState(16500000);
  const [simTrainerFee, setSimTrainerFee] = useState(40000000);
  const [simResult, setSimResult] = useState<Record<string, unknown> | null>(null);

  const [poolAmount, setPoolAmount] = useState(10000000);
  const [poolResult, setPoolResult] = useState<Array<{ trainerId: string; weight: string; allocatedAmount: string }> | null>(null);

  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadProgramFilter, setLeadProgramFilter] = useState<'all' | 'next'>('all');

  const [partnerCode, setPartnerCode] = useState('');
  const [partnerBrand, setPartnerBrand] = useState('');
  const [partnerCity, setPartnerCity] = useState('Bandung');

  const [labStudentId,setLabStudentId]=useState('');
  const [labCohortId,setLabCohortId]=useState('');
  const [labProvisionedToken, setLabProvisionedToken] = useState<string | null>(null);

  const getEndpoint = useCallback((key: string) => {
    if (key === 'regional_partner') return '/api/v1/partners';
    if (key === 'sales_marketing') return '/api/v1/leads';
    if (key === 'admission_student') return '/api/v1/admissions';
    if (key === 'academic_management') return '/api/v1/programs';
    if (key === 'trainer_faculty' || key === 'trainer_manager') return '/api/v1/trainers';
    if (key === 'cyber_lab_ops') return '/api/v1/cyberlab/sessions';
    if (key === 'finance_settlement') return '/api/v1/finance';
    if (key === 'career_alumni' || key === 'student_learning') return '/api/v1/graduation';
    if (key === 'governance_admin') return '/api/v1/governance';
    return '/api/v1/executive/kpis';
  }, []);

  const loadPortalData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(getEndpoint(portalKey), { cache: 'no-store' });
      const json: unknown = await res.json().catch(() => null);
      const result = portalReadResult(res.status, json);
      if (result.ok) setData(result.data);
      else { setData({}); setLoadError(result.message); }
    } catch {
      setData({});
      setLoadError('Live workspace data could not be loaded. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [getEndpoint, portalKey]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(getEndpoint(portalKey), { signal: controller.signal, cache: 'no-store' })
      .then(async (res) => portalReadResult(res.status, await res.json().catch(() => null)))
      .then(result => {
        if (controller.signal.aborted) return;
        if (result.ok) { setData(result.data); setLoadError(null); }
        else { setData({}); setLoadError(result.message); }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setData({});
        setLoadError('Live workspace data could not be loaded. Please retry.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [getEndpoint, portalKey]);

  async function postAction(url: string, body: Record<string, unknown>, onSuccess?: (d: unknown) => void) {
    if (pendingAction.current) return;
    pendingAction.current = true;
    setFeedback(null);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ type: 'err', msg: json.error?.message ?? 'Action rejected.' });
      } else {
        setFeedback({ type: 'ok', msg: 'Operation completed and recorded in audit trail.' });
        if (onSuccess) onSuccess(json.data);
        await loadPortalData();
      }
    } catch {
      setFeedback({ type: 'err', msg: 'Network error executing operation.' });
    } finally {
      pendingAction.current = false;
    }
  }

  if (loading) {
    return (
      <div className="p-8 text-sm text-slate-500 flex items-center gap-2">
        <RefreshCw className="h-4 w-4 animate-spin" /> Loading live enterprise data...
      </div>
    );
  }

  if (loadError) {
    return (
      <section className="academy-panel max-w-xl space-y-4 p-6" role="alert">
        <h2 className="text-lg font-semibold">Workspace data unavailable</h2>
        {feedback?.type === 'ok' && <p className="text-sm text-emerald-800">{feedback.msg} The updated data has not yet been reloaded.</p>}
        <p className="text-sm text-slate-600">{loadError}</p>
        <button type="button" onClick={() => void loadPortalData()} className="flex min-h-11 items-center gap-2 rounded-full bg-[#17334c] px-5 py-2 text-sm font-semibold text-white"><RefreshCw aria-hidden="true" className="h-4 w-4"/> Retry loading</button>
      </section>
    );
  }

  const businessKpis = (data.businessKpis as Record<string, string | number>) ?? {};
  const academicKpis = (data.academicKpis as Record<string, string | number>) ?? {};
  const trainerKpis = (data.trainerKpis as Record<string, string | number>) ?? {};

  return (
    <div className="space-y-6 max-w-7xl">
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-xl p-4 text-sm flex items-center gap-3 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* 1. HQ Executive Dashboard */}
      {portalKey === 'headquarters' && (
        <div className="space-y-6">
          <div id="executive" className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Regional Partners" value={String(businessKpis.totalPartners ?? 0)} sub={`${businessKpis.activeOffices ?? 0} Active Offices`} />
            <KpiCard label="Tuition Collected" value={formatIDR(businessKpis.totalCollected ?? 0)} sub={`Collection Rate ${businessKpis.collectionRatePct ?? 0}%`} />
            <KpiCard label="Class Contribution Margin" value={`${businessKpis.contributionMarginPct ?? 0}%`} sub={`Contribution ${formatIDR(businessKpis.classContribution ?? 0)}`} />
            <KpiCard label="Trainer Credits Net" value={String(trainerKpis.netTrainerCredits ?? '0.00')} sub={`Payable ${formatIDR(trainerKpis.outstandingTrainerPayable ?? 0)}`} />
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h3 className="font-bold text-sm text-[#17334c]">Academic & Lab Operations</h3>
              <dl className="mt-4 space-y-2 text-sm">
                <Row label="Active Students" value={String(academicKpis.activeStudents ?? 0)} />
                <Row label="Active Cohorts" value={String(businessKpis.activeCohorts ?? 0)} />
                <Row label="Issued RTI Certificates" value={String(academicKpis.issuedCertificates ?? 0)} />
                <Row label="Active Isolated Cyber Labs" value={String(academicKpis.activeLabSessions ?? 0)} />
              </dl>
            </div>
            {session.permissions.includes('ai:advisory') && session.permissions.includes('governance:audit') && session.isHeadquarters && session.mfaVerified && <StudentRiskAdvisory/>}
          </div>
        </div>
      )}

      {portalKey === 'headquarters' && session.permissions.includes('executive:view') && <DataTable anchor="organization-directory" title="M02 · Authorized Organization Directory (Read Only)" columns={['code','name','orgType','province','city','status']} rows={(data.organizationDirectory as Array<Record<string,unknown>>) ?? []}/>}

      {/* 2. Regional Partner Portal */}
      {portalKey === 'regional_partner' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h3 className="font-bold text-base text-[#17334c]">Regional Partners & Contracts</h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="py-2 pr-4">Code</th>
                    <th className="py-2 pr-4">Brand</th>
                    <th className="py-2 pr-4">Territory</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Scorecard</th>
                  </tr>
                </thead>
                <tbody>
                  {((data.partners as Array<Record<string, unknown>>) ?? []).map((p) => (
                    <tr key={String(p.id)} className="border-b border-slate-100">
                      <td className="py-2.5 pr-4 font-mono font-semibold">{String(p.partnerCode)}</td>
                      <td className="py-2.5 pr-4">{String(p.brandName)}</td>
                      <td className="py-2.5 pr-4">{String(p.regionalTerritory)}</td>
                      <td className="py-2.5 pr-4">{String(p.onboardingStatus)}</td>
                      <td className="py-2.5">{String(p.scorecardRating)} / 5.00</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {session.isHeadquarters && session.mfaVerified && session.permissions.includes('partner:create') && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void postAction('/api/v1/partners', {
                  partnerCode,
                  legalEntityName: `PT ${partnerBrand}`,
                  brandName: partnerBrand,
                  classifications: ['academic_delivery_partner', 'regional_representative'],
                  regionalTerritory: partnerCity,
                  regionCode: partnerCode.slice(0, 6).toUpperCase(),
                  province: 'Jawa Barat',
                  city: partnerCity,
                  contactName: 'Partner Director',
                  contactEmail: `contact@${partnerCode.toLowerCase()}.rtiacademy.id`,
                  revenueShareScheme: 'eligible_net_collection_pct',
                  revenueShareRate: 20,
                });
              }}
              className="bg-white rounded-xl border border-slate-200 p-6 space-y-4"
            >
              <h3 id="partner-registration" className="font-bold text-sm text-[#17334c]">Onboard New Regional Partner (HQ Only)</h3>
              <div className="grid md:grid-cols-3 gap-3">
                <input required value={partnerCode} onChange={(e) => setPartnerCode(e.target.value)} placeholder="Partner Code (e.g. PRT-BDG-01)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <input required value={partnerBrand} onChange={(e) => setPartnerBrand(e.target.value)} placeholder="Brand Name" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <input required value={partnerCity} onChange={(e) => setPartnerCity(e.target.value)} placeholder="City" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#28546f] text-white text-xs font-semibold">
                Activate Partner & Provision Tenant
              </button>
            </form>
          )}
        </div>
      )}

      {/* 3. Sales & Marketing Portal */}
      {portalKey === 'sales_marketing' && (
        <div className="space-y-6">
          {session.permissions.includes('crm:create') && <form
            onSubmit={(e) => {
              e.preventDefault();
              void postAction('/api/v1/leads', {
                fullName: leadName,
                email: leadEmail,
                phone: leadPhone,
                interestedProgramCode: 'OF-I01',
                source: 'sales_portal',
                campaignId: new FormData(e.currentTarget).get('campaignId') || undefined,
              });
            }}
            className="bg-white rounded-xl border border-slate-200 p-6 space-y-3"
          >
            <h3 id="lead-registration" className="font-bold text-sm text-[#17334c]">Register Lead (Duplicate Detection & Scoring)</h3>
            <div className="grid md:grid-cols-3 gap-3">
              <input required value={leadName} onChange={(e) => setLeadName(e.target.value)} placeholder="Prospect Full Name" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input required type="email" value={leadEmail} onChange={(e) => setLeadEmail(e.target.value)} placeholder="Email" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input required value={leadPhone} onChange={(e) => setLeadPhone(e.target.value)} placeholder="Phone" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <label className="block text-xs font-semibold">Attribution campaign<select name="campaignId" className="block w-full rounded-lg border p-2 mt-1"><option value="">No campaign</option>{((data.campaigns as Array<{id:string;tenantId:string;status:string;name:string;code:string}>)??[]).filter(c=>c.tenantId===session.tenantId&&c.status==='active').map(c=><option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select></label>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#28546f] text-white text-xs font-semibold">
              Register & Score Lead
            </button>
          </form>}

          <label className="block text-xs font-semibold">Filter program
            <select className="mt-1 block w-full max-w-sm rounded-lg border border-slate-300 p-2" value={leadProgramFilter} onChange={event => setLeadProgramFilter(event.target.value === 'next' ? 'next' : 'all')}>
              <option value="all">All CRM leads</option>
              <option value="next">NeXT Academy Basic 1 · Jogja 2027</option>
            </select>
          </label>
          <DataTable
            anchor="lead-pipeline" title={leadProgramFilter === 'next' ? 'NeXT Academy · Prospective Participants' : 'CRM Leads Pipeline'}
            columns={leadProgramFilter === 'next' ? ['leadCode', 'fullName', 'email', 'phone', 'organizationName', 'interestedProgramCode', 'stage'] : ['leadCode', 'fullName', 'email', 'interestedProgramCode', 'score', 'stage']}
            rows={((data.leads as Array<Record<string, unknown>>) ?? []).filter(lead => leadProgramFilter === 'all' || (lead.interestedProgramCode === NEXT_ACADEMY_CODE && lead.source === NEXT_ACADEMY_SOURCE))}
          />
          {session.permissions.includes('crm:view') && <DataTable anchor="sales-pipeline-summary" title="M07 · Sales Pipeline Summary (lead counts; not booked revenue or commission)" columns={['stage','count']} rows={(data.pipelineSummary as Array<Record<string,unknown>>) ?? []}/>}
          <CampaignOperations canCreate={session.permissions.includes('crm:create')} canReview={session.isHeadquarters&&session.mfaVerified&&session.roleCode==='academy_director'&&session.canApproveFinance&&session.permissions.includes('finance:approve')} />
        </div>
      )}

      {/* 4. Admission & Student Admin Portal */}
      {portalKey === 'admission_student' && (
        <div className="space-y-6">
          <DataTable
            anchor="admissions" title="Admission Applications"
            columns={['applicationNumber', 'applicantName', 'programCode', 'placementTestScore', 'status']}
            rows={(data.applications as Array<Record<string, unknown>>) ?? []}
          />
          {session.permissions.includes('admission:view') && <DataTable anchor="student-master" title="M10 · Student Master (Read Only)" columns={['studentNumber','fullName','academicStatus']} rows={(data.students as Array<Record<string,unknown>>) ?? []}/>}
          <AdmissionOperations applications={(data.applications as Array<Record<string, unknown>>) ?? []} programs={(data.programs as Array<Record<string, unknown>>) ?? []} cohorts={(data.cohorts as Array<Record<string, unknown>>) ?? []} permissions={session.permissions} role={session.roleCode} tenantId={session.tenantId} userId={session.sub} onChanged={loadPortalData} />
          <DataTable
            anchor="enrollments" title="Active Enrollments"
            columns={['enrollmentCode', 'netTuition', 'paymentStatus', 'status', 'attendancePct', 'finalScore']}
            rows={(data.enrollments as Array<Record<string, unknown>>) ?? []}
          />
        </div>
      )}

      {/* 5. Academic Management Portal */}
      {portalKey === 'academic_management' && (
        <div className="space-y-6">
          <DataTable
            anchor="program-catalog" title="Program Catalog (Versioned)"
            columns={['code', 'name', 'currentVersion', 'durationWeeks', 'academicCredits', 'tuitionFee']}
            rows={(data.programs as Array<Record<string, unknown>>) ?? []}
          />
          <DataTable
            anchor="cohorts" title="Active Cohorts"
            columns={['cohortCode', 'name', 'deliveryMethod', 'maxCapacity', 'approvedBudgetAmount', 'status']}
            rows={(data.cohorts as Array<Record<string, unknown>>) ?? []}
          />
          <CohortProposalWorkspace programs={(data.programs as Array<{id:string;name:string;status:string}>)??[]} cohorts={(data.cohorts as Array<{id:string;tenantId:string;name:string;status:string;isMaker?:boolean;approvalStatus?:string;requestedBudgetAmount?:string|null}>)??[]} tenantId={session.tenantId} canCreate={session.permissions.includes('cohort:create')} canReview={session.isHeadquarters&&session.mfaVerified&&session.roleCode==='academy_director'&&session.canApproveFinance&&session.permissions.includes('finance:approve')} refresh={loadPortalData}/>
          <DataTable anchor="class-schedule" title="Class Sessions" columns={['sessionNumber', 'title', 'scheduledStart', 'scheduledEnd', 'deliveryMode', 'status']} rows={(data.sessions as Array<Record<string, unknown>>) ?? []} />
          {session.permissions.includes('academic:view') && <DataTable anchor="attendance-summary" title="M13 · Recorded Attendance Summary (read only)" columns={['sessionNumber','title','status','count']} rows={(data.attendance as Array<Record<string, unknown>>) ?? []}/>}
          {session.permissions.includes('academic:configure') && ['academy_director','national_academic_manager'].includes(session.roleCode) && <><AssessmentOperations student={false} canConfigure userId={session.sub} />{session.isHeadquarters && <ContentOperations userId={session.sub} />}</>}
        </div>
      )}

      {/* 6 & 7. Trainer & Faculty Portals */}
      {(portalKey === 'trainer_faculty' || portalKey === 'trainer_manager') && (
        <div className="space-y-6">
          <DataTable
            anchor="faculty-directory" title="Faculty Directory (Sensitive Bank/NPWP Redacted for Unauthorized Roles)"
            columns={['trainerCode', 'fullName', 'grade', 'engagementType', 'bankAccountNumber', 'status']}
            rows={(data.trainers as Array<Record<string, unknown>>) ?? []}
          />
          <DataTable
            anchor="credits-ledger" title="Immutable Trainer Credits Ledger"
            columns={['entryType', 'creditCategory', 'activityQuantity', 'creditWeight', 'multiplier', 'approvedCredits']}
            rows={(data.creditLedger as Array<Record<string, unknown>>) ?? []}
          />
          <DataTable
            anchor="fee-calculations" title="Trainer Fee Calculations & Approval Workflow"
            columns={['calculationNumber', 'compensationModel', 'grossFee', 'withholdingTax', 'netPayable', 'status']}
            rows={(data.feeCalculations as Array<Record<string, unknown>>) ?? []}
          />
          <TrainerTransactions data={data} userId={session.sub} tenantId={session.tenantId} permissions={session.permissions} refresh={loadPortalData} />

          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
            <h3 id="team-pool" className="font-bold text-sm text-[#17334c]">Team Fee Pool Allocation Simulator (Zero Rounding Drift)</h3>
            <div className="flex items-center gap-3">
              <input
                type="number"
                value={poolAmount}
                onChange={(e) => setPoolAmount(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs w-48"
              />
              <button
                type="button"
                onClick={() =>
                  void postAction(
                    '/api/v1/trainers/actions',
                    {
                      action: 'allocate_team_pool',
                      approvedTeamFeePool: poolAmount,
                      members: [
                        { trainerId: 'Lead Trainer (50%)', weight: 50 },
                        { trainerId: 'Co-Trainer (30%)', weight: 30 },
                        { trainerId: 'Lab Instructor (20%)', weight: 20 },
                      ],
                    },
                    (res) => setPoolResult((res as { allocation: Array<{ trainerId: string; weight: string; allocatedAmount: string }> }).allocation)
                  )
                }
                className="px-4 py-2 rounded-lg bg-[#28546f] text-white text-xs font-semibold"
              >
                Simulate Pool Split
              </button>
            </div>
            {poolResult && (
              <div className="grid md:grid-cols-3 gap-3 pt-2">
                {poolResult.map((r) => (
                  <div key={r.trainerId} className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs">
                    <div className="font-semibold">{r.trainerId}</div>
                    <div className="text-[#17334c] font-bold mt-1">{formatIDR(r.allocatedAmount)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8. Cyber Lab Operations Portal */}
      {portalKey === 'cyber_lab_ops' && (
        <div className="space-y-6">
          {labProvisionedToken && (
            <div className="rounded-xl bg-[#17334c] text-white p-4 text-xs space-y-1">
              <div className="font-bold text-[#e7bc77]">Local reservation token (remote infrastructure unverified)</div>
              <div className="font-mono break-all">{labProvisionedToken}</div>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h3 id="lab-templates" className="font-bold text-sm text-[#17334c]">Isolated Cyber Range Templates</h3>
            <label className="block text-sm mt-3">Student
              <select value={labStudentId && labCohortId ? labStudentId+'|'+labCohortId : ''} onChange={e => { const [student,cohort] = e.target.value.split('|'); setLabStudentId(student ?? ''); setLabCohortId(cohort ?? ''); }} className="block w-full border rounded p-2">
                <option value="">Select student in your tenant</option>
                {((data.eligibleStudents as Array<{id: string; fullName: string; cohortId:string}>) ?? []).map(s => <option key={s.id+'|'+s.cohortId} value={s.id+'|'+s.cohortId}>{s.fullName} · {s.cohortId}</option>)}
              </select>
            </label>
            <p className="text-xs text-slate-600 mt-2">Control-plane reservation only; remote infrastructure is not verified.</p>
            <div className="mt-4 grid md:grid-cols-3 gap-4">
              {((data.templates as Array<Record<string, unknown>>) ?? []).map((tpl) => (
                <div key={String(tpl.id)} className="rounded-lg border border-slate-200 p-4 space-y-2">
                  <div className="font-mono text-xs font-bold text-[#28546f]">{String(tpl.templateCode)}</div>
                  <div className="font-bold text-sm">{String(tpl.name)}</div>
                  <div className="text-xs text-slate-500">Isolation: {String(tpl.isolationProfile)}</div>
                  <button
                    type="button"
                    disabled={!labStudentId || !labCohortId || !session.permissions.includes('cyberlab:provision')}
                    onClick={() =>
                      void postAction(
                        '/api/v1/cyberlab/sessions',
                        { action: 'provision', templateId: tpl.id, studentId: labStudentId, cohortId: labCohortId, durationMinutes: 60 },
                        (res) => setLabProvisionedToken((res as { ephemeralAccessToken: string }).ephemeralAccessToken)
                      )
                    }
                    className="w-full py-2 rounded-lg bg-[#17334c] text-white text-xs font-semibold hover:bg-[#3d1b6b]"
                  >
                    Create local reservation
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h3 id="lab-sessions" className="font-bold text-sm text-[#17334c] mb-3">Active & Historical Lab Sessions</h3>
            <button type="button" onClick={()=>void postAction("/api/v1/cyberlab/sessions",{action:"expire_local_sessions"})} className="mb-3 rounded border px-3 py-2 text-xs">Reconcile expired local reservations</button>
            <div className="space-y-2">
              {((data.sessions as Array<Record<string, unknown>>) ?? []).map((s) => (
                <div key={String(s.id)} className="flex items-center justify-between border border-slate-100 rounded-lg p-3 text-xs">
                  <div>
                    <span className="font-mono font-bold">{String(s.sessionCode)}</span> · {String(s.networkSegment)} ·{' '}
                    <span className="font-semibold">{String(s.status)}</span>
                  </div>
                  {s.status === 'active' && session.permissions.includes('cyberlab:shutdown') && (
                    <button
                      type="button"
                      onClick={() =>
                        void postAction('/api/v1/cyberlab/sessions', {
                          action: 'emergency_shutdown',
                          sessionId: s.id,
                          reason: 'Operator initiated emergency isolation shutdown',
                        })
                      }
                      className="px-3 py-1 rounded bg-red-600 text-white font-semibold"
                    >
                      Record local shutdown
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 9. Finance & Settlement Portal */}
      {portalKey === 'finance_settlement' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <h3 id="pricing-simulation" className="font-bold text-sm text-[#17334c]">Program Pricing & Break-Even Simulator (E11)</h3>
            <div className="grid md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Expected Students</label>
                <input type="number" value={simStudents} onChange={(e) => setSimStudents(Number(e.target.value))} className="w-full rounded border border-slate-300 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tuition / Student (IDR)</label>
                <input type="number" value={simTuition} onChange={(e) => setSimTuition(Number(e.target.value))} className="w-full rounded border border-slate-300 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Trainer Fee Pool (IDR)</label>
                <input type="number" value={simTrainerFee} onChange={(e) => setSimTrainerFee(Number(e.target.value))} className="w-full rounded border border-slate-300 px-3 py-2" />
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void postAction(
                  '/api/v1/finance',
                  {
                    action: 'simulate_pricing',
                    expectedStudents: simStudents,
                    targetTuitionPerStudent: simTuition,
                    trainerFeeTotal: simTrainerFee,
                    cyberLabCostPerStudent: 450000,
                    partnerRevenueShareRate: 0.2,
                    salesCommissionRate: 0.05,
                    contingencyRate: 0.05,
                  },
                  (res) => setSimResult(res as Record<string, unknown>)
                )
              }
              className="px-4 py-2 rounded-lg bg-[#28546f] text-white text-xs font-semibold"
            >
              Simulate Class Margin & Break-Even
            </button>
            {simResult && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 text-xs">
                <KpiCard label="Net Tuition Revenue" value={formatIDR(String(simResult.netTuitionRevenue))} />
                <KpiCard label="Total Cost w/ Contingency" value={formatIDR(String(simResult.totalCostWithContingency))} />
                <KpiCard label="Projected Margin" value={`${simResult.projectedMarginPct}%`} />
                <KpiCard label="Break-Even Students" value={String(simResult.breakEvenStudents)} />
              </div>
            )}
          </div>

          <DataTable
            anchor="invoices" title="Student Invoices (Separated Invoice vs Payment vs Revenue Recognition)"
            columns={['invoiceNumber', 'billToName', 'totalAmount', 'paidAmount', 'invoiceStatus', 'revenueRecognitionStatus']}
            rows={(data.invoices as Array<Record<string, unknown>>) ?? []}
          />
          {session.permissions.includes('finance:view') && <DataTable anchor="class-budgets" title="M26 · Approved Class Budgets (IDR; not actual expenditure)" columns={['cohortCode','name','status','approvedBudgetAmount']} rows={(data.classBudgets as Array<Record<string,unknown>>) ?? []}/>}
          {session.permissions.includes('finance:view') && session.permissions.includes('finance:post') && <TuitionPaymentOperations invoices={(data.invoices as Array<Record<string,unknown>>) ?? []} tenantId={session.tenantId} refresh={loadPortalData}/>}
          {session.permissions.includes('finance:view') && <RevenueReviewOperations data={data} tenantId={session.tenantId} userId={session.sub} role={session.roleCode} mfa={session.mfaVerified} permissions={session.permissions} refresh={loadPortalData}/>}
          <RefundOperations data={data} tenantId={session.tenantId} userId={session.sub} permissions={session.permissions} refresh={loadPortalData} />
          <DataTable
            anchor="journals" title="Balanced Subledger Journal Entries"
            columns={['journalNumber', 'periodCode', 'sourceType', 'totalDebit', 'totalCredit', 'status']}
            rows={(data.journals as Array<Record<string, unknown>>) ?? []}
          />
          <DataTable
            anchor="finance-outbox" title="RTICore Finance Integration Outbox"
            columns={['targetSystem', 'eventType', 'status', 'reconciliationStatus']}
            rows={(data.outbox as Array<Record<string, unknown>>) ?? []}
          />
          <FinanceDockingOperations rows={(data.outbox as Array<Record<string, unknown>>) ?? []} tenantId={session.tenantId} canPost={session.permissions.includes('finance:post')} canReset={session.permissions.includes('system:configure')} refresh={loadPortalData} />
        </div>
      )}

      {/* 10. Student & Career / Alumni Portals */}
      {portalKey === 'student_learning' && session.roleCode === 'student' && session.permissions.includes('learning:view') && <><LearnerOperations /><AssessmentOperations student canConfigure={false} userId={session.sub} /></>}
      {portalKey === 'academic_management' && session.isHeadquarters && session.mfaVerified && ['academy_director','national_academic_manager','super_admin'].includes(session.roleCode) && session.permissions.includes('academic:configure') && <ContentDraftStudio programs={(data.programs as Array<{id:string;name:string}>) ?? []}/>}
      {((portalKey === 'academic_management' && session.isHeadquarters && session.mfaVerified && session.permissions.includes('academic:configure')) || (portalKey === 'trainer_faculty' && session.permissions.includes('assessment:grade')) || (portalKey === 'student_learning' && session.permissions.includes('learning:view'))) && <><LearningActivityWorkspace/><LearningResourcesWorkspace/><LearningAnalyticsWorkspace/></>}
      {(portalKey === 'trainer_faculty' || portalKey === 'trainer_manager') && session.permissions.includes('assessment:grade') && <AssessmentOperations student={false} canConfigure={false} userId={session.sub} />}
      {(portalKey === 'student_learning' || portalKey === 'career_alumni') && (
        <div className="space-y-6">
          <DataTable
            title="Verified Competency Passports (Assessment Evidence Backed)"
            columns={['competencyCode', 'competencyName', 'evidenceSummary']}
            rows={(data.competencyPassports as Array<Record<string, unknown>>) ?? []}
          />
          <DataTable
            anchor="certificates" title="Issued Certificates Registry"
            columns={['certificateNumber', 'verificationCode', 'recipientName', 'programTitle', 'issuerType', 'status']}
            rows={(data.certificates as Array<Record<string, unknown>>) ?? []}
          />
          <DataTable
            anchor="vacancies" title="Cybersecurity Job Vacancies (RTI Talent Network)"
            columns={['title', 'specializationTrack', 'location', 'employmentType', 'status']}
            rows={(data.vacancies as Array<Record<string, unknown>>) ?? []}
          />
        </div>
      )}

      {portalKey === 'career_alumni' && ['student','alumni'].includes(session.roleCode) && session.permissions.includes('career:view') && <DataTable anchor="alumni-profile" title="M31 · My Alumni Profile (Read Only)" columns={['graduationYear','currentEmployer','currentRole','employmentStatus','openToMentoring']} rows={(data.alumni as Array<Record<string,unknown>>) ?? []}/>}
      {portalKey === 'regional_partner' && session.permissions.includes('partner:view') && <DataTable anchor="partner-contracts" title="Partner Contracts" columns={["contractNumber","effectiveDate","expiryDate","revenueShareScheme","revenueShareRate","status"]} rows={(data.contracts as Array<Record<string,unknown>>) ?? []}/>}
      {portalKey === 'regional_partner' && session.permissions.includes('partner:view') && <DataTable anchor="regional-offices" title="Regional Office Profiles" columns={["officeCode","name","province","city","classroomCapacity","status"]} rows={(data.offices as Array<Record<string,unknown>>) ?? []}/>}
      {portalKey === 'academic_management' && session.permissions.includes('academic:view') && <DataTable anchor="specializations" title="Specializations" columns={["code","name","description"]} rows={(data.specializations as Array<Record<string,unknown>>) ?? []}/>}
      {portalKey === 'academic_management' && session.permissions.includes('academic:view') && <DataTable anchor="competency-levels" title="Competency Levels" columns={["code","name"]} rows={(data.competencyLevels as Array<Record<string,unknown>>) ?? []}/>}
      {(portalKey === 'trainer_manager' || portalKey === 'trainer_faculty') && session.permissions.includes('trainer:view') && <DataTable anchor="trainer-assignments" title="Teaching Assignments" columns={["assignmentCode","role","startAt","endAt","plannedHours","status"]} rows={(data.assignments as Array<Record<string,unknown>>) ?? []}/>}
      {(portalKey === 'trainer_manager' || portalKey === 'trainer_faculty') && session.permissions.includes('trainer:view') && <DataTable anchor="trainer-certifications" title="M18 · Trainer Certification Monitoring (Read Only)" columns={['trainerName','certificationName','issuingBody','issuedDate','expiryDate','verificationStatus']} rows={((data.certifications as Array<Record<string,unknown>>) ?? []).map(cert=>({...cert,trainerName:((data.trainers as Array<Record<string,unknown>>) ?? []).find(t=>t.id===cert.trainerId)?.fullName??'Unavailable'}))}/>}
      {(portalKey === 'trainer_manager' || portalKey === 'trainer_faculty') && session.permissions.includes('trainer_fee:view') && <DataTable anchor="trainer-rate-cards" title="Trainer Rate Cards" columns={["rateCardCode","status"]} rows={(data.rateCards as Array<Record<string,unknown>>) ?? []}/>}
      {portalKey === 'finance_settlement' && session.permissions.includes('finance:view') && <DataTable anchor="tuition-payment-records" title="Recorded Tuition Payments" columns={["paymentNumber","amount","paymentChannel","paidAt","status"]} rows={(data.payments as Array<Record<string,unknown>>) ?? []}/>}
      {portalKey === 'finance_settlement' && session.permissions.includes('finance:view') && <div className="space-y-2">
        <p className="text-xs text-slate-600">Invoice-based collection monitoring, not reconciled GL receivables. UTC as of {String(data.receivableAsOf??'Unavailable')}. Excluded inconsistent records: {String(data.receivableExceptions??'Unavailable')}.</p>
        <DataTable anchor="outstanding-receivables" title="M25 · Outstanding Receivables (Read Only)" columns={['tenantId','invoiceNumber','invoiceType','currency','totalAmount','paidAmount','outstandingAmount','dueDate','daysOverdue']} rows={(data.receivables as Array<Record<string,unknown>>)??[]}/>
        <DataTable anchor="receivable-aging" title="M25 · Receivable Aging by Tenant and Currency (Read Only)" columns={['tenantId','currency','bucket','invoiceCount','outstandingAmount']} rows={(data.receivableAging as Array<Record<string,unknown>>)??[]}/>
      </div>}
      {portalKey === 'finance_settlement' && session.permissions.includes('finance:view') && <div className="space-y-2">
        <p className="text-xs text-slate-600">Internal payment evidence only; a matching journal is not bank reconciliation. Billing history shows recorded events and current record status, not a complete audit trail.</p>
        <DataTable anchor="payment-evidence" title="M25 · Payment-to-Journal Reconciliation (Read Only)" columns={['tenantId','paymentNumber','invoiceNumber','currency','amount','paymentStatus','journalNumber','evidenceStatus']} rows={(data.paymentEvidence as Array<Record<string,unknown>>)??[]}/>
        <DataTable anchor="billing-history" title="M25 · Recorded Billing History (Read Only)" columns={['tenantId','invoiceNumber','event','reference','currency','amount','recordedAt','currentStatus']} rows={(data.billingHistory as Array<Record<string,unknown>>)??[]}/>
      </div>}
      {portalKey === 'finance_settlement' && session.permissions.includes('finance:view') && <div className="space-y-2">
        <p className="text-xs text-slate-600">Class cost register monitoring (IDR reporting assumption; source has no currency field), not general ledger reconciled expenses. Missing or invalid cost evidence is not treated as zero. Unlinked cost records: {String(data.classCostExceptions??'Unavailable')}.</p>
        <DataTable anchor="class-costing" title="M26-05 · Class Costing (Read Only)" columns={['tenantId','cohortCode','costCategory','description','plannedAmount','actualAmount','evidenceStatus']} rows={((data.classCostDetails as Array<Record<string,unknown>>)??[])}/>
        <DataTable anchor="class-trainer-cost" title="M26-06 · Trainer Cost (Read Only)" columns={['tenantId','cohortCode','costCategory','description','plannedAmount','actualAmount','evidenceStatus']} rows={((data.classCostDetails as Array<Record<string,unknown>>)??[]).filter(x=>x.costCategory==='trainer_cost')}/>
        <DataTable anchor="class-lab-cost" title="M26-07 · Lab Cost (Read Only)" columns={['tenantId','cohortCode','costCategory','description','plannedAmount','actualAmount','evidenceStatus']} rows={((data.classCostDetails as Array<Record<string,unknown>>)??[]).filter(x=>x.costCategory==='lab_cost')}/>
        <DataTable anchor="class-facility-cost" title="M26-08 · Facility Cost (Read Only)" columns={['tenantId','cohortCode','costCategory','description','plannedAmount','actualAmount','evidenceStatus']} rows={((data.classCostDetails as Array<Record<string,unknown>>)??[]).filter(x=>x.costCategory==='facility_cost')}/>
        <DataTable anchor="class-marketing-cost" title="M26-09 · Marketing Cost (Read Only)" columns={['tenantId','cohortCode','costCategory','description','plannedAmount','actualAmount','evidenceStatus']} rows={((data.classCostDetails as Array<Record<string,unknown>>)??[]).filter(x=>x.costCategory==='marketing_cost')}/>
        <DataTable anchor="class-budget-realization" title="M26-12 · Budget Realization (Read Only)" columns={['tenantId','cohortCode','status','approvedBudgetAmount','recordedActualAmount','utilizationPct','evidenceStatus']} rows={(data.classBudgetMonitoring as Array<Record<string,unknown>>)??[]}/>
        <DataTable anchor="class-budget-variance" title="M26-13 · Budget Variance (Read Only)" columns={['tenantId','cohortCode','approvedBudgetAmount','recordedActualAmount','remainingBudget','evidenceStatus']} rows={(data.classBudgetMonitoring as Array<Record<string,unknown>>)??[]}/>
      </div>}
      {portalKey === 'finance_settlement' && session.permissions.includes('finance:view') && <DataTable anchor="financial-period-register" title="Financial Period Register (Read Only)" columns={['tenantId','periodCode','startDate','endDate','isLocked']} rows={(data.accountingPeriods as Array<Record<string,unknown>>) ?? []}/>}
      {portalKey === 'finance_settlement' && session.permissions.includes('finance:view') && <DataTable anchor="revenue-recognition-register" title="Revenue Recognition Status (Invoice face value and collection only; not recognized revenue amounts)" columns={['tenantId','invoiceNumber','invoiceType','totalAmount','paidAmount','currency','revenueRecognitionStatus']} rows={(data.invoices as Array<Record<string,unknown>>) ?? []}/>}
      {portalKey === 'finance_settlement' && session.permissions.includes('finance:view') && <DataTable anchor="chart-of-accounts" title="Chart of Accounts" columns={["accountCode","accountName","accountType","isActive"]} rows={(data.chartOfAccounts as Array<Record<string,unknown>>) ?? []}/>}
      {portalKey === 'finance_settlement' && session.permissions.includes('finance:view') && <DataTable anchor="settlements" title="Partner Settlement Records" columns={["settlementNumber","periodCode","status"]} rows={(data.settlements as Array<Record<string,unknown>>) ?? []}/>}
      {portalKey === 'governance_admin' && session.permissions.includes('governance:audit') && <DataTable anchor="role-registry" title="Role Registry" columns={["code","name","portalKey","isPrivileged","canApproveFinance"]} rows={(data.roles as Array<Record<string,unknown>>) ?? []}/>}

      {/* 11. Governance & System Admin Portal */}
      {portalKey === 'governance_admin' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase text-[#28546f]">Tamper-Evident Audit Chain</div>
              <div className="text-lg font-bold mt-1">
                {(data.auditChainIntegrity as { valid?: boolean })?.valid === true
                  ? 'SHA-256 Hash Chain Verified Intact'
                  : (data.auditChainIntegrity as { valid?: boolean })?.valid === false ? 'Integrity Mismatch Detected' : 'Audit integrity not verified'}
              </div>
              <div className="text-xs text-slate-500">
                Total events verified: {(data.auditChainIntegrity as { totalChecked?: number })?.totalChecked ?? 'Unavailable'}
              </div>
            </div>
            <ShieldAlert className="h-8 w-8 text-[#17334c]" />
          </div>

          <DataTable
            anchor="feature-flags" title="Ecosystem Feature Flags"
            columns={['flagKey', 'name', 'moduleCode', 'isEnabled']}
            rows={(data.featureFlags as Array<Record<string, unknown>>) ?? []}
          />
          {session.isHeadquarters && session.mfaVerified && session.permissions.includes('governance:audit') && ['super_admin','internal_auditor','quality_assurance_officer','compliance_officer','security_administrator'].includes(session.roleCode) && <DataTable anchor="quality-findings" title="M32 · Quality Findings Register (Read Only)" columns={['findingCode','category','severity','status']} rows={(data.qualityFindings as Array<Record<string,unknown>>) ?? []}/>}
          <DataTable title="Integration status summary" columns={['targetSystem','status','total']} rows={(data.integrationSummary as Array<Record<string, unknown>>) ?? []} />
          {session.isHeadquarters && session.mfaVerified && session.permissions.includes('governance:audit') && ['super_admin','internal_auditor','quality_assurance_officer','compliance_officer','security_administrator'].includes(session.roleCode) && <DataTable anchor="lab-status-report" title="M33 · Local Cyber Lab Status Report (not remote infrastructure)" columns={['status','total']} rows={(data.labSummary as Array<Record<string,unknown>>) ?? []}/>}
          {session.isHeadquarters && session.mfaVerified && session.permissions.includes('governance:audit') && session.permissions.includes('ai:advisory') && <StudentRiskAdvisory/>}
          <DataTable
            anchor="audit-events" title="Recent Audit Trail Events"
            columns={['sequenceNumber', 'action', 'entityType', 'actorRole', 'eventHash']}
            rows={(data.recentAuditEvents as Array<Record<string, unknown>>) ?? []}
          />
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="text-xl font-bold text-[#17334c] mt-1">{value}</div>
      {sub && <div className="text-[11px] text-slate-500 mt-1">{sub}</div>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-1.5 border-b border-slate-100">
      <dt className="text-slate-600">{label}</dt>
      <dd className="font-semibold text-[#111827]">{value}</dd>
    </div>
  );
}

function DataTable({title,columns,rows,anchor}:{title:string;columns:string[];rows:Array<Record<string,unknown>>;anchor?:string}) {
  const [query,setQuery]=useState(''),[page,setPage]=useState(0),[sort,setSort]=useState<{column:string;descending:boolean}|null>(null);
  const heading=(value:string)=>value.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/^./, letter=>letter.toUpperCase());
  const display=(value:unknown)=>value==null?'[REDACTED/NONE]':String(value);
  const filtered=rows.filter(row=>columns.some(c=>display(row[c]).toLowerCase().includes(query.toLowerCase())));
  if(sort)filtered.sort((a,b)=>display(a[sort.column]).localeCompare(display(b[sort.column]),undefined,{numeric:true})*(sort.descending?-1:1));
  const pages=Math.max(1,Math.ceil(filtered.length/20)),current=Math.min(page,pages-1);
  return <section id={anchor} className="academy-panel scroll-mt-4 p-4 md:p-6">
    <h3 className="text-lg font-semibold text-[#17334c]">{title}</h3>
    <label className="block text-xs mt-3">Search loaded records<input value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}} className="academy-field mt-1 max-w-sm"/></label>
    <p className="text-xs text-slate-500 mt-2" role="status">{filtered.length} of {rows.length} loaded records. Client-side view; not server pagination.</p>
    <div className="mt-4 overflow-x-auto">{filtered.length===0?<p className="text-xs py-4">No matching records in current scope.</p>:<table className="academy-data-table w-full text-left text-sm"><caption className="sr-only">{title}</caption><thead className="border-b border-[#dedfd9] bg-[#f0f2ef] text-[#344e60]"><tr>{columns.map(c=><th key={c} scope="col" aria-sort={sort?.column===c?(sort.descending?'descending':'ascending'):'none'}><button type="button" className="min-h-11 whitespace-nowrap px-3 py-2 text-xs font-semibold" onClick={()=>{setSort({column:c,descending:sort?.column===c?!sort.descending:false});setPage(0);}}>{heading(c)}</button></th>)}</tr></thead><tbody>{filtered.slice(current*20,current*20+20).map((row,idx)=><tr key={String(row.id??current*20+idx)} className="border-b border-slate-100">{columns.map(c=><td key={c} className="max-w-72 break-words px-3 py-3 text-xs">{display(row[c])}</td>)}</tr>)}</tbody></table>}</div>
    <div className="flex gap-3 items-center mt-4 text-xs"><button type="button" disabled={current===0} onClick={()=>setPage(current-1)} className="border rounded px-3 py-2 disabled:opacity-40">Previous</button><span>Page {current+1} / {pages}</span><button type="button" disabled={current+1>=pages} onClick={()=>setPage(current+1)} className="border rounded px-3 py-2 disabled:opacity-40">Next</button></div>
  </section>;
}
