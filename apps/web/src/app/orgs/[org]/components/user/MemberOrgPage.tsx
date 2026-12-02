import { getGT } from 'gt-next/server';
import { T } from 'gt-next';
import { tsrFactory } from '../../../../../server/tsr-factory';
import { ErrorCardPage } from '../../../../../components/ErrorCardPage';
import { PageContentWrapper } from '../../../../../components/PageContentWrapper';
import { PageHeader } from '../../../../../components/PageHeader';
import { PageWrapper } from '../../../../../components/PageWrapper';
import { ResponsiveSidebar } from '../../../../../components/ResponsiveSidebar';
import { OrgSidebar } from '../../../../../components/OrgSidebar';
import { UserPage } from './UserPage';

type MemberOrgPageProps = {
  orgPath: string;
};

/**
 * Regular members need the list of orgs they belong to anyway (sidebar, items), so the current
 * org is taken from that list. A path that is not in it is shown as not found.
 */
export async function MemberOrgPage({ orgPath }: MemberOrgPageProps) {
  const [tsr, gt] = await Promise.all([tsrFactory(), getGT()]);
  const memberOrgsRes = await tsr.organizations.getInfoForAdmin.query();

  if (memberOrgsRes.status !== 200) {
    return (
      <ErrorCardPage title={gt('Error fetching organizations')}>
        <T>There was an error while fetching the orgs you belong to</T>
      </ErrorCardPage>
    );
  }

  const memberOrgs = memberOrgsRes.body;
  const current = memberOrgs.find((entry) => entry.org.path === orgPath);

  if (current === undefined) {
    return (
      <ErrorCardPage title={gt('Organization not found')}>
        <T>You are not a member of an organization at</T>{' '}
        <span className="font-mono">/orgs/{orgPath}</span>.
      </ErrorCardPage>
    );
  }

  return (
    <PageWrapper>
      <PageHeader />
      <ResponsiveSidebar sidebar={<OrgSidebar current={orgPath} />}>
        <PageContentWrapper>
          <UserPage org={current.org} memberOrgs={memberOrgs} />
        </PageContentWrapper>
      </ResponsiveSidebar>
    </PageWrapper>
  );
}
