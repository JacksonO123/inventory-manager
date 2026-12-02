'use client';

import { useEffect } from 'react';
import { Item } from '../../types/types';
import { useItems } from '../items';
import { tsr } from '../../server/tsr';
import { extractBodyOrDefault, groupItems } from '../../utils/utils';

type InitItemsProps = {
  items: Record<number, Item[]>;
  source: 'all' | 'member';
};

export function InitItems({ items, source }: InitItemsProps) {
  const { mergeItems } = useItems();

  useEffect(() => {
    mergeItems(items);

    let cancelled = false;
    (async () => {
      let grouped: Record<number, Item[]>;
      if (source === 'all') {
        const res = await tsr.item.getAll.query();
        if (cancelled) return;
        grouped = groupItems(extractBodyOrDefault(res, []));
      } else {
        const res = await tsr.organizations.getInfoForAdmin.query();
        if (cancelled) return;
        grouped = groupItems(extractBodyOrDefault(res, []));
      }
      mergeItems(grouped);
    })().catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
