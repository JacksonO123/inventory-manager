import { tsrFactory } from '../../../server/tsr-factory';
import { ErrorCardPage } from '../../../components/ErrorCardPage';
import { PageContentWrapper } from '../../../components/PageContentWrapper';
import { PageHeader } from '../../../components/PageHeader';
import { AdminPage } from './components/admin/AdminPage';
import { SuperAdminPage } from './components/super-admin/SuperAdminPage';
import { PageWrapper } from '../../../components/PageWrapper';
import { ResponsiveSidebar } from '../../../components/ResponsiveSidebar';
import { SuperAdminSidebar } from './components/super-admin/SuperAdminSidebar';
import { AdminSidebar } from './components/admin/AdminSidebar';
import { getGT } from 'gt-next/server';
import { T } from 'gt-next';
import { MemberOrgPage } from './components/user/MemberOrgPage';

export const dynamic = 'force-dynamic';

type OrgPageProps = {
  params: Promise<{ org: string }>;
};

export default async function OrgPage({ params }: OrgPageProps) {
  const { org: orgPath } = await params;
  const tsr = await tsrFactory();

  const [adminStatus, gt] = await Promise.all([
    tsr.user.getAdminStatus.query(),
    getGT()
  ]);

  if (adminStatus.status !== 200) {
    return (
      <ErrorCardPage title={gt('Error fetching admin status')}>
        <T>There was an error while fetching your admin status</T>
      </ErrorCardPage>
    );
  }

  if (!adminStatus.body.superAdmin && !adminStatus.body.admin) {
    return <MemberOrgPage orgPath={orgPath} />;
  }

  const org = await tsr.organizations.getByPath.query({ params: { path: orgPath } });

  if (org.status !== 200) {
    return (
      <ErrorCardPage title={gt('Error fetching organization')}>
        <T>Failed fetch for org at</T>{' '}
        <span className="font-mono">/org/{orgPath}</span>.
      </ErrorCardPage>
    );
  } else if (org.body.org === null) {
    return (
      <ErrorCardPage title={gt('Organization not found')}>
        <T>Organization does not exists at</T>{' '}
        <span className="font-mono">/org/{orgPath}</span>.
      </ErrorCardPage>
    );
  }

  return (
    <PageWrapper>
      <PageHeader />
      <ResponsiveSidebar
        sidebar={
          adminStatus.body.superAdmin ? (
            <SuperAdminSidebar current={orgPath} />
          ) : (
            <AdminSidebar current={orgPath} />
          )
        }
      >
        <PageContentWrapper>
          {adminStatus.body.superAdmin ? (
            <SuperAdminPage org={org.body.org} />
          ) : (
            <AdminPage org={org.body.org} />
          )}
        </PageContentWrapper>
      </ResponsiveSidebar>
    </PageWrapper>
  );
}
