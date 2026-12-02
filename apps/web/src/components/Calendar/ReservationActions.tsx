'use client';

import { useState } from 'react';
import { Ban, EllipsisVertical, QrCode, Trash, Wrench } from 'lucide-react';
import { T, useGT } from 'gt-next';
import { Item, Reservation } from '../../types/types';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '../ui/dropdown-menu';
import { CheckoutConfirmDialog } from './CheckoutConfirmDialog';

type ReservationActionsProps = {
  item: Item;
  reservationEnd: Date;
  reservationStatus: Reservation['status'];
  borrowerName?: string;
  borrowerEmail?: string;
  onSetLentOut: (isLentOut: boolean) => void;
  onEditItem: (edits: Partial<Pick<Item, 'is_available' | 'is_damaged'>>) => void;
  onShowQr?: () => void;
  onDelete?: () => void;
};

export function ReservationActions({
  item,
  reservationEnd,
  reservationStatus,
  borrowerName,
  borrowerEmail,
  onSetLentOut,
  onEditItem,
  onShowQr,
  onDelete
}: ReservationActionsProps) {
  const gt = useGT();
  const [confirmingCheckout, setConfirmingCheckout] = useState(false);

  const isPast = reservationEnd.getTime() <= Date.now();
  const isCheckOut = !item.is_lent_out;
  const isRequest = reservationStatus === 'pending';

  return (
    <div className="flex items-center gap-2">
      <Button
        size="lg"
        variant={item.is_lent_out ? 'warning' : 'success'}
        className="flex-1"
        disabled={isCheckOut && (isPast || isRequest)}
        onClick={() => {
          if (isCheckOut) {
            setConfirmingCheckout(true);
          } else {
            onSetLentOut(false);
          }
        }}
      >
        {item.is_lent_out ? <T>Return</T> : <T>Check out</T>}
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
              {item.is_damaged ? <T>Set as repaired</T> : <T>Set as damaged</T>}
              <Wrench />
            </DropdownMenuItem>
            <DropdownMenuItem
              className="flex justify-between whitespace-nowrap"
              onClick={() => onEditItem({ is_available: !item.is_available })}
            >
              {item.is_available ? <T>Set as unavailable</T> : <T>Set as available</T>}
              <Ban />
            </DropdownMenuItem>
            {onShowQr !== undefined && (
              <DropdownMenuItem
                className="flex justify-between whitespace-nowrap"
                onClick={onShowQr}
              >
                <T>QR code</T>
                <QrCode />
              </DropdownMenuItem>
            )}
            {onDelete !== undefined && (
              <DropdownMenuItem
                variant="destructive"
                className="flex justify-between whitespace-nowrap"
                onClick={onDelete}
              >
                <T>Delete</T>
                <Trash />
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <CheckoutConfirmDialog
        open={confirmingCheckout}
        itemName={item.name}
        borrowerName={borrowerName}
        borrowerEmail={borrowerEmail}
        onConfirm={() => {
          setConfirmingCheckout(false);
          onSetLentOut(true);
        }}
        onCancel={() => setConfirmingCheckout(false)}
      />
    </div>
  );
}
