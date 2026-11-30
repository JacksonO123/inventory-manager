import { redirect } from 'next/navigation';
import { auth } from '../../../../server/auth';
import { ItemPageContents } from './content';
import { tsrFactory } from '../../../../server/tsr-factory';
import { headers } from 'next/headers';
import { z } from 'zod';
import { PageContentWrapper } from '../../../../components/PageContentWrapper';
import { PageHeader } from '../../../../components/PageHeader';
import { PageWrapper } from '../../../../components/PageWrapper';
import { ErrorCardPage } from '../../../../components/ErrorCardPage';
import { getGT } from 'gt-next/server';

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
    const gt = await getGT();
    return <div>{gt('Invalid item id')}</div>;
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (session === null) {
    redirect('/');
  }

  const tsr = await tsrFactory();
  const [org, item] = await Promise.all([
    tsr.organizations.getByPath.query({ params: { path: orgPath } }),
    tsr.item.getByIdAndOrgPath.query({
      params: { id: itemIdParseRes.data, orgPath }
    })
  ]);

  if (item.status !== 200 || org.status !== 200 || org.body.org === null) {
    const gt = await getGT();
    return (
      <ErrorCardPage title={gt('Item not found')}>{gt('That item could not be found')}</ErrorCardPage>
    );
  }

  return (
    <PageWrapper>
      <PageHeader />
      <PageContentWrapper>
        <ItemPageContents item={item.body} org={org.body.org} initialDate={initialDate} />
      </PageContentWrapper>
    </PageWrapper>
  );
}
