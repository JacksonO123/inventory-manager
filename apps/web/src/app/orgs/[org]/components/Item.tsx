import Link from 'next/link';
import { Org, Item as ItemType } from '../../../../types/types';
import { ItemActions } from './ItemActions';

type ItemProps = {
  item: ItemType;
  org: Org;
  onEditSubmit?: (item: ItemType) => void;
  onDelete?: (id: number) => void;
};

export function Item({ item, org, onEditSubmit, onDelete }: ItemProps) {
  return (
    <div className="flex flex-col border rounded-lg overflow-hidden w-fit max-w-72 duration-150 hover:scale-105">
      <Link href={`/item/${org.path}/${item.id}`} tabIndex={-1} aria-hidden="true">
        <div className="w-72 h-32 max-h-32 bg-linear-to-br from-primary to-primary/50">
          {/* image of item goes here */}
        </div>
      </Link>

      <div className="flex items-center">
        <Link href={`/item/${org.path}/${item.id}`} className="min-w-0 flex-1 py-2 pl-3 pr-2">
          <h1 className="font-medium text-lg text-ellipsis truncate" title={item.name}>
            {item.name}
          </h1>
          <p className="text-sm text-ellipsis truncate" title={item.description ?? undefined}>
            {item.description}
          </p>
        </Link>
        {onEditSubmit && onDelete && item.id !== -1 && (
          <ItemActions item={item} onEditSubmit={onEditSubmit} onDelete={onDelete} />
        )}
      </div>
    </div>
  );
}
