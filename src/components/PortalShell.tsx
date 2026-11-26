'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Shield, Building2, Layers } from 'lucide-react';
import { ENTERPRISE_PORTALS } from '@/config/portals';
import type { SessionPayload } from '@/lib/security/auth';

interface PortalShellProps {
  session: SessionPayload;
  activePortalKey: string;
  children: React.ReactNode;
}

export function PortalShell({ session, activePortalKey, children }: PortalShellProps) {
  const router = useRouter();

  const allowedPortals = ENTERPRISE_PORTALS.filter((p) =>
    p.allowedRoles.includes(session.roleCode)
  );

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#111827]">
      {/* Left Enterprise Navigation Sidebar */}
      <aside className="w-72 shrink-0 bg-[#2B124C] text-white flex flex-col justify-between border-r border-white/10">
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

          <nav className="p-3 space-y-1">
            <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Authorized Portals ({allowedPortals.length})
            </div>
            {allowedPortals.map((portal) => {
              const isActive = portal.key === activePortalKey;
              return (
                <Link
                  key={portal.key}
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
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2">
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
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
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
        <main className="p-6 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
