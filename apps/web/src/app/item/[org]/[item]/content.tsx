'use client';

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
          {/* the org page has the item list, calendar and the user's reservations */}
          <BackLink href={`/orgs/${org.path}`} className="-ml-2 self-start">
            {org.name}
          </BackLink>
          <h1 className="text-3xl font-medium -mt-2">
            {itemsByOrg[org.id]?.find((item) => item.id === itemId)?.name}
          </h1>
          <ItemCalendar
            className="min-h-0 w-full flex-1"
            itemId={itemId}
            org={org}
            initialDate={initialDate}
          />
        </div>
      </PageContentWrapper>
    </ResponsiveSidebar>
  );
}
