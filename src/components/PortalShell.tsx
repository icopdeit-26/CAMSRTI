'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, Shield, Building2, Menu, X, ChevronRight } from 'lucide-react';
import { modulesForPortal } from '@/config/module-registry';
import { ENTERPRISE_PORTALS } from '@/config/portals';
import { portalAccess } from '@/config/portal-access';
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

  const allowedPortals = ENTERPRISE_PORTALS.filter((p) => portalAccess(p, session) === 'available');

  async function handleLogout() {
    try { const response=await fetch('/api/v1/auth/logout', { method: 'POST' }); if(!response.ok)throw new Error(); } catch {setLogoutError('Sign out failed. Retry.');return;}
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="academy-portal min-h-screen flex flex-col lg:flex-row bg-[#f7f6f2] text-[#17334c]">
      {/* Left Enterprise Navigation Sidebar */}
      <div className="sticky top-0 z-40 flex min-h-16 items-center justify-between gap-3 border-b border-[#dedfd9] bg-[#f7f6f2] px-4 lg:hidden"><Link href="/portal" onClick={()=>setMobileOpen(false)} className="flex items-center gap-2 text-sm font-semibold"><Image src="/rti-institute-logo.webp" alt="" width={64} height={78} unoptimized className="h-9 w-auto"/> RTI CyberAcademy</Link><button type="button" className="flex min-h-11 items-center gap-2 rounded-full bg-[#17334c] px-4 text-sm font-semibold text-white" aria-expanded={mobileOpen} aria-controls="enterprise-sidebar" onClick={()=>setMobileOpen(v=>!v)}>{mobileOpen?<X aria-hidden="true" className="h-4 w-4"/>:<Menu aria-hidden="true" className="h-4 w-4"/>} Navigation</button></div>
      <aside id="enterprise-sidebar" className={`${mobileOpen?'flex':'hidden lg:flex'} w-full shrink-0 flex-col bg-[#17334c] text-white lg:sticky lg:top-0 lg:h-screen lg:w-[17.5rem]`}>
        <div className="flex min-h-0 flex-1 flex-col">
          <Link href="/portal" className="hidden items-center gap-3 p-5 lg:flex"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[1.1rem] bg-white"><Image src="/rti-institute-logo.webp" alt="" width={64} height={78} unoptimized className="h-9 w-auto"/></span><span><span className="block text-sm font-bold">RTI CyberAcademy</span><span className="block text-xs text-slate-300">Enterprise workspace</span></span></Link>

          <div className="mx-4 mb-4 rounded-2xl bg-white/10 p-4 text-xs space-y-2">
            <div className="truncate text-sm font-semibold text-white">{session.fullName}</div>
            <div className="flex items-center gap-1.5 text-[#efc881] break-all">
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

          <nav aria-label="Enterprise navigation" className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-5 lg:overscroll-contain">
            <div className="px-3 py-1.5 text-xs font-semibold text-slate-200">
              Authorized Portals ({allowedPortals.length})
            </div>
            <label className="block p-2 text-xs font-medium">Find module or submenu<input value={query} onChange={e=>setQuery(e.target.value)} className="mt-2 block min-h-11 w-full rounded-full border border-white/30 bg-white/10 px-3 py-2 text-sm placeholder:text-slate-300" placeholder="Search navigation"/></label>
            {allowedPortals.map((portal) => {
              const isActive = portal.key === activePortalKey;
              return (
                <div key={portal.key}>
                <Link
                  href={portal.href}
                  aria-current={isActive?'page':undefined}
                  onClick={()=>setMobileOpen(false)}
                  className={`block min-h-11 rounded-xl px-3 py-3 text-sm leading-snug transition-colors ${
                    isActive
                      ? 'bg-[#e7bc77] font-bold text-[#17334c]'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2"><span>{portal.name}</span><ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0"/></div>
                </Link>
                {(isActive||query.trim()) && modulesForPortal(portal,session,query).map(m=>({...m,submenus:m.submenus.filter(s=>s.anchor&&LIVE_ANCHORS.has(s.anchor))})).filter(m=>m.submenus.length).map(m=><details key={m.id} open={query.trim()?true:undefined} className="my-1 ml-3 border-l border-white/20 pl-3"><summary className="cursor-pointer py-2 text-[13px] font-medium">{m.id} · {m.name}</summary><ul className="space-y-1 pl-2">{m.submenus.map(s=><li key={s.id}><Link onClick={()=>setMobileOpen(false)} href={portal.href+'#'+s.anchor} className="block rounded-md py-2 pl-2 text-xs text-slate-200 hover:bg-white/10 hover:text-white">{s.label}</Link></li>)}</ul></details>)}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-white/15 p-4">{logoutError&&<p role="alert" className="text-xs">{logoutError}</p>}
          <Link href="/account/sessions" className="block w-full text-center rounded-full border border-white/20 py-3 text-xs text-slate-200 hover:bg-white/10">Active sessions</Link>
          <Link
            href="/"
            className="block w-full text-center rounded-full border border-white/20 py-3 text-xs text-slate-200 hover:bg-white/10"
          >
            Public Website
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-white/10 text-sm font-semibold text-white hover:bg-red-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-[#dedfd9] bg-[#f7f6f2] px-5 py-4 lg:sticky lg:top-0 lg:z-20 lg:px-8">
          <div className="text-base font-semibold text-[#17334c]">
            {ENTERPRISE_PORTALS.find((p) => p.key === activePortalKey)?.name ?? 'Enterprise Portal Hub'}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#52616c]">
            <span>MFA: {session.mfaVerified ? 'Verified' : 'Standard'}</span>
            <span>·</span>
            <span>
              Finance Authority:{' '}
              {session.canApproveFinance ? `Yes (Limit IDR ${Number(session.approvalAuthorityLimit).toLocaleString('id-ID')})` : 'Blocked (SoD)'}
            </span>
          </div>
        </header>
        <main id="main-content" className="mx-auto w-full max-w-[100rem] flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
