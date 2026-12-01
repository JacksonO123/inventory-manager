import { z } from 'zod';
import { reservationSchema } from './web';

export const RESERVATION_EVENTS_CHANNEL = 'reservation_events';

export const reservationEventTypeEnum = z.enum(['created', 'updated', 'deleted', 'status-changed']);

export type ReservationEventType = z.infer<typeof reservationEventTypeEnum>;

export const reservationEventSchema = z.object({
  type: reservationEventTypeEnum,
  orgId: z.number().int().gte(0),
  itemId: z.number().int().gte(0),
  reservation: reservationSchema
});

export type ReservationEvent = z.infer<typeof reservationEventSchema>;
