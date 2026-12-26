import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getServerSession } from '@/lib/http/api';
import { ENTERPRISE_PORTALS } from '@/config/portals';
import { portalAccess } from '@/config/portal-access';
import { PortalShell } from '@/components/PortalShell';

export const dynamic = 'force-dynamic';

export default async function PortalHomePage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const allowedPortals = ENTERPRISE_PORTALS.filter((p) => portalAccess(p, session) === 'available');
  const pendingPortals = ENTERPRISE_PORTALS.filter((p) => p.allowedRoles.includes(session.roleCode) && portalAccess(p, session) !== 'available');

  if (allowedPortals.length === 1 && allowedPortals[0] && pendingPortals.length === 0) {
    redirect(allowedPortals[0].href);
  }

  return (
    <PortalShell session={session} activePortalKey="">
      <div className="max-w-6xl space-y-8">
        <div>
          <h1 className="academy-editorial text-4xl sm:text-5xl">
            Enterprise Portal Workspace
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Choose an available workspace. Access is based on your current role, permissions and verification status.
          </p>
        </div>

        {allowedPortals.length === 0 && (
          <section className="academy-panel p-6" role="status">
            <h2 className="text-lg font-semibold">Workspace access is not yet available</h2>
            <p className="mt-2 text-sm text-slate-600">Your account is signed in, but no workspace is available with its current permissions or verification status. Contact your CAMS administrator to confirm access.</p>
          </section>
        )}
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {allowedPortals.map((portal) => (
            <Link
              key={portal.key}
              href={portal.href}
              className="academy-panel flex min-h-48 flex-col justify-between p-6 hover:border-[#8b9ba2]"
            >
              <div>
                <div className="text-xs font-semibold text-[#865d26]">
                  {portal.domainGroup}
                </div>
                <h2 className="mt-2 text-lg font-semibold text-[#17334c]">{portal.name}</h2>
                <p className="mt-3 text-sm leading-relaxed text-[#52616c]">{portal.description}</p>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#dedfd9] pt-3 text-xs">
                <span className="font-mono text-slate-500">{portal.modules.join(' · ')}</span>
                <span className="font-semibold text-[#17334c]">Open Portal →</span>
              </div>
            </Link>
          ))}
        </div>
        {pendingPortals.length > 0 && (
          <section className="border-t border-[#dedfd9] pt-5">
            <h2 className="text-base font-semibold">Not currently available</h2>
            <p className="mt-1 text-sm text-slate-600">These workspaces require administrator-confirmed access or additional verification.</p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
              {pendingPortals.map(portal => <li key={portal.key}>{portal.name}</li>)}
            </ul>
          </section>
        )}
      </div>
    </PortalShell>
  );
}
