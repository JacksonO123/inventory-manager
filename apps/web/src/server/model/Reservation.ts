import { reservationTable, orgTable, user } from '@invm/inventory-db-utils';
import { ReservationWithOptionalBorrowerDetails, PartialReservation } from '../../types/types';
import { db } from '../db';
import { HttpError } from '../errors';
import { z } from 'zod';
import { reservationStatusEnum } from '@invm/api-contracts/schemas';
import { and, eq, gt, lt, ne } from 'drizzle-orm';

function overlapsWindow(start: Date, end: Date) {
  return and(lt(reservationTable.start, end), gt(reservationTable.end, start));
}

export class Reservation {
  values: ReservationWithOptionalBorrowerDetails;

  constructor(values: ReservationWithOptionalBorrowerDetails) {
    this.values = values;
  }

  /// null return means reservation conflicts with existing reservations
  static async create(
    partialReservation: PartialReservation,
    borrowerId: string,
    status: z.infer<typeof reservationStatusEnum>
  ) {
    const conflicts = await db
      .select({ id: reservationTable.id })
      .from(reservationTable)
      .where(
        and(
          eq(reservationTable.itemId, partialReservation.itemId),
          ne(reservationTable.status, 'canceled'),
          overlapsWindow(partialReservation.start, partialReservation.end)
        )
      );

    if (conflicts.length > 0) {
      // returning null meaning aborted due to time conflict
      return null;
    }

    const [res] = await db
      .insert(reservationTable)
      .values({
        status: status,
        borrower: borrowerId,
        ...partialReservation
      })
      .returning();

    const { id, ...others } = res!;
    const newEvent = { ...others, id: id + '' };
    return new Reservation(newEvent);
  }

  static async getById(reservationId: number) {
    const [res] = await db
      .select()
      .from(reservationTable)
      .where(eq(reservationTable.id, reservationId));

    if (res === undefined) {
      return null;
    }

    const { id, ...others } = res;
    return new Reservation({ ...others, id: id + '' });
  }

  static async getByIdAndItem(itemId: number, reservationId: number) {
    const [res] = await db
      .select()
      .from(reservationTable)
      .where(and(eq(reservationTable.id, reservationId), eq(reservationTable.itemId, itemId)));

    if (res === undefined) {
      return null;
    }

    const { id, ...others } = res;
    return new Reservation({ ...others, id: id + '' });
  }

  static async update(
    itemId: number,
    reservationId: number,
    start: Date,
    end: Date,
    status?: z.infer<typeof reservationStatusEnum>
  ): Promise<Reservation | null> {
    const conflicts = await db
      .select({ id: reservationTable.id })
      .from(reservationTable)
      .where(
        and(
          eq(reservationTable.itemId, itemId),
          ne(reservationTable.id, reservationId),
          ne(reservationTable.status, 'canceled'),
          overlapsWindow(start, end)
        )
      );

    if (conflicts.length > 0) {
      // returning null meaning aborted due to time conflict
      return null;
    }

    const set = status === undefined ? { start, end } : { start, end, status };

    const [res] = await db
      .update(reservationTable)
      .set(set)
      .where(and(eq(reservationTable.id, reservationId), eq(reservationTable.itemId, itemId)))
      .returning();

    if (res === undefined) {
      throw new HttpError(404, 'Reservation not found');
    }

    const { id, ...others } = res;
    return new Reservation({ ...others, id: id + '' });
  }

  static async cancel(itemId: number, reservationId: number) {
    const [res] = await db
      .update(reservationTable)
      .set({ status: 'canceled' })
      .where(and(eq(reservationTable.id, reservationId), eq(reservationTable.itemId, itemId)))
      .returning({ id: reservationTable.id });
    if (res === undefined) {
      throw new HttpError(404, 'Reservation not found');
    }
  }

  static async accept(itemId: number, reservationId: number) {
    const [res] = await db
      .update(reservationTable)
      .set({ status: 'accepted' })
      .where(
        and(
          eq(reservationTable.id, reservationId),
          eq(reservationTable.itemId, itemId),
          eq(reservationTable.status, 'pending')
        )
      )
      .returning({ id: reservationTable.id });
    if (res === undefined) {
      throw new HttpError(404, 'Reservation not found');
    }
  }

  static async reject(itemId: number, reservationId: number) {
    const [res] = await db
      .update(reservationTable)
      .set({ status: 'canceled' })
      .where(
        and(
          eq(reservationTable.id, reservationId),
          eq(reservationTable.itemId, itemId),
          eq(reservationTable.status, 'pending')
        )
      )
      .returning({ id: reservationTable.id });
    if (res === undefined) {
      throw new HttpError(404, 'Reservation not found');
    }
  }

  static async getByOrgIdBetweenDates(orgId: number, start: Date, end: Date) {
    const res = await db
      .select({
        reservations: reservationTable,
        borrowerName: user.name,
        borrowerEmail: user.email
      })
      .from(reservationTable)
      .leftJoin(user, eq(reservationTable.borrower, user.id))
      .where(
        and(
          eq(reservationTable.orgId, orgId),
          ne(reservationTable.status, 'canceled'),
          overlapsWindow(start, end)
        )
      );

    return res.map(({ reservations, borrowerName, borrowerEmail }) => ({
      ...reservations,
      borrowerName: borrowerName ?? undefined,
      borrowerEmail: borrowerEmail ?? undefined
    }));
  }

  static async getByItemIdAndOrgIdBetweenDates(
    orgId: number,
    itemId: number,
    start: Date,
    end: Date
  ) {
    const res = await db
      .select({
        reservations: reservationTable,
        borrowerName: user.name,
        borrowerEmail: user.email
      })
      .from(reservationTable)
      .leftJoin(user, eq(reservationTable.borrower, user.id))
      .where(
        and(
          eq(reservationTable.itemId, itemId),
          eq(reservationTable.orgId, orgId),
          ne(reservationTable.status, 'canceled'),
          overlapsWindow(start, end)
        )
      );

    return res.map(({ reservations, borrowerName, borrowerEmail }) => ({
      ...reservations,
      borrowerName: borrowerName ?? undefined,
      borrowerEmail: borrowerEmail ?? undefined
    }));
  }

  static async getAllByOrgPath(orgPath: string) {
    const res = await db
      .select({
        reservation: reservationTable,
        borrowerName: user.name,
        borrowerEmail: user.email
      })
      .from(reservationTable)
      .innerJoin(orgTable, and(eq(reservationTable.orgId, orgTable.id), eq(orgTable.path, orgPath)))
      .leftJoin(user, eq(reservationTable.borrower, user.id))
      .where(ne(reservationTable.status, 'canceled'));
    return res.map(
      ({ reservation, borrowerName, borrowerEmail }) =>
        new Reservation({
          ...reservation,
          id: reservation.id + '',
          borrowerName: borrowerName ?? undefined,
          borrowerEmail: borrowerEmail ?? undefined
        })
    );
  }
}
