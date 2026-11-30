import { headers } from 'next/headers';
import { PageHeader } from '../../components/PageHeader';
import { PageWrapper } from '../../components/PageWrapper';
import { auth } from '../../server/auth';
import { tsrFactory } from '../../server/tsr-factory';
import { ErrorCardPage } from '../../components/ErrorCardPage';
import { SuperAdminPage } from './components/super-admin/SuperAdminPage';
import { LandingPage } from './components/landing/LandingPage';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function Index() {
  const tsr = await tsrFactory();
  const [session, adminStatusRes] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    tsr.user.getAdminStatus.query()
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
      <ErrorCardPage title="Failed to fetch admin status">
        There was a problem requesting your admin status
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
