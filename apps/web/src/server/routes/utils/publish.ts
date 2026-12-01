import { pool } from '../../db';
import {
  RESERVATION_EVENTS_CHANNEL,
  type ReservationEvent,
  type ReservationEventType
} from '@invm/api-contracts/schemas';
import type { ReservationWithOptionalBorrowerName } from '../../../types/types';

export function buildReservationEvent(
  type: ReservationEventType,
  orgId: number,
  itemId: number,
  reservation: ReservationWithOptionalBorrowerName
): ReservationEvent {
  return { type, orgId, itemId, reservation };
}

export async function publishReservationEvent(event: ReservationEvent) {
  try {
    await pool.query('SELECT pg_notify($1, $2)', [
      RESERVATION_EVENTS_CHANNEL,
      JSON.stringify(event)
    ]);
  } catch (err) {
    console.error('[publish] failed to publish reservation event', err);
  }
}
