import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getServerSession } from '@/lib/http/api';
import { ENTERPRISE_PORTALS } from '@/config/portals';
import { PortalShell } from '@/components/PortalShell';

export const dynamic = 'force-dynamic';

export default async function PortalHomePage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const allowedPortals = ENTERPRISE_PORTALS.filter((p) =>
    p.allowedRoles.includes(session.roleCode)
  );

  if (allowedPortals.length === 1 && allowedPortals[0]) {
    redirect(allowedPortals[0].href);
  }

  return (
    <PortalShell session={session} activePortalKey="">
      <div className="max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#2B124C]">
            Enterprise Portal Workspace
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Select an authorized business portal below. Menu visibility and backend endpoints are strictly enforced by RBAC and Tenant Isolation.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {allowedPortals.map((portal) => (
            <Link
              key={portal.key}
              href={portal.href}
              className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm hover:border-[#7047EB] transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="text-[11px] font-bold uppercase text-[#7047EB]">
                  {portal.domainGroup}
                </div>
                <h2 className="text-base font-bold text-[#111827] mt-1">{portal.name}</h2>
                <p className="text-xs text-slate-600 mt-2">{portal.description}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="font-mono text-slate-500">{portal.modules.join(' · ')}</span>
                <span className="font-semibold text-[#2B124C]">Open Portal →</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </PortalShell>
  );
}
