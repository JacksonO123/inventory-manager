import { create } from 'zustand';
import { Item } from '../types/types';

type ItemsState = {
  items: Record<number, Item[]>;
};

type ItemsActions = {
  setItems: (items: Record<number, Item[]>) => void;
  setItemsFor: (orgId: number, items: Item[] | ((items: Item[]) => Item[])) => void;
  mergeItems: (items: Record<number, Item[]>) => void;
};

export const useItems = create<ItemsState & ItemsActions>((set) => ({
  items: {},
  setItems: (items) => set({ items }),
  setItemsFor: (orgId, items) =>
    set((state) => ({
      items: {
        ...state.items,
        [orgId]: typeof items === 'function' ? items(state.items[orgId] ?? []) : items
      }
    })),
  mergeItems: (items) =>
    set((state) => {
      const next: Record<number, Item[]> = { ...state.items };

      for (const [orgIdStr, orgItems] of Object.entries(items)) {
        const orgId = Number(orgIdStr);
        const existing: Item[] = next[orgId] ?? [];
        const byId = new Map<number, Item>(existing.map((item) => [item.id, item]));

        for (const item of orgItems) {
          byId.set(item.id, item);
        }

        next[orgId] = [...byId.values()];
      }

      return { items: next };
    })
}));
