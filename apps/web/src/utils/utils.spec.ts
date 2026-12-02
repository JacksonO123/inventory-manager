import {
  tsrErrorMessage,
  groupItems,
  extractBodyOrDefault,
  dedupeReservations,
  upcomingReservationsFor,
  groupReservationsByItem
} from './utils';
import type { Item, Org, Reservation } from '../types/types';

describe('tsrErrorMessage', () => {
  it('returns the message when the body is an object with a string message', () => {
    expect(tsrErrorMessage({ message: 'boom' }, 'fallback')).toBe('boom');
  });

  it('returns the fallback when the body is an object without a message', () => {
    expect(tsrErrorMessage({ foo: 'bar' }, 'fallback')).toBe('fallback');
  });

  it('returns the fallback when the message is empty', () => {
    expect(tsrErrorMessage({ message: '' }, 'fallback')).toBe('fallback');
  });

  it('returns the fallback when the message is not a string', () => {
    expect(tsrErrorMessage({ message: 42 }, 'fallback')).toBe('fallback');
  });

  it('returns the fallback when the body is null', () => {
    expect(tsrErrorMessage(null, 'fallback')).toBe('fallback');
  });

  it('returns the fallback when the body is a primitive', () => {
    expect(tsrErrorMessage('not an object', 'fallback')).toBe('fallback');
  });
});

describe('groupItems', () => {
  const itemA: Item = {
    id: 1,
    name: 'A',
    description: null,
    svgDataUrl: null,
    is_available: true,
    is_lent_out: false,
    is_damaged: false
  };
  const itemB: Item = {
    id: 2,
    name: 'B',
    description: null,
    svgDataUrl: null,
    is_available: false,
    is_lent_out: true,
    is_damaged: false
  };

  it('groups items by org object id', () => {
    const org1: Org = { id: 1, name: 'org1', description: 'd', svgDataUrl: null, path: 'org1' };
    const org2: Org = { id: 2, name: 'org2', description: 'd', svgDataUrl: null, path: 'org2' };

    const result = groupItems([
      { org: org1, items: [itemA] },
      { org: org2, items: [itemB] }
    ]);

    expect(result).toEqual({ 1: [itemA], 2: [itemB] });
  });

  it('groups items by orgId number', () => {
    const result = groupItems([
      { orgId: 1, items: [itemA] },
      { orgId: 2, items: [itemB] }
    ]);

    expect(result).toEqual({ 1: [itemA], 2: [itemB] });
  });

  it('returns an empty record for an empty input', () => {
    expect(groupItems([])).toEqual({});
  });

  it('keeps empty item arrays for orgs without items', () => {
    const org1: Org = { id: 1, name: 'org1', description: 'd', svgDataUrl: null, path: 'org1' };

    const result = groupItems([{ org: org1, items: [] }]);

    expect(result).toEqual({ 1: [] });
  });
});

describe('extractBodyOrDefault', () => {
  it('returns the body when the status is 200', () => {
    const response = { status: 200 as const, body: { id: 1 } };

    expect(extractBodyOrDefault(response, { id: 0 })).toEqual({ id: 1 });
  });

  it('returns the default value for a non-200 status', () => {
    const response = { status: 500 as const, body: { message: 'boom' } };

    expect(extractBodyOrDefault<{ id: number }>(response, { id: 0 })).toEqual({ id: 0 });
  });
});

describe('dedupeReservations', () => {
  const base = {
    orgId: 1,
    itemId: 1,
    status: 'pending' as const,
    start: new Date('2026-01-01T00:00:00Z'),
    end: new Date('2026-01-01T01:00:00Z'),
    allDay: false,
    borrower: 'u1'
  };

  const reservation = (id: string): Reservation => ({ id, ...base });

  it('removes duplicate reservations by id, keeping the last occurrence', () => {
    const first = reservation('r1');
    const duplicate = { ...reservation('r1'), borrower: 'u2' };

    const result = dedupeReservations([first, reservation('r2'), duplicate]);

    expect(result).toHaveLength(2);
    expect(result).toContainEqual(reservation('r2'));
    expect(result).toContainEqual(duplicate);
  });

  it('returns an empty array for an empty input', () => {
    expect(dedupeReservations([])).toEqual([]);
  });

  it('preserves order for unique reservations', () => {
    const result = dedupeReservations([reservation('r1'), reservation('r2'), reservation('r3')]);

    expect(result.map((r) => r.id)).toEqual(['r1', 'r2', 'r3']);
  });
});

function makeReservation(overrides: Partial<Reservation> = {}): Reservation {
  return {
    id: '1',
    orgId: 1,
    itemId: 1,
    status: 'accepted',
    start: new Date('2026-12-01T10:00:00Z'),
    end: new Date('2026-12-01T12:00:00Z'),
    allDay: false,
    borrower: 'user-a',
    ...overrides
  };
}

describe('upcomingReservationsFor', () => {
  const now = new Date('2026-12-01T11:00:00Z');

  it('keeps only reservations borrowed by the given user', () => {
    const mine = makeReservation({ id: '1' });
    const theirs = makeReservation({ id: '2', borrower: 'user-b' });

    expect(upcomingReservationsFor([mine, theirs], 'user-a', 1, now)).toEqual([mine]);
  });

  it('drops reservations that have already ended', () => {
    const past = makeReservation({
      id: '1',
      start: new Date('2026-11-30T10:00:00Z'),
      end: new Date('2026-11-30T12:00:00Z')
    });
    const ongoing = makeReservation({ id: '2' });

    expect(upcomingReservationsFor([past, ongoing], 'user-a', 1, now)).toEqual([ongoing]);
  });

  it('drops a reservation that ends exactly now', () => {
    const endsNow = makeReservation({ end: now });

    expect(upcomingReservationsFor([endsNow], 'user-a', 1, now)).toEqual([]);
  });

  it('drops canceled reservations but keeps pending ones', () => {
    const canceled = makeReservation({ id: '1', status: 'canceled' });
    const pending = makeReservation({ id: '2', status: 'pending' });

    expect(upcomingReservationsFor([canceled, pending], 'user-a', 1, now)).toEqual([pending]);
  });

  it('sorts the result by start time, soonest first', () => {
    const later = makeReservation({
      id: '1',
      start: new Date('2026-12-03T10:00:00Z'),
      end: new Date('2026-12-03T12:00:00Z')
    });
    const sooner = makeReservation({
      id: '2',
      start: new Date('2026-12-02T10:00:00Z'),
      end: new Date('2026-12-02T12:00:00Z')
    });

    expect(upcomingReservationsFor([later, sooner], 'user-a', 1, now)).toEqual([sooner, later]);
  });

  it('does not mutate the input array', () => {
    const later = makeReservation({
      id: '1',
      start: new Date('2026-12-03T10:00:00Z'),
      end: new Date('2026-12-03T12:00:00Z')
    });
    const sooner = makeReservation({
      id: '2',
      start: new Date('2026-12-02T10:00:00Z'),
      end: new Date('2026-12-02T12:00:00Z')
    });
    const input = [later, sooner];

    upcomingReservationsFor(input, 'user-a', 1, now);

    expect(input).toEqual([later, sooner]);
  });

  it('keeps only reservations in the given org', () => {
    const here = makeReservation({ id: '1', orgId: 1 });
    const elsewhere = makeReservation({ id: '2', orgId: 2 });

    expect(upcomingReservationsFor([here, elsewhere], 'user-a', 1, now)).toEqual([here]);
  });

  it('returns an empty array when there are no reservations', () => {
    expect(upcomingReservationsFor([], 'user-a', 1, now)).toEqual([]);
  });
});

describe('groupReservationsByItem', () => {
  it('groups reservations under their item id', () => {
    const a1 = makeReservation({ id: '1', itemId: 1 });
    const a2 = makeReservation({ id: '2', itemId: 1 });
    const b1 = makeReservation({ id: '3', itemId: 2 });

    expect(groupReservationsByItem([a1, b1, a2])).toEqual({ 1: [a1, a2], 2: [b1] });
  });

  it('returns an empty record for no reservations', () => {
    expect(groupReservationsByItem([])).toEqual({});
  });
});
