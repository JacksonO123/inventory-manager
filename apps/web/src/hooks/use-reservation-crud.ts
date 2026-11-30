import { toast } from '../components/ui/toast';
import { dedupeReservations, tsrErrorMessage } from '../utils/utils';
import { Reservation, ReservationWithOptionalBorrowerName, ServerErrorRes } from '../types/types';
import { tsr } from '../server/tsr';
import { useReservationsFor } from './use-reservations-for';
import { useReservations } from '../stores/reservations';

export function useReservationCrudForItem(orgId: number, itemId: number) {
  const { reservations, tempReservation, addReservation, setTempReservation, setReservations } =
    useReservationsFor(itemId);

  async function handleAddReservation(
    reservation: Reservation,
    borrowerEmail: string
  ): Promise<ServerErrorRes<string>> {
    const res = await tsr.reservation.addReservation.mutate({
      body: {
        orgId: orgId,
        itemId: itemId,
        borrowerEmail,
        event: reservation
      }
    });

    if (res.status === 200) {
      if (tempReservation !== null) {
        addReservation(res.body);
        setTempReservation(null);
      }

      toast.add({
        type: 'success',
        title: 'Successfully added item reservation'
      });
      return { status: 'success', body: res.body.id };
    }

    toast.add({
      type: 'error',
      title: tsrErrorMessage(res.body, 'Failed to add item reservation')
    });

    return { status: 'error' };
  }

  async function updateReservation(
    reservationId: string,
    start: Date,
    end: Date
  ): Promise<boolean> {
    const target = reservations.find((reservation) => reservation.id === reservationId);
    if (target === undefined) return false;

    const prev = { start: target.start, end: target.end };

    setReservations((reservations) =>
      reservations.map((reservation) =>
        reservation.id === reservationId ? { ...reservation, start, end } : reservation
      )
    );

    const res = await tsr.reservation.updateReservation.mutate({
      body: { itemId: itemId, reservationId: Number(reservationId), start, end }
    });

    if (res.status !== 200) {
      setReservations((reservations) =>
        reservations.map((reservation) =>
          reservation.id === reservationId
            ? { ...reservation, start: prev.start, end: prev.end }
            : reservation
        )
      );

      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to update reservation')
      });

      return false;
    }

    toast.add({
      type: 'success',
      title: 'Successfully updated reservation'
    });

    return true;
  }

  async function deleteReservation(reservationId: string): Promise<boolean> {
    const target = reservations.find((reservation) => reservation.id === reservationId);
    if (target === undefined) return false;

    setReservations((reservations) =>
      reservations.filter((reservation) => reservation.id !== reservationId)
    );

    const res = await tsr.reservation.deleteReservation.mutate({
      body: { itemId: itemId, reservationId: Number(reservationId) }
    });

    if (res.status !== 200) {
      setReservations((reservations) => [...reservations, target]);
      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to delete reservation')
      });
      return false;
    }

    toast.add({
      type: 'success',
      title: 'Successfully deleted reservation'
    });

    return true;
  }

  async function fetchReservationsBetweenDates(start: Date, end: Date) {
    const fetched = await tsr.reservation.getByItemIdAndOrgPathBetweenDates.mutate({
      params: { orgId: orgId, itemId: itemId },
      body: { start, end }
    });
    if (fetched.status !== 200) {
      toast.add({
        type: 'error',
        title: 'Failed to fetch reservations for calendar'
      });
      return;
    }

    const fetchedReservations = fetched.body;

    setReservations((prev) =>
      Object.values(
        [...prev, ...fetchedReservations].reduce(
          (acc, curr) => {
            acc[curr.id] = curr;
            return acc;
          },
          {} as Record<string, ReservationWithOptionalBorrowerName>
        )
      )
    );
  }

  return {
    addReservation: handleAddReservation,
    fetchReservationsBetweenDates,
    updateReservation,
    deleteReservation
  };
}

export function useReservationCrudForOrg(orgId: number) {
  const { setReservations, setReservationsFor, setStatus, remove } = useReservations();

  async function fetchReservationsBetweenDates(start: Date, end: Date) {
    const fetched = await tsr.reservation.getWithOrgIdBetweenDates.mutate({
      params: { orgId: orgId },
      body: { start, end }
    });
    if (fetched.status !== 200) {
      toast.add({
        type: 'error',
        title: 'Failed to fetch reservations for calendar'
      });
      return;
    }

    const fetchedReservations = fetched.body;

    setReservations((prev) => {
      const fetchedByItem: Record<number, ReservationWithOptionalBorrowerName[]> = {};
      for (const reservation of fetchedReservations) {
        (fetchedByItem[reservation.itemId] ??= []).push(reservation);
      }

      const next: Record<number, ReservationWithOptionalBorrowerName[]> = { ...prev };
      for (const [itemId, itemReservations] of Object.entries(fetchedByItem)) {
        const id = Number(itemId);
        next[id] = dedupeReservations([...(next[id] ?? []), ...itemReservations]);
      }
      return next;
    });
  }

  async function accept(itemId: number, reservationId: string) {
    setStatus(itemId, reservationId, 'accepted');

    const res = await tsr.reservation.accept.mutate({
      body: {
        itemId,
        reservationId: Number(reservationId)
      }
    });

    if (res.status !== 200) {
      setStatus(itemId, reservationId, 'pending');
      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to accept reservation')
      });
    } else {
      toast.add({
        type: 'success',
        title: 'Successfully accepted reservation'
      });
    }
  }

  async function reject(itemId: number, reservationId: string) {
    setStatus(itemId, reservationId, 'canceled');

    const res = await tsr.reservation.reject.mutate({
      body: {
        itemId,
        reservationId: Number(reservationId)
      }
    });

    if (res.status !== 200) {
      setStatus(itemId, reservationId, 'pending');
      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to reject reservation')
      });
    } else {
      remove(itemId, reservationId);
      toast.add({
        type: 'success',
        title: 'Successfully reject reservation'
      });
    }
  }

  async function cancel(reservation: ReservationWithOptionalBorrowerName) {
    remove(reservation.itemId, reservation.id);

    const res = await tsr.reservation.deleteReservation.mutate({
      body: { itemId: reservation.itemId, reservationId: Number(reservation.id) }
    });

    if (res.status !== 200) {
      setReservationsFor(reservation.itemId, (current) => [...current, reservation]);
      toast.add({
        type: 'error',
        title: tsrErrorMessage(res.body, 'Failed to cancel reservation')
      });
      return false;
    }

    toast.add({ type: 'success', title: 'Reservation canceled' });
    return true;
  }

  return { fetchReservationsBetweenDates, accept, reject, cancel };
}
