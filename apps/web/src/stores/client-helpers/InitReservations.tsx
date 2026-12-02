'use client';

import { useEffect } from 'react';
import { ReservationWithOptionalBorrowerDetails } from '../../types/types';
import { useReservations } from '../reservations';

type InitReservationsProps = {
  reservations: Record<number, ReservationWithOptionalBorrowerDetails[]>;
};

export function InitReservations({ reservations }: InitReservationsProps) {
  const { setReservations } = useReservations();

  useEffect(() => {
    setReservations(reservations);
  }, []);

  return null;
}
