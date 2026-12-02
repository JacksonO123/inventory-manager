import Link from 'next/link';
import { useId, useMemo } from 'react';
import { T, Var, useGT } from 'gt-next';
import { Badge } from '../../../../../components/ui/badge';
import { Button } from '../../../../../components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '../../../../../components/ui/dialog';
import { useReservationCrudForOrg } from '../../../../../hooks/use-reservation-crud';
import { Item, Org, ReservationWithOptionalBorrowerDetails } from '../../../../../types/types';
import { ReservationCard } from '../ReservationRequestPreview';

type MyReservationsProps = {
  org: Org;
  reservations: ReservationWithOptionalBorrowerDetails[];
  items: Item[];
};

export function MyReservations({ org, reservations, items }: MyReservationsProps) {
  const listId = useId();
  const { setCanceled } = useReservationCrudForOrg(org.id);
  const itemNames = useMemo(
    () => new Map(items.map((item) => [item.id, item.name] as const)),
    [items]
  );

  if (reservations.length === 0) {
    return (
      <span className="text-muted-foreground mt-8 self-center">
        <T>No upcoming reservations. Pick an item from the Items tab to reserve it.</T>
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {reservations.map((reservation, index) => (
        <ReservationCard
          key={`my-reservation-${index}-${listId}`}
          reservation={reservation}
          title={
            <Link href={`/item/${org.path}/${reservation.itemId}`} className="hover:underline">
              {itemNames.get(reservation.itemId) ?? (
                <T>
                  Item <Var>{reservation.itemId}</Var>
                </T>
              )}
            </Link>
          }
          actions={
            <>
              <StatusBadge status={reservation.status} />
              <CancelButton onConfirm={() => setCanceled(reservation)} />
            </>
          }
        />
      ))}
    </div>
  );
}

function StatusBadge({ status }: { status: ReservationWithOptionalBorrowerDetails['status'] }) {
  const gt = useGT();
  if (status === 'pending') {
    return (
      <Badge variant="outline" title={gt('Longer than the free limit; waiting for an admin')}>
        <T>Awaiting approval</T>
      </Badge>
    );
  }

  if (status === 'canceled') {
    return (
      <Badge variant="destructive">
        <T>Canceled</T>
      </Badge>
    );
  }

  return (
    <Badge className="bg-green-100 text-green-800">
      <T>Confirmed</T>
    </Badge>
  );
}

function CancelButton({ onConfirm }: { onConfirm: () => void }) {
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button variant="outline">
            <T>Cancel</T>
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <T>Cancel this reservation?</T>
          </DialogTitle>
          <DialogDescription>
            <T>The item will be free for others to book.</T>
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-4">
          <DialogClose
            render={
              <Button variant="outline" className="flex-1">
                <T>Keep it</T>
              </Button>
            }
          />
          <DialogClose
            render={
              <Button variant="destructive" className="flex-1" onClick={onConfirm}>
                <T>Cancel reservation</T>
              </Button>
            }
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
