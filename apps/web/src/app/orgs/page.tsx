import { redirect } from 'next/navigation';
import { ErrorCardPage } from '../../components/ErrorCardPage';
import { tsrFactory } from '../../server/tsr-factory';
import { FaceSlightlyFrowning } from 'lucide-react';
import { getGT } from 'gt-next/server';
import { T } from 'gt-next';

export default async function OrgsPate() {
  const [tsr, gt] = await Promise.all([tsrFactory(), getGT()]);
  const adminStatus = await tsr.user.getAdminStatus.query();

  if (adminStatus.status !== 200) {
    return (
      <ErrorCardPage title={gt('Failed to fetch admin status')}>
        <T>There was an error while requesting your admin status</T>
      </ErrorCardPage>
    );
  }

  if (adminStatus.body.superAdmin) {
    redirect('/');
  }

  // Admins and regular members both land on the first org they belong to
  const orgs = await tsr.organizations.getOrgsForUser.query();
  if (orgs.status !== 200) {
    return (
      <ErrorCardPage title={gt('Failed to fetch orgs')}>
        <T>There was an error while fetching the orgs you belong to</T>
      </ErrorCardPage>
    );
  }

  if (orgs.body.length === 0) {
    return adminStatus.body.admin ? (
      <ErrorCardPage
        icon={<FaceSlightlyFrowning className="size-8" />}
        title={gt('Looks like your not part of any orgs')}
      >
        <T>
          Thats a bummer. Looks like you just might have to wait around. And hope someone helps you out. Adds you or something. Well, good luck with that.
        </T>
      </ErrorCardPage>
    ) : (
      <ErrorCardPage
        icon={<FaceSlightlyFrowning className="size-8" />}
        title={gt('You are not part of any orgs yet')}
        showDashboardLink={false}
      >
        <T>
          Ask an admin of a club or residence hall to add you as a member. Once they do, its items will show up here.
        </T>
      </ErrorCardPage>
    );
  }

  redirect(`/orgs/${orgs.body[0]!.path}`);
}
