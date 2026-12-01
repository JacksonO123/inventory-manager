'use client';

import { ItemCalendar } from '../../../../components/Calendar';
import { Item, Org } from '../../../../types/types';
import { OrgSidebar } from '../../../../components/OrgSidebar';
import { PageContentWrapper } from '../../../../components/PageContentWrapper';
import { ResponsiveSidebar } from '../../../../components/ResponsiveSidebar';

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
          <h1 className="text-3xl font-medium">
            {itemsByOrg[org.id]?.find((item) => item.id === itemId)?.name}
          </h1>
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
