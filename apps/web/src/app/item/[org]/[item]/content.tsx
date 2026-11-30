'use client';

import { ItemCalendar } from '../../../../components/Calendar';
import { Item, Org } from '../../../../types/types';
import { OrgSidebar } from '../../../../components/OrgSidebar';
import { PageContentWrapper } from '../../../../components/PageContentWrapper';

type ItemPageContentsProps = {
  item: Item;
  org: Org;
  itemsByOrg: Record<number, Item[]>;
  initialDate?: Date;
};

export function ItemPageContents({ item, org, itemsByOrg, initialDate }: ItemPageContentsProps) {
  return (
    <>
      <OrgSidebar
        current={org.path}
        itemsByOrg={itemsByOrg}
        currentItem={{ orgPath: org.path, itemId: item.id }}
      />
      <PageContentWrapper>
        <ItemCalendar className="h-full w-full" item={item} org={org} initialDate={initialDate} />
      </PageContentWrapper>
    </>
  );
}
