import { headers } from 'next/headers';
import { PageContentWrapper } from '../../components/PageContentWrapper';
import { PageHeader } from '../../components/PageHeader';
import { PageWrapper } from '../../components/PageWrapper';
import { Card, CardHeader, CardTitle } from '../../components/ui/card';
import { auth } from '../../server/auth';
import { tsrFactory } from '../../server/tsr-factory';
import { ErrorCardPage } from '../../components/ErrorCardPage';
import { SuperAdminPage } from './components/super-admin/SuperAdminPage';
import { redirect } from 'next/navigation';
import { getGT } from 'gt-next/server';

export const dynamic = 'force-dynamic';

export default async function Index() {
  const tsr = await tsrFactory();
  const [session, adminStatusRes, gt] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    tsr.user.getAdminStatus.query(),
    getGT()
  ]);

  if (session === null) {
    return (
      <PageWrapper>
        <PageHeader />
        <PageContentWrapper>
          <Card>
            <CardHeader>
              <CardTitle>{gt('Sign in to get access to items and orgs')}</CardTitle>
            </CardHeader>
          </Card>
        </PageContentWrapper>
      </PageWrapper>
    );
  }

  if (adminStatusRes.status !== 200) {
    return (
      <ErrorCardPage title={gt('Failed to fetch admin status')}>
        {gt('There was a problem requesting your admin status')}
      </ErrorCardPage>
    );
  }

  if (adminStatusRes.body.admin && !adminStatusRes.body.superAdmin) {
    redirect('/orgs');
  }

  return (
    <PageWrapper>
      <PageHeader />
      <SuperAdminPage />
    </PageWrapper>
  );
}
