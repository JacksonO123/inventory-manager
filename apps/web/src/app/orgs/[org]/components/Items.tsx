import { useId } from 'react';
import { Org } from '../../../../types/types';
import { Item } from './Item';
import { Item as ItemType } from '../../../../types/types';

type ItemsProps = {
  items: ItemType[];
  org: Org;
  onEditSubmit?: (item: ItemType) => void;
  onDelete?: (id: number) => void;
};

export function Items({ items, org, onEditSubmit, onDelete }: ItemsProps) {
  const listId = useId();

  return (
    <div className="grid gap-6 grid-cols-[repeat(auto-fill,minmax(min(288px,100%),1fr))]">
      {items.length === 0 && <span className="text-muted-foreground mt-8">No Items</span>}
      {items.map((item, index) => (
        <Item
          item={item}
          org={org}
          onEditSubmit={onEditSubmit}
          onDelete={onDelete}
          key={`item-${index}-${listId}`}
        />
      ))}
    </div>
  );
}
