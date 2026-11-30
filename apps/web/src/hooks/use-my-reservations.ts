import { useMemo } from 'react';
import { toast } from '../components/ui/toast';
import { tsr } from '../server/tsr';
import { useReservations } from '../stores/reservations';
import { ReservationWithOptionalBorrowerName } from '../types/types';
import { tsrErrorMessage, upcomingReservationsFor } from '../utils/utils';

/**
 * The signed-in user's reservations from the reservations store that have not ended, soonest
 * first. Only covers what has been loaded into the store (the org page's initial window plus
 * any range the calendar has fetched).
 */
export function useMyReservations(userId: string | null) {
  const { reservations } = useReservations();

  return useMemo(
    () =>
      userId === null ? [] : upcomingReservationsFor(Object.values(reservations).flat(), userId),
    [reservations, userId]
  );
}

/**
 * Cancels one of the user's own reservations. Removes it from the store right away and puts it
 * back if the server refuses. The server allows this for the borrower and for admins.
 */
export function useCancelReservation() {
  const remove = useReservations((state) => state.remove);
  const setReservationsFor = useReservations((state) => state.setReservationsFor);

  return async function cancel(reservation: ReservationWithOptionalBorrowerName) {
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
  };
}
