import Link from 'next/link';
import { Org, Item as ItemType } from '../../../../types/types';
import { ItemActions } from './ItemActions';
import { cn } from 'cn';

type ItemProps = {
  item: ItemType;
  org: Org;
  onEditSubmit?: (item: ItemType) => void;
  onDelete?: (id: number) => void;
};

export function Item({ item, org, onEditSubmit, onDelete }: ItemProps) {
  const showActions = onEditSubmit && onDelete && item.id !== -1;
  return (
    <div className="relative flex flex-col border rounded-lg overflow-hidden w-full duration-150 hover:scale-105 max-w-100">
      <Link href={`/item/${org.path}/${item.id}`} className="flex flex-col">
        <div
          className={cn(
            'w-full h-36 max-h-36',
            item.svgDataUrl === null && 'bg-linear-to-br from-primary to-primary/50'
          )}
        >
          {item.svgDataUrl && (
            <img src={item.svgDataUrl} alt={item.name} className="h-full w-full object-cover" />
          )}
        </div>
        <div className="flex items-center">
          <div className="min-w-0 flex-1 py-2 pl-3 pr-2">
            <h1 className="font-medium text-lg text-ellipsis truncate" title={item.name}>
              {item.name}
            </h1>
            <p className="text-sm text-ellipsis truncate h-5" title={item.description ?? undefined}>
              {item.description}
            </p>
          </div>
          {showActions && <div className="size-9 shrink-0" aria-hidden="true" />}
        </div>
      </Link>
      {showActions && (
        <div className="absolute bottom-1 right-1">
          <ItemActions item={item} onEditSubmit={onEditSubmit} onDelete={onDelete} />
        </div>
      )}
    </div>
  );
}
