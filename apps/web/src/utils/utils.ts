import { Item, Org, Reservation } from '../types/types';
import { HTTPStatusCode } from '@ts-rest/core';

export function tsrErrorMessage(body: unknown, fallback: string): string {
  if (typeof body === 'object' && body !== null && 'message' in body) {
    const message = (body as { message: unknown }).message;
    if (typeof message === 'string' && message.length > 0) {
      return message;
    }
  }
  return fallback;
}

export function groupItems(info: { org: Org; items: Item[] }[]): Record<number, Item[]>;
export function groupItems(info: { orgId: number; items: Item[] }[]): Record<number, Item[]>;
export function groupItems(
  info: ({ org: Org; items: Item[] } | { orgId: number; items: Item[] })[]
): Record<number, Item[]> {
  return info.reduce(
    (acc, curr) => {
      const orgId = 'orgId' in curr ? curr.orgId : curr.org.id;
      acc[orgId] = curr.items;
      return acc;
    },
    {} as Record<number, Item[]>
  );
}

export function extractBodyOrDefault<T>(
  response: { status: 200; body: T } | { status: Exclude<HTTPStatusCode, 200>; body: unknown },
  defaultValue: T
): T {
  if (response.status === 200) {
    return response.body;
  }

  return defaultValue;
}

export function dedupeReservations(reservations: Reservation[]) {
  return Object.values(
    reservations.reduce(
      (acc, curr) => {
        acc[curr.id] = curr;
        return acc;
      },
      {} as Record<string, Reservation>
    )
  );
}

/**
 * Reservations in `orgId` borrowed by `userId` that have not ended yet, soonest first.
 * Canceled reservations are left out.
 */
export function upcomingReservationsFor<T extends Reservation>(
  reservations: T[],
  userId: string,
  orgId: number,
  now: Date = new Date()
): T[] {
  return reservations
    .filter(
      (reservation) =>
        reservation.orgId === orgId &&
        reservation.borrower === userId &&
        reservation.status !== 'canceled' &&
        reservation.end > now
    )
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Groups reservations into a record keyed by item id, the shape the reservations store uses. */
export function groupReservationsByItem<T extends Reservation>(
  reservations: T[]
): Record<number, T[]> {
  return reservations.reduce(
    (acc, curr) => {
      (acc[curr.itemId] ??= []).push(curr);
      return acc;
    },
    {} as Record<number, T[]>
  );
}
