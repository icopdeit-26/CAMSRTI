import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getServerSession } from '@/lib/http/api';
import { ENTERPRISE_PORTALS } from '@/config/portals';
import { PortalShell } from '@/components/PortalShell';
import { PortalWorkspace } from '@/components/PortalWorkspace';

export const dynamic = 'force-dynamic';

export default async function DynamicPortalPage({
  params,
}: {
  params: Promise<{ portalKey: string }>;
}) {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const { portalKey: routeSlug } = await params;
  const portal = ENTERPRISE_PORTALS.find(
    (p) => p.href === `/portal/${routeSlug}` || p.key === routeSlug
  );

  if (!portal) {
    redirect('/portal');
  }

  if (!portal.allowedRoles.includes(session.roleCode)) {
    return (
      <PortalShell session={session} activePortalKey={portal.key}>
        <div className="max-w-lg rounded-xl bg-red-50 border border-red-200 p-6 space-y-3">
          <h1 className="text-lg font-bold text-red-900">Access Denied (RBAC Enforcement)</h1>
          <p className="text-sm text-red-800">
            Your role (<span className="font-mono font-bold">{session.roleCode}</span>) is not authorized to access{' '}
            <strong>{portal.name}</strong>.
          </p>
          <Link href="/portal" className="inline-block text-xs font-semibold text-[#2B124C] underline">
            Return to Authorized Portals →
          </Link>
        </div>
      </PortalShell>
    );
  }

  return (
    <PortalShell session={session} activePortalKey={portal.key}>
      <PortalWorkspace portalKey={portal.key} session={session} />
    </PortalShell>
  );
}
