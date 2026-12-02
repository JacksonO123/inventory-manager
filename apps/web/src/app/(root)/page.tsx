import { headers } from 'next/headers';
import { PageHeader } from '../../components/PageHeader';
import { PageWrapper } from '../../components/PageWrapper';
import { auth } from '../../server/auth';
import { tsrFactory } from '../../server/tsr-factory';
import { ErrorCardPage } from '../../components/ErrorCardPage';
import { SuperAdminPage } from './components/super-admin/SuperAdminPage';
import { LandingPage } from './components/landing/LandingPage';
import { redirect } from 'next/navigation';
import { getGT } from 'gt-next/server';
import { T } from 'gt-next';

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
        <LandingPage />
      </PageWrapper>
    );
  }

  if (adminStatusRes.status !== 200) {
    return (
      <ErrorCardPage title={gt('Failed to fetch admin status')}>
        <T>There was a problem requesting your admin status</T>
      </ErrorCardPage>
    );
  }

  // Only super admins have a dashboard here; admins and regular members start on their org page
  if (!adminStatusRes.body.superAdmin) {
    redirect('/orgs');
  }

  return (
    <PageWrapper>
      <PageHeader />
      <SuperAdminPage />
    </PageWrapper>
  );
}
