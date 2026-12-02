'use client';

import { Ban, EllipsisVertical, QrCode, Trash, Wrench } from 'lucide-react';
import { useGT } from 'gt-next';
import { Item } from '../../types/types';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '../ui/dropdown-menu';

type ReservationActionsProps = {
  item: Item;
  onSetLentOut: (isLentOut: boolean) => void;
  onEditItem: (edits: Partial<Pick<Item, 'is_available' | 'is_damaged'>>) => void;
  onShowQr?: () => void;
  onDelete?: () => void;
};

export function ReservationActions({
  item,
  onSetLentOut,
  onEditItem,
  onShowQr,
  onDelete
}: ReservationActionsProps) {
  const gt = useGT();
  return (
    <div className="flex items-center gap-2">
      <Button
        size="lg"
        variant={item.is_lent_out ? 'warning' : 'success'}
        className="flex-1"
        onClick={() => onSetLentOut(!item.is_lent_out)}
      >
        {item.is_lent_out ? gt('Return') : gt('Check out')}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              size="icon"
              variant="ghost"
              className="size-7 shrink-0 rounded-full hover:bg-black/15"
              aria-label={gt('More actions')}
            >
              <EllipsisVertical className="size-4" />
            </Button>
          }
        />
        <DropdownMenuContent className="min-w-48">
          <DropdownMenuGroup>
            <DropdownMenuItem
              className="flex justify-between whitespace-nowrap"
              onClick={() => onEditItem({ is_damaged: !item.is_damaged })}
            >
              {item.is_damaged ? gt('Set as repaired') : gt('Set as damaged')}
              <Wrench />
            </DropdownMenuItem>
            <DropdownMenuItem
              className="flex justify-between whitespace-nowrap"
              onClick={() => onEditItem({ is_available: !item.is_available })}
            >
              {item.is_available ? gt('Set as unavailable') : gt('Set as available')}
              <Ban />
            </DropdownMenuItem>
            {onShowQr !== undefined && (
              <DropdownMenuItem
                className="flex justify-between whitespace-nowrap"
                onClick={onShowQr}
              >
                {gt('QR code')}
                <QrCode />
              </DropdownMenuItem>
            )}
            {onDelete !== undefined && (
              <DropdownMenuItem
                variant="destructive"
                className="flex justify-between whitespace-nowrap"
                onClick={onDelete}
              >
                {gt('Delete')}
                <Trash />
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
