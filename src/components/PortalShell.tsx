'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, Shield, Building2, Layers } from 'lucide-react';
import { modulesForPortal } from '@/config/module-registry';
import { ENTERPRISE_PORTALS } from '@/config/portals';
import type { SessionPayload } from '@/lib/security/auth';

// Only expose anchors mounted by the consolidated workspace. Other registry entries remain inactive.
const LIVE_ANCHORS = new Set(["campaign-management","lead-pipeline","admissions","enrollments","program-catalog","cohorts","class-schedule","faculty-directory","credits-ledger","fee-calculations","invoices","journals","finance-outbox","certificates","vacancies","feature-flags","audit-events","partner-registration","lead-registration","team-pool","pricing-simulation","executive","learning-modules","assessment-results","lab-templates","lab-sessions","timesheets","refunds","partner-contracts","regional-offices","specializations","competency-levels","trainer-assignments","trainer-rate-cards","tuition-payment-records","chart-of-accounts","settlements","role-registry","learning-resources","learning-progress","learning-assignments","competency-passport","cohort-proposal","attendance-summary","student-master","class-budgets","quality-findings","sales-pipeline-summary","trainer-certifications","alumni-profile","organization-directory","cohort-discussion","lab-status-report","student-risk-advisory","tuition-payment-verification","financial-period-register","revenue-recognition-register","outstanding-receivables","receivable-aging","payment-evidence","billing-history","class-costing","class-trainer-cost","class-lab-cost","class-facility-cost","class-marketing-cost","class-budget-realization","class-budget-variance"]);

interface PortalShellProps {
  session: SessionPayload;
  activePortalKey: string;
  children: React.ReactNode;
}

export function PortalShell({ session, activePortalKey, children }: PortalShellProps) {
  const router = useRouter();
  const [query,setQuery]=useState('');
  const [mobileOpen,setMobileOpen]=useState(false);
  const [logoutError,setLogoutError]=useState('');

  const allowedPortals = ENTERPRISE_PORTALS.filter((p) =>
    p.allowedRoles.includes(session.roleCode)
  );

  async function handleLogout() {
    try { const response=await fetch('/api/v1/auth/logout', { method: 'POST' }); if(!response.ok)throw new Error(); } catch {setLogoutError('Sign out failed. Retry.');return;}
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F8FAFC] text-[#111827]">
      {/* Left Enterprise Navigation Sidebar */}
      <button type="button" className="md:hidden p-3 bg-[#2B124C] text-white text-left" aria-expanded={mobileOpen} aria-controls="enterprise-sidebar" onClick={()=>setMobileOpen(v=>!v)}>Navigation</button>
      <aside id="enterprise-sidebar" className={`${mobileOpen?'flex':'hidden md:flex'} w-full md:w-72 shrink-0 bg-[#2B124C] text-white flex-col justify-between border-r border-white/10`}>
        <div>
          <div className="p-5 border-b border-white/10 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#7047EB] flex items-center justify-center font-bold text-[#F2A640]">
              RTI
            </div>
            <div>
              <div className="font-bold text-sm">RTI CyberAcademy</div>
              <div className="text-[11px] text-slate-300">RTI CAMS Enterprise</div>
            </div>
          </div>

          <div className="p-4 border-b border-white/10 bg-black/20 text-xs space-y-1.5">
            <div className="font-semibold text-white truncate">{session.fullName}</div>
            <div className="flex items-center gap-1.5 text-[#F2A640] font-mono text-[11px]">
              <Shield className="h-3.5 w-3.5 shrink-0" />
              <span>{session.roleCode}</span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-300 text-[11px]">
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span>
                {session.tenantSlug} {session.isHeadquarters ? '(HQ Scope)' : '(Tenant Isolated)'}
              </span>
            </div>
          </div>

          <nav aria-label="Enterprise navigation" className="p-3 space-y-1">
            <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Authorized Portals ({allowedPortals.length})
            </div>
            <label className="block text-xs p-2">Find module or submenu<input value={query} onChange={e=>setQuery(e.target.value)} className="block w-full mt-1 rounded border border-white/30 bg-white/10 px-2 py-2" placeholder="Search navigation"/></label>
            {allowedPortals.map((portal) => {
              const isActive = portal.key === activePortalKey;
              return (
                <div key={portal.key}>
                <Link
                  href={portal.href}
                  className={`block rounded-lg px-3 py-2 text-xs transition-colors ${
                    isActive
                      ? 'bg-[#7047EB] text-white font-semibold'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span>{portal.name}</span>
                  </div>
                  <div className="text-[10px] text-slate-300 mt-0.5 flex items-center gap-1">
                    <Layers className="h-3 w-3" />
                    <span>{portal.modules.join(', ')}</span>
                  </div>
                </Link>
                {modulesForPortal(portal,session,query).map(m=>({...m,submenus:m.submenus.filter(s=>s.anchor&&LIVE_ANCHORS.has(s.anchor))})).filter(m=>m.submenus.length).map(m=><details key={m.id} open={query.trim()?true:undefined} className="ml-2 border-l border-white/20 pl-2 py-1"><summary className="cursor-pointer text-xs py-1">{m.id} · {m.name}</summary><ul className="space-y-1 pl-2">{m.submenus.map(s=><li key={s.id}><Link onClick={()=>setMobileOpen(false)} href={portal.href+'#'+s.anchor} className="block text-xs text-slate-200 hover:text-white py-1">{s.label}</Link></li>)}</ul></details>)}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2">{logoutError&&<p role="alert" className="text-xs">{logoutError}</p>}
          <Link href="/account/sessions" className="block w-full text-center rounded-lg border border-white/20 py-2 text-xs text-slate-200 hover:bg-white/10">Active sessions</Link>
          <Link
            href="/"
            className="block w-full text-center rounded-lg border border-white/20 py-2 text-xs text-slate-200 hover:bg-white/10"
          >
            Public Website
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-white/10 py-2 text-xs font-semibold text-white hover:bg-red-600/80 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="min-h-14 bg-white border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#111827]">
            {ENTERPRISE_PORTALS.find((p) => p.key === activePortalKey)?.name ?? 'Enterprise Portal Hub'}
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span>MFA: {session.mfaVerified ? 'Verified' : 'Standard'}</span>
            <span>·</span>
            <span>
              Finance Authority:{' '}
              {session.canApproveFinance ? `Yes (Limit IDR ${Number(session.approvalAuthorityLimit).toLocaleString('id-ID')})` : 'Blocked (SoD)'}
            </span>
          </div>
        </header>
        <main id="main-content" className="p-3 md:p-6 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
