import { redirect } from 'next/navigation';
import { auth } from '../../../../server/auth';
import { ItemPageContents } from './content';
import { tsrFactory } from '../../../../server/tsr-factory';
import { headers } from 'next/headers';
import { z } from 'zod';
import { PageHeader } from '../../../../components/PageHeader';
import { PageWrapper } from '../../../../components/PageWrapper';
import { ErrorCardPage } from '../../../../components/ErrorCardPage';
import { extractBodyOrDefault, groupItems } from '../../../../utils/utils';
import { InitOrgs } from '../../../../stores/client-helpers/InitOrgs';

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

  let initialDate: Date | undefined;
  if (date !== undefined) {
    const parsed = new Date(date);
    if (!Number.isNaN(parsed.getTime())) {
      initialDate = parsed;
    }
  }

  const itemIdParseRes = idSchema.safeParse(+itemIdString);

  if (!itemIdParseRes.success) {
    return <div>Invalid item id</div>;
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (session === null) {
    redirect('/');
  }

  const tsr = await tsrFactory();
  const [org, item, orgsRes, itemsRes] = await Promise.all([
    tsr.organizations.getByPath.query({ params: { path: orgPath } }),
    tsr.item.getByIdAndOrgPath.query({
      params: { id: itemIdParseRes.data, orgPath }
    }),
    tsr.organizations.getAll.query(),
    tsr.item.getAll.query()
  ]);

  if (item.status !== 200 || org.status !== 200 || org.body.org === null) {
    return <ErrorCardPage title="Item not found">That item could not be found</ErrorCardPage>;
  }

  const orgs = extractBodyOrDefault(orgsRes, []);
  const itemsByOrg = groupItems(extractBodyOrDefault(itemsRes, []));

  return (
    <PageWrapper>
      <InitOrgs orgs={orgs} />

      <PageHeader />
      <div className="flex-1 min-h-0 flex relative">
        <ItemPageContents
          item={item.body}
          org={org.body.org}
          itemsByOrg={itemsByOrg}
          initialDate={initialDate}
        />
      </div>
    </PageWrapper>
  );
}
