/**
 * @jest-environment node
 */
import { Reservation } from './Reservation';
import { fakeDb } from './fake-db';
import { reservationTable } from '@invm/inventory-db-utils';

jest.mock('../db', () => ({ db: require('./fake-db').fakeDb.db }));

const start = new Date('2026-01-01T00:00:00Z');
const end = new Date('2026-01-01T01:00:00Z');
const partial = { orgId: 1, itemId: 1, start, end, allDay: false };

afterEach(() => {
  jest.clearAllMocks();
  fakeDb.clear();
});

describe('Reservation.create', () => {
  it('checks for conflicts scoped to the item, excluding canceled, with a time-overlap window', async () => {
    fakeDb.queue([{ id: 99 }]); // conflict found

    await expect(Reservation.create(partial, 'u1', 'pending')).resolves.toBeNull();

    // The conflict query must be scoped to this item, ignore canceled rows, and
    // match any reservation whose [start, end] overlaps the requested window.
    expect(fakeDb.render(fakeDb.lastWhere)).toEqual({
      sql: '("reservation"."item_id" = $1 and "reservation"."status" <> $2 and ("reservation"."start" < $3 and "reservation"."end" > $4))',
      params: [1, 'canceled', end.toISOString(), start.toISOString()]
    });
  });

  it('inserts and returns a Reservation with the id converted to a string', async () => {
    fakeDb.queue(
      [], // no conflicts
      [
        {
          id: 42,
          orgId: 1,
          itemId: 1,
          status: 'pending',
          start,
          end,
          allDay: false,
          borrower: 'u1'
        }
      ]
    );

    const reservation = await Reservation.create(partial, 'u1', 'pending');

    expect(reservation).toBeInstanceOf(Reservation);
    expect(reservation?.values.id).toBe('42'); // number 42 -> string '42'
    expect(reservation?.values.borrower).toBe('u1');
  });
});

describe('Reservation.accept', () => {
  it('marks the reservation accepted, scoped to the item and pending status', async () => {
    fakeDb.queue([{ id: 42 }]);
    await Reservation.accept(7, 42);

    expect(fakeDb.db.update).toHaveBeenCalledWith(reservationTable);
    expect(fakeDb.lastBuilder.set).toHaveBeenCalledWith({ status: 'accepted' });
    expect(fakeDb.render(fakeDb.lastWhere)).toEqual({
      sql: '("reservation"."id" = $1 and "reservation"."item_id" = $2 and "reservation"."status" = $3)',
      params: [42, 7, 'pending']
    });
  });

  it('throws a 404 when the reservation does not match', async () => {
    fakeDb.queue([]);
    await expect(Reservation.accept(1, 1)).rejects.toMatchObject({ status: 404 });
  });
});

describe('Reservation.reject', () => {
  it('marks the reservation canceled, scoped to the item and pending status', async () => {
    fakeDb.queue([{ id: 42 }]);
    await Reservation.reject(7, 42);

    expect(fakeDb.db.update).toHaveBeenCalledWith(reservationTable);
    expect(fakeDb.lastBuilder.set).toHaveBeenCalledWith({ status: 'canceled' });
    expect(fakeDb.render(fakeDb.lastWhere)).toEqual({
      sql: '("reservation"."id" = $1 and "reservation"."item_id" = $2 and "reservation"."status" = $3)',
      params: [42, 7, 'pending']
    });
  });

  it('throws a 404 when the reservation does not match', async () => {
    fakeDb.queue([]);
    await expect(Reservation.reject(1, 1)).rejects.toMatchObject({ status: 404 });
  });
});

describe('Reservation.getByIdAndItem', () => {
  it('returns a Reservation with a string id when found', async () => {
    fakeDb.queue([
      { id: 7, orgId: 1, itemId: 1, status: 'accepted', start, end, allDay: false, borrower: 'u1' }
    ]);

    const reservation = await Reservation.getByIdAndItem(1, 7);

    expect(reservation).toBeInstanceOf(Reservation);
    expect(reservation?.values.id).toBe('7');
    expect(fakeDb.render(fakeDb.lastWhere)).toEqual({
      sql: '("reservation"."id" = $1 and "reservation"."item_id" = $2)',
      params: [7, 1]
    });
  });

  it('returns null when the reservation does not exist', async () => {
    fakeDb.queue([]);

    await expect(Reservation.getByIdAndItem(1, 7)).resolves.toBeNull();
  });
});

describe('Reservation.update', () => {
  it('returns null when the new window overlaps another non-canceled reservation, excluding itself', async () => {
    fakeDb.queue([{ id: 99 }]); // conflict found

    await expect(Reservation.update(1, 7, start, end)).resolves.toBeNull();

    expect(fakeDb.render(fakeDb.lastWhere)).toEqual({
      sql: '("reservation"."item_id" = $1 and "reservation"."id" <> $2 and "reservation"."status" <> $3 and ("reservation"."start" < $4 and "reservation"."end" > $5))',
      params: [1, 7, 'canceled', end.toISOString(), start.toISOString()]
    });
  });

  it('moves the reservation and returns it with a string id', async () => {
    const movedStart = new Date('2026-01-02T00:00:00Z');
    const movedEnd = new Date('2026-01-02T01:00:00Z');
    fakeDb.queue(
      [], // no conflicts
      [
        {
          id: 7,
          orgId: 1,
          itemId: 1,
          status: 'accepted',
          start: movedStart,
          end: movedEnd,
          allDay: false,
          borrower: 'u1'
        }
      ]
    );

    const reservation = await Reservation.update(1, 7, movedStart, movedEnd);

    expect(reservation).toBeInstanceOf(Reservation);
    expect(reservation?.values.id).toBe('7');
    expect(fakeDb.lastBuilder.set).toHaveBeenCalledWith({ start: movedStart, end: movedEnd });
    expect(fakeDb.render(fakeDb.lastWhere)).toEqual({
      sql: '("reservation"."id" = $1 and "reservation"."item_id" = $2)',
      params: [7, 1]
    });
  });

  it('includes the status in the update when one is provided', async () => {
    const movedStart = new Date('2026-01-02T00:00:00Z');
    const movedEnd = new Date('2026-01-02T01:00:00Z');
    fakeDb.queue(
      [], // no conflicts
      [
        {
          id: 7,
          orgId: 1,
          itemId: 1,
          status: 'pending',
          start: movedStart,
          end: movedEnd,
          allDay: false,
          borrower: 'u1'
        }
      ]
    );

    const reservation = await Reservation.update(1, 7, movedStart, movedEnd, 'pending');

    expect(reservation?.values.status).toBe('pending');
    expect(fakeDb.lastBuilder.set).toHaveBeenCalledWith({
      start: movedStart,
      end: movedEnd,
      status: 'pending'
    });
  });

  it('throws a 404 when the reservation does not exist', async () => {
    fakeDb.queue(
      [], // no conflicts
      [] // update matched no rows
    );

    await expect(Reservation.update(1, 7, start, end)).rejects.toMatchObject({ status: 404 });
  });
});

describe('Reservation.cancel', () => {
  it('soft deletes the reservation, scoped to the item', async () => {
    fakeDb.queue([{ id: 7 }]);
    await Reservation.cancel(1, 7);

    expect(fakeDb.db.update).toHaveBeenCalledWith(reservationTable);
    expect(fakeDb.lastBuilder.set).toHaveBeenCalledWith({ status: 'canceled' });
    expect(fakeDb.render(fakeDb.lastWhere)).toEqual({
      sql: '("reservation"."id" = $1 and "reservation"."item_id" = $2)',
      params: [7, 1]
    });
  });

  it('throws a 404 when the reservation does not exist', async () => {
    fakeDb.queue([]);
    await expect(Reservation.cancel(1, 7)).rejects.toMatchObject({ status: 404 });
  });
});

describe('Reservation.getByOrgIdBetweenDates', () => {
  it('spreads each reservation and attaches the borrower name and email', async () => {
    const row = {
      reservations: {
        id: 1,
        orgId: 1,
        itemId: 1,
        status: 'accepted',
        start,
        end,
        allDay: false,
        borrower: 'u1'
      },
      borrowerName: 'Alice',
      borrowerEmail: 'alice@example.com'
    };
    fakeDb.queue([row]);

    const result = await Reservation.getByOrgIdBetweenDates(1, start, end);

    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe(1);
    expect(result[0]!.borrowerName).toBe('Alice');
    expect(result[0]!.borrowerEmail).toBe('alice@example.com');
  });

  it('omits borrowerName and borrowerEmail when the borrower user is missing (null)', async () => {
    fakeDb.queue([
      {
        reservations: {
          id: 2,
          orgId: 1,
          itemId: 1,
          status: 'accepted',
          start,
          end,
          allDay: false,
          borrower: 'u2'
        },
        borrowerName: null,
        borrowerEmail: null
      }
    ]);

    const result = await Reservation.getByOrgIdBetweenDates(1, start, end);

    expect(result[0]!.borrowerName).toBeUndefined();
    expect(result[0]!.borrowerEmail).toBeUndefined();
  });
});

describe('Reservation.getByItemIdAndOrgIdBetweenDates', () => {
  it('returns the reservation rows with the borrower name and email attached', async () => {
    const res = {
      id: 1,
      orgId: 1,
      itemId: 1,
      status: 'accepted',
      start,
      end,
      allDay: false,
      borrower: 'u1'
    };
    fakeDb.queue([
      {
        reservations: res,
        borrowerName: 'Alice',
        borrowerEmail: 'alice@example.com'
      }
    ]);

    await expect(Reservation.getByItemIdAndOrgIdBetweenDates(1, 1, start, end)).resolves.toEqual([
      { ...res, borrowerName: 'Alice', borrowerEmail: 'alice@example.com' }
    ]);
  });

  it('omits borrowerName and borrowerEmail when the borrower user is missing (null)', async () => {
    fakeDb.queue([
      {
        reservations: {
          id: 2,
          orgId: 1,
          itemId: 1,
          status: 'accepted',
          start,
          end,
          allDay: false,
          borrower: 'u2'
        },
        borrowerName: null,
        borrowerEmail: null
      }
    ]);

    const result = await Reservation.getByItemIdAndOrgIdBetweenDates(1, 1, start, end);

    expect(result[0]!.borrowerName).toBeUndefined();
    expect(result[0]!.borrowerEmail).toBeUndefined();
  });
});

describe('Reservation.getAllByOrgPath', () => {
  it('returns Reservation instances with string ids and borrower names and emails', async () => {
    fakeDb.queue([
      {
        reservation: {
          id: 7,
          orgId: 1,
          itemId: 1,
          status: 'accepted',
          start,
          end,
          allDay: false,
          borrower: 'u1'
        },
        borrowerName: 'Alice',
        borrowerEmail: 'alice@example.com'
      }
    ]);

    const result = await Reservation.getAllByOrgPath('org1');

    expect(result).toHaveLength(1);
    expect(result[0]).toBeInstanceOf(Reservation);
    expect(result[0]!.values.id).toBe('7'); // number -> string
    expect(result[0]!.values.borrowerName).toBe('Alice');
    expect(result[0]!.values.borrowerEmail).toBe('alice@example.com');
  });
});
