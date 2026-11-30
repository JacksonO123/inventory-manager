import { useMemo } from 'react';
import { useReservations } from '../stores/reservations';
import { upcomingReservationsFor } from '../utils/utils';

/**
 * The signed-in user's reservations in one org that have not ended, soonest first. Only covers
 * what has been loaded into the store (the org page's initial window plus any range the
 * calendar has fetched).
 */
export function useMyReservations(userId: string | null, orgId: number) {
  const { reservations } = useReservations();

  return useMemo(
    () =>
      userId === null
        ? []
        : upcomingReservationsFor(Object.values(reservations).flat(), userId, orgId),
    [reservations, userId, orgId]
  );
}
