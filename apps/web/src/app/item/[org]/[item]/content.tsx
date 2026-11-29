'use client';

import { ItemCalendar } from '../../../../components/Calendar';
import { Item, Org } from '../../../../types/types';

type ItemPageContentsProps = {
  item: Item;
  org: Org;
  initialDate?: Date;
};

export function ItemPageContents({ item, org, initialDate }: ItemPageContentsProps) {
  return <ItemCalendar className="h-full w-full" item={item} org={org} initialDate={initialDate} />;
}
