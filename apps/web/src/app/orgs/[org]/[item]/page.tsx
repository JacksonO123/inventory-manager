import { redirect } from 'next/navigation';
import { auth } from '../../../../server/auth';
import { ItemPageContents } from './content';
import { tsrFactory } from '../../../../server/tsr-factory';
import { headers } from 'next/headers';
import { z } from 'zod';
import { PageHeader } from '../../../../components/PageHeader';
import { PageWrapper } from '../../../../components/PageWrapper';
import { ErrorCardPage } from '../../../../components/ErrorCardPage';
import { getGT } from 'gt-next/server';
import { T } from 'gt-next';
import { extractBodyOrDefault, groupItems } from '../../../../utils/utils';
import { InitOrgs } from '../../../../stores/client-helpers/InitOrgs';
import { InitItems } from '../../../../stores/client-helpers/InitItems';
import { Item, Org } from '../../../../types/types';

export const dynamic = 'force-dynamic';

type OrgPageProps = {
  params: Promise<{ item: string; org: string }>;
  searchParams: Promise<{ date?: string }>;
};

const idSchema = z.number().int().gte(0);

export default async function OrgPage({ params, searchParams }: OrgPageProps) {
  const [{ item: itemIdString, org: orgPath }, { date }] = await Promise.all([
    params,
    searchParams
  ]);

  const session = await auth.api.getSession({ headers: await headers() });
  if (session === null) {
    redirect('/');
  }

  let initialDate: Date | undefined;
  if (date !== undefined) {
    const parsed = new Date(date);
    if (!Number.isNaN(parsed.getTime())) {
      initialDate = parsed;
    }
  }

  const itemIdParseRes = idSchema.safeParse(+itemIdString);

  if (!itemIdParseRes.success) {
    return (
      <div>
        <T>Invalid item id</T>
      </div>
    );
  }

  const tsr = await tsrFactory();
  const [org, item, adminStatus] = await Promise.all([
    tsr.organizations.getByPath.query({ params: { path: orgPath } }),
    tsr.item.getByIdAndOrgPath.query({
      params: { id: itemIdParseRes.data, orgPath }
    }),
    tsr.user.getAdminStatus.query()
  ]);

  if (item.status !== 200 || org.status !== 200 || org.body.org === null) {
    const gt = await getGT();
    return (
      <ErrorCardPage title={gt('Item not found')}>
        <T>That item could not be found</T>
      </ErrorCardPage>
    );
  }

  let orgs: Org[];
  let itemsByOrg: Record<number, Item[]>;
  let itemsSource: 'all' | 'member';

  if (adminStatus.status === 200 && adminStatus.body.superAdmin) {
    const [orgsRes, itemsRes] = await Promise.all([
      tsr.organizations.getAll.query(),
      tsr.item.getAll.query()
    ]);
    orgs = extractBodyOrDefault(orgsRes, []);
    itemsByOrg = groupItems(extractBodyOrDefault(itemsRes, []));
    itemsSource = 'all';
  } else {
    const infoRes = await tsr.organizations.getInfoForAdmin.query();
    const info = extractBodyOrDefault(infoRes, []);
    orgs = info.map((entry) => entry.org);
    itemsByOrg = groupItems(info);
    itemsSource = 'member';
  }

  return (
    <PageWrapper>
      <InitOrgs orgs={orgs} />
      <InitItems items={itemsByOrg} source={itemsSource} />

      <PageHeader />
      <ItemPageContents
        itemId={item.body.id}
        org={org.body.org}
        itemsByOrg={itemsByOrg}
        initialDate={initialDate}
      />
    </PageWrapper>
  );
}
