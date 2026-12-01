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
        <ItemCalendar
          className="h-full w-full"
          itemId={itemId}
          org={org}
          initialDate={initialDate}
        />
      </PageContentWrapper>
    </ResponsiveSidebar>
  );
}
