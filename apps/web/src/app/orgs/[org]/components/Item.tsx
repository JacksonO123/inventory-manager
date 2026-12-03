import Link from 'next/link';
import { Org, Item as ItemType } from '../../../../types/types';
import { ItemActions } from './ItemActions';
import { Badge } from '../../../../components/ui/badge';
import { T } from 'gt-next';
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
      <Link href={`/orgs/${org.path}/${item.id}`} className="flex flex-col">
        <div
          className={cn(
            'relative z-10 w-full h-36 max-h-36 shadow-[0_0px_8px_-2px_rgba(0,0,0,0.25)]',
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
      <div className="pointer-events-none absolute top-1 right-1 flex gap-1">
        {item.is_damaged && (
          <Badge variant="destructive" className="bg-red-300/70 text-black backdrop-blur-sm z-50">
            <T>Damaged</T>
          </Badge>
        )}
        <Badge
          variant={item.is_available ? 'success' : 'secondary'}
          className={cn(
            'backdrop-blur-sm bg-emerald-300 dark:text-black z-50',
            item.is_available && 'bg-green-500/40 text-black'
          )}
        >
          {item.is_available ? <T>Available</T> : <T>Not available</T>}
        </Badge>
      </div>
      {showActions && (
        <div className="absolute bottom-1 right-1">
          <ItemActions item={item} onEditSubmit={onEditSubmit} onDelete={onDelete} />
        </div>
      )}
    </div>
  );
}
