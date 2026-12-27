import {redirect} from 'next/navigation';
import {getServerSession} from '@/lib/http/api';
import {PortalShell} from '@/components/PortalShell';
import {SessionWorkspace} from '@/components/SessionWorkspace';
export const dynamic='force-dynamic';
export default async function SessionPage(){
 const session=await getServerSession();
 if(!session)redirect('/login');
 return <PortalShell session={session} activePortalKey=""><SessionWorkspace/></PortalShell>;
}
