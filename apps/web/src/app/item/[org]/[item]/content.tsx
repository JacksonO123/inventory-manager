'use client';

import { T, Var, useGT } from 'gt-next';
import { ItemCalendar } from '../../../../components/Calendar';
import { Item, Org } from '../../../../types/types';
import { OrgSidebar } from '../../../../components/OrgSidebar';
import { PageContentWrapper } from '../../../../components/PageContentWrapper';
import { ResponsiveSidebar } from '../../../../components/ResponsiveSidebar';
import { BackLink } from '../../../../components/BackLink';

type ItemPageContentsProps = {
  itemId: number;
  org: Org;
  itemsByOrg: Record<number, Item[]>;
  initialDate?: Date;
};

export function ItemPageContents({ itemId, org, itemsByOrg, initialDate }: ItemPageContentsProps) {
  const gt = useGT();
  const itemName =
    itemsByOrg[org.id]?.find((item) => item.id === itemId)?.name ?? gt('Unknown');

  return (
    <ResponsiveSidebar
      sidebar={
        <OrgSidebar
          current={org.path}
          itemsByOrg={itemsByOrg}
          currentItem={{ orgPath: org.path, itemId }}
        />
      }
    >
      <PageContentWrapper>
        <div className="flex flex-col h-full gap-4">
          <BackLink href={`/orgs/${org.path}`}>
            <T>
              <Var>{itemName}</Var>'s org
            </T>
          </BackLink>
          <h1 className="text-3xl font-medium">{itemName}</h1>
          <ItemCalendar
            className="h-full w-full"
            itemId={itemId}
            org={org}
            initialDate={initialDate}
          />
        </div>
      </PageContentWrapper>
    </ResponsiveSidebar>
  );
}
