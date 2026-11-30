import { tsrFactory } from '../../../server/tsr-factory';
import { ErrorCardPage } from '../../../components/ErrorCardPage';
import { PageContentWrapper } from '../../../components/PageContentWrapper';
import { PageHeader } from '../../../components/PageHeader';
import { AdminPage } from './components/admin/AdminPage';
import { redirect } from 'next/navigation';
import { SuperAdminPage } from './components/super-admin/SuperAdminPage';
import { PageWrapper } from '../../../components/PageWrapper';
import { SuperAdminSidebar } from './components/super-admin/SuperAdminSidebar';
import { AdminSidebar } from './components/admin/AdminSidebar';
import { getGT } from 'gt-next/server';

export const dynamic = 'force-dynamic';

type OrgPageProps = {
  params: Promise<{ org: string }>;
};

export default async function OrgPage({ params }: OrgPageProps) {
  const { org: orgPath } = await params;
  const tsr = await tsrFactory();

  const [org, adminStatus, gt] = await Promise.all([
    tsr.organizations.getByPath.query({ params: { path: orgPath } }),
    tsr.user.getAdminStatus.query(),
    getGT()
  ]);

  if (org.status !== 200) {
    return (
      <ErrorCardPage title={gt('Error fetching organization')}>
        {gt('Failed fetch for org at')}{' '}
        <span className="font-mono">/org/{orgPath}</span>.
      </ErrorCardPage>
    );
  } else if (org.body.org === null) {
    return (
      <ErrorCardPage title={gt('Organization not found')}>
        {gt('Organization does not exists at')}{' '}
        <span className="font-mono">/org/{orgPath}</span>.
      </ErrorCardPage>
    );
  }

  if (adminStatus.status !== 200) {
    return (
      <ErrorCardPage title={gt('Error fetching admin status')}>
        {gt('There was an error while fetching your admin status')}
      </ErrorCardPage>
    );
  }

  if (!adminStatus.body.superAdmin && !adminStatus.body.admin) {
    redirect('/');
  }

  return (
    <PageWrapper>
      <PageHeader />
      <div className="flex-1 min-h-0 flex relative">
        {adminStatus.body.superAdmin ? (
          <SuperAdminSidebar current={orgPath} />
        ) : (
          adminStatus.body.admin && <AdminSidebar current={orgPath} />
        )}
        <PageContentWrapper>
          {adminStatus.body.superAdmin ? (
            <SuperAdminPage org={org.body.org} />
          ) : adminStatus.body.admin ? (
            <AdminPage org={org.body.org} />
          ) : (
            <></>
          )}
        </PageContentWrapper>
      </div>
    </PageWrapper>
  );
}
