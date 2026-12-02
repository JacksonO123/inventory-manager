import Link from 'next/link';
import { useId, useMemo } from 'react';
import { useGT } from 'gt-next';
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
import { Item, Org, ReservationWithOptionalBorrowerName } from '../../../../../types/types';
import { ReservationCard } from '../ReservationRequestPreview';

type MyReservationsProps = {
  org: Org;
  reservations: ReservationWithOptionalBorrowerName[];
  items: Item[];
};

export function MyReservations({ org, reservations, items }: MyReservationsProps) {
  const gt = useGT();
  const listId = useId();
  const { setCanceled } = useReservationCrudForOrg(org.id);
  const itemNames = useMemo(
    () => new Map(items.map((item) => [item.id, item.name] as const)),
    [items]
  );

  if (reservations.length === 0) {
    return (
      <span className="text-muted-foreground mt-8 self-center">
        {gt('No upcoming reservations. Pick an item from the Items tab to reserve it.')}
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
              {itemNames.get(reservation.itemId) ?? gt('Item {id}', { id: reservation.itemId })}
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

function StatusBadge({ status }: { status: ReservationWithOptionalBorrowerName['status'] }) {
  const gt = useGT();
  if (status === 'pending') {
    return (
      <Badge
        variant="outline"
        title={gt('Longer than the free limit; waiting for an admin')}
      >
        {gt('Awaiting approval')}
      </Badge>
    );
  }

  if (status === 'canceled') {
    return <Badge variant="destructive">{gt('Canceled')}</Badge>;
  }

  return <Badge className="bg-green-100 text-green-800">{gt('Confirmed')}</Badge>;
}

function CancelButton({ onConfirm }: { onConfirm: () => void }) {
  const gt = useGT();
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline">{gt('Cancel')}</Button>} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{gt('Cancel this reservation?')}</DialogTitle>
          <DialogDescription>{gt('The item will be free for others to book.')}</DialogDescription>
        </DialogHeader>
        <div className="flex gap-4">
          <DialogClose
            render={
              <Button variant="outline" className="flex-1">
                {gt('Keep it')}
              </Button>
            }
          />
          <DialogClose
            render={
              <Button variant="destructive" className="flex-1" onClick={onConfirm}>
                {gt('Cancel reservation')}
              </Button>
            }
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
