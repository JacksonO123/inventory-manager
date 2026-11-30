import { tsrFactory } from '../../../server/tsr-factory';
import { ErrorCardPage } from '../../../components/ErrorCardPage';
import { PageContentWrapper } from '../../../components/PageContentWrapper';
import { PageHeader } from '../../../components/PageHeader';
import { AdminPage } from './components/admin/AdminPage';
import { SuperAdminPage } from './components/super-admin/SuperAdminPage';
import { PageWrapper } from '../../../components/PageWrapper';
import { SuperAdminSidebar } from './components/super-admin/SuperAdminSidebar';
import { AdminSidebar } from './components/admin/AdminSidebar';
import { UserPage } from './components/user/UserPage';
import { UserSidebar } from './components/user/UserSidebar';

export const dynamic = 'force-dynamic';

type OrgPageProps = {
  params: Promise<{ org: string }>;
};

export default async function OrgPage({ params }: OrgPageProps) {
  const { org: orgPath } = await params;
  const tsr = await tsrFactory();

  const adminStatus = await tsr.user.getAdminStatus.query();

  if (adminStatus.status !== 200) {
    return (
      <ErrorCardPage title="Error fetching admin status">
        There was an error while fetching your admin status
      </ErrorCardPage>
    );
  }

  if (!adminStatus.body.superAdmin && !adminStatus.body.admin) {
    return <MemberOrgPage orgPath={orgPath} />;
  }

  const org = await tsr.organizations.getByPath.query({ params: { path: orgPath } });

  if (org.status !== 200) {
    return (
      <ErrorCardPage title="Error fetching organization">
        Failed fetch for org at <span className="font-mono">/org/{orgPath}</span>.
      </ErrorCardPage>
    );
  } else if (org.body.org === null) {
    return (
      <ErrorCardPage title="Organization not found">
        Organization does not exists at <span className="font-mono">/org/{orgPath}</span>.
      </ErrorCardPage>
    );
  }

  return (
    <PageWrapper>
      <PageHeader />
      <div className="flex-1 min-h-0 flex relative">
        {adminStatus.body.superAdmin ? (
          <SuperAdminSidebar current={orgPath} />
        ) : (
          <AdminSidebar current={orgPath} />
        )}
        <PageContentWrapper>
          {adminStatus.body.superAdmin ? (
            <SuperAdminPage org={org.body.org} />
          ) : (
            <AdminPage org={org.body.org} />
          )}
        </PageContentWrapper>
      </div>
    </PageWrapper>
  );
}

type MemberOrgPageProps = {
  orgPath: string;
};

/**
 * Regular members need the list of orgs they belong to anyway (sidebar, items), so the current
 * org is taken from that list. A path that is not in it is shown as not found.
 */
async function MemberOrgPage({ orgPath }: MemberOrgPageProps) {
  const tsr = await tsrFactory();
  const memberOrgsRes = await tsr.organizations.getInfoForAdmin.query();

  if (memberOrgsRes.status !== 200) {
    return (
      <ErrorCardPage title="Error fetching organizations">
        There was an error while fetching the orgs you belong to
      </ErrorCardPage>
    );
  }

  const memberOrgs = memberOrgsRes.body;
  const current = memberOrgs.find((entry) => entry.org.path === orgPath);

  if (current === undefined) {
    return (
      <ErrorCardPage title="Organization not found">
        You are not a member of an organization at{' '}
        <span className="font-mono">/orgs/{orgPath}</span>.
      </ErrorCardPage>
    );
  }

  return (
    <PageWrapper>
      <PageHeader />
      <div className="flex-1 min-h-0 flex relative">
        <UserSidebar current={orgPath} />
        <PageContentWrapper>
          <UserPage org={current.org} memberOrgs={memberOrgs} />
        </PageContentWrapper>
      </div>
    </PageWrapper>
  );
}
