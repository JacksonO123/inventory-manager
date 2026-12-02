/**
 * @jest-environment node
 */
import { reservationRoute } from './reservation';
import { verifyStreamToken } from '@invm/push-service';
import { auth } from '../auth';
import { Reservation } from '../model/Reservation';
import { SuperAdmin } from '../model/SuperAdmin';
import { User } from '../model/User';
import { Admin } from '../model/Admin';
import { Item } from '../model/Item';
import { HttpError } from '../errors';
import { buildItemEvent, publishItemEvent } from './utils/publish';

const mockStreamTokenSecret = 'test-stream-token-secret';

jest.mock('../../env', () => ({
  env: { BETTER_AUTH_SECRET: 'test-stream-token-secret' }
}));
jest.mock('@ts-rest/next', () => ({
  createNextRoute: (_router: unknown, handlers: unknown) => handlers
}));
jest.mock('./utils/publish', () => ({
  buildReservationEvent: jest.fn(),
  publishReservationEvent: jest.fn(),
  buildOrgEvent: jest.fn(),
  publishOrgEvent: jest.fn(),
  buildItemEvent: jest.fn(),
  publishItemEvent: jest.fn()
}));
jest.mock('../auth', () => ({ auth: { api: { getSession: jest.fn() } } }));
jest.mock('../model/Reservation', () => ({
  Reservation: {
    create: jest.fn(),
    accept: jest.fn(),
    reject: jest.fn(),
    getById: jest.fn(),
    getByIdAndItem: jest.fn(),
    update: jest.fn(),
    cancel: jest.fn(),
    getByItemIdAndOrgIdBetweenDates: jest.fn(),
    getByOrgIdBetweenDates: jest.fn(),
    getAllByOrgPath: jest.fn()
  }
}));
jest.mock('../model/SuperAdmin', () => ({ SuperAdmin: { isSuperAdmin: jest.fn() } }));
jest.mock('../model/User', () => ({
  User: { isMemberOfOrgById: jest.fn(), getByEmail: jest.fn(), getById: jest.fn() }
}));
jest.mock('../model/Admin', () => ({ Admin: { isAdmin: jest.fn() } }));
jest.mock('../model/Item', () => ({
  Item: {
    isInOrg: jest.fn(),
    edit: jest.fn(),
    getOrgId: jest.fn(),
    isBookable: jest.fn(),
    getByReservationId: jest.fn()
  }
}));

const mockedGetSession = (auth as unknown as { api: { getSession: jest.Mock } }).api.getSession;
const mockedReservation = Reservation as unknown as {
  create: jest.Mock;
  accept: jest.Mock;
  reject: jest.Mock;
  getById: jest.Mock;
  getByIdAndItem: jest.Mock;
  update: jest.Mock;
  cancel: jest.Mock;
  getByItemIdAndOrgIdBetweenDates: jest.Mock;
  getByOrgIdBetweenDates: jest.Mock;
  getAllByOrgPath: jest.Mock;
};
const mockedIsSuperAdmin = (SuperAdmin as unknown as { isSuperAdmin: jest.Mock }).isSuperAdmin;
const mockedIsMemberOfOrgById = (User as unknown as { isMemberOfOrgById: jest.Mock })
  .isMemberOfOrgById;
const mockedIsAdmin = (Admin as unknown as { isAdmin: jest.Mock }).isAdmin;
const mockedGetByEmail = (User as unknown as { getByEmail: jest.Mock }).getByEmail;
const mockedIsInOrg = (Item as unknown as { isInOrg: jest.Mock }).isInOrg;
const mockedItemEdit = (Item as unknown as { edit: jest.Mock }).edit;
const mockedItemGetOrgId = (Item as unknown as { getOrgId: jest.Mock }).getOrgId;
const mockedIsBookable = (Item as unknown as { isBookable: jest.Mock }).isBookable;
const mockedItemGetByReservationId = (Item as unknown as { getByReservationId: jest.Mock })
  .getByReservationId;

const session = { user: { id: 'u1', email: 'a@b.com' } };
const req = { headers: {} } as unknown as Request;
const start = new Date('2026-01-01T00:00:00Z');
const end = new Date('2026-01-01T02:00:00Z'); // 2h, within the free limit

type RouteResult = { status: number; body?: unknown };
const routes = reservationRoute as unknown as {
  addReservation: (input: { body: unknown; req: Request }) => Promise<RouteResult>;
  getByItemIdAndOrgPathBetweenDates: (input: {
    body: unknown;
    params: unknown;
    req: Request;
  }) => Promise<RouteResult>;
  getWithOrgIdBetweenDates: (input: {
    body: unknown;
    params: unknown;
    req: Request;
  }) => Promise<RouteResult>;
  updateReservation: (input: { body: unknown; req: Request }) => Promise<RouteResult>;
  deleteReservation: (input: { body: unknown; req: Request }) => Promise<RouteResult>;
  accept: (input: { body: unknown; req: Request }) => Promise<RouteResult>;
  reject: (input: { body: unknown; req: Request }) => Promise<RouteResult>;
  getStreamToken: (input: { body: unknown; req: Request }) => Promise<RouteResult>;
  checkOut: (input: { body: unknown; req: Request }) => Promise<RouteResult>;
  getWithOrgPath: (input: { params: unknown; req: Request }) => Promise<RouteResult>;
};

beforeEach(() => {
  jest.resetAllMocks();
  mockedGetSession.mockResolvedValue(session);
  mockedIsBookable.mockResolvedValue(true);
});

describe('addReservation', () => {
  const event = { start, end, allDay: false, itemId: 1, orgId: 5, status: 'accepted' };
  const ids = { orgId: 5, itemId: 1 };
  const selfUser = { values: { id: 'u1', name: 'Alice', email: 'a@b.com' } };

  beforeEach(() => {
    mockedIsMemberOfOrgById.mockResolvedValue(true);
    mockedIsInOrg.mockResolvedValue(true);
  });

  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.addReservation({
      body: { ...ids, event, borrowerEmail: 'a@b.com' },
      req
    });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.create).not.toHaveBeenCalled();
  });

  it('rejects when the end date is not after the start date', async () => {
    const result = await routes.addReservation({
      body: { ...ids, event: { ...event, end: start }, borrowerEmail: 'a@b.com' },
      req
    });

    expect(result).toEqual({
      status: 500,
      body: { message: 'End date is less than or equal to start date' }
    });
    expect(mockedReservation.create).not.toHaveBeenCalled();
  });

  it('rejects a too-long event that is not a pending request', async () => {
    const longEnd = new Date('2026-01-01T05:00:00Z'); // 5h > 4h free limit
    mockedGetByEmail.mockResolvedValue(selfUser);

    const result = await routes.addReservation({
      body: { ...ids, event: { ...event, end: longEnd }, borrowerEmail: 'a@b.com' },
      req
    });

    expect(result).toEqual({
      status: 500,
      body: { message: 'Event too long, send a request instead' }
    });
    expect(mockedReservation.create).not.toHaveBeenCalled();
  });

  it('allows a too-long event when it is a pending request', async () => {
    const longEnd = new Date('2026-01-01T05:00:00Z');
    mockedGetByEmail.mockResolvedValue(selfUser);
    mockedReservation.create.mockResolvedValue({ values: { id: '5' } });

    const result = await routes.addReservation({
      body: {
        ...ids,
        event: { ...event, end: longEnd, status: 'pending' },
        borrowerEmail: 'a@b.com'
      },
      req
    });

    expect(mockedReservation.create).toHaveBeenCalledWith(
      { ...event, end: longEnd, status: 'pending' },
      'u1',
      'pending'
    );
    expect(result).toEqual({
      status: 200,
      body: { id: '5', borrowerName: 'Alice', borrowerEmail: 'a@b.com' }
    });
  });

  describe('too-long events for admins', () => {
    const longEnd = new Date('2026-01-01T05:00:00Z'); // 5h > 4h free limit
    const otherUser = { values: { id: 'u2', name: 'Bob', email: 'other@b.com' } };

    it('lets an admin directly reserve a too-long event for another user', async () => {
      mockedIsAdmin.mockResolvedValue(true);
      mockedIsSuperAdmin.mockResolvedValue(false);
      mockedGetByEmail.mockResolvedValue(otherUser);
      mockedReservation.create.mockResolvedValue({ values: { id: '5' } });

      const result = await routes.addReservation({
        body: {
          ...ids,
          event: { ...event, end: longEnd, status: 'accepted' },
          borrowerEmail: 'other@b.com'
        },
        req
      });

      expect(mockedReservation.create).toHaveBeenCalledWith(
        { ...event, end: longEnd, status: 'accepted' },
        'u2',
        'accepted'
      );
      expect(result).toEqual({
        status: 200,
        body: { id: '5', borrowerName: 'Bob', borrowerEmail: 'other@b.com' }
      });
    });

    it('lets a super admin directly reserve a too-long event for another user', async () => {
      mockedIsAdmin.mockResolvedValue(false);
      mockedIsSuperAdmin.mockResolvedValue(true);
      mockedGetByEmail.mockResolvedValue(otherUser);
      mockedReservation.create.mockResolvedValue({ values: { id: '5' } });

      const result = await routes.addReservation({
        body: {
          ...ids,
          event: { ...event, end: longEnd, status: 'accepted' },
          borrowerEmail: 'other@b.com'
        },
        req
      });

      expect(result).toEqual({
        status: 200,
        body: { id: '5', borrowerName: 'Bob', borrowerEmail: 'other@b.com' }
      });
    });

    it('requires an admin to send a request for a too-long event on themselves', async () => {
      mockedIsAdmin.mockResolvedValue(true);
      mockedIsSuperAdmin.mockResolvedValue(false);
      mockedGetByEmail.mockResolvedValue(selfUser);

      const result = await routes.addReservation({
        body: {
          ...ids,
          event: { ...event, end: longEnd, status: 'accepted' },
          borrowerEmail: 'a@b.com'
        },
        req
      });

      expect(result).toEqual({
        status: 500,
        body: { message: 'Event too long, send a request instead' }
      });
      expect(mockedReservation.create).not.toHaveBeenCalled();
    });

    it('requires a super admin to send a request for a too-long event on themselves', async () => {
      mockedIsAdmin.mockResolvedValue(false);
      mockedIsSuperAdmin.mockResolvedValue(true);
      mockedGetByEmail.mockResolvedValue(selfUser);

      const result = await routes.addReservation({
        body: {
          ...ids,
          event: { ...event, end: longEnd, status: 'accepted' },
          borrowerEmail: 'a@b.com'
        },
        req
      });

      expect(result).toEqual({
        status: 500,
        body: { message: 'Event too long, send a request instead' }
      });
      expect(mockedReservation.create).not.toHaveBeenCalled();
    });
  });

  it('creates the reservation and returns it with the borrower name', async () => {
    mockedGetByEmail.mockResolvedValue(selfUser);
    mockedReservation.create.mockResolvedValue({ values: { id: '5' } });

    const result = await routes.addReservation({
      body: { ...ids, event, borrowerEmail: 'a@b.com' },
      req
    });

    expect(mockedGetByEmail).toHaveBeenCalledWith('a@b.com');
    expect(mockedReservation.create).toHaveBeenCalledWith(event, 'u1', 'accepted');
    expect(result).toEqual({
      status: 200,
      body: { id: '5', borrowerName: 'Alice', borrowerEmail: 'a@b.com' }
    });
  });

  it('returns 409 when the reservation overlaps an existing one', async () => {
    mockedGetByEmail.mockResolvedValue(selfUser);
    mockedReservation.create.mockResolvedValue(null);

    const result = await routes.addReservation({
      body: { ...ids, event, borrowerEmail: 'a@b.com' },
      req
    });

    expect(result).toEqual({ status: 409, body: { message: 'Reservation overlaps' } });
  });

  it('maps a thrown error via errorResponse', async () => {
    mockedGetByEmail.mockResolvedValue(selfUser);
    mockedReservation.create.mockRejectedValue(new Error('boom'));

    const result = await routes.addReservation({
      body: { ...ids, event, borrowerEmail: 'a@b.com' },
      req
    });

    // errorResponse uses err.message (not stringification) for plain Errors.
    expect(result).toEqual({ status: 500, body: { message: 'boom' } });
  });

  describe('borrowerEmail', () => {
    it('allows a non-admin to book for themselves', async () => {
      mockedIsAdmin.mockResolvedValue(false);
      mockedIsSuperAdmin.mockResolvedValue(false);
      mockedGetByEmail.mockResolvedValue(selfUser);
      mockedReservation.create.mockResolvedValue({ values: { id: '5' } });

      const result = await routes.addReservation({
        body: { ...ids, event, borrowerEmail: 'a@b.com' },
        req
      });

      expect(mockedReservation.create).toHaveBeenCalledWith(event, 'u1', 'accepted');
      expect(result).toEqual({
        status: 200,
        body: { id: '5', borrowerName: 'Alice', borrowerEmail: 'a@b.com' }
      });
    });

    it('books under the matching user when the session user is an admin', async () => {
      mockedIsAdmin.mockResolvedValue(true);
      mockedIsSuperAdmin.mockResolvedValue(false);
      mockedGetByEmail.mockResolvedValue({
        values: { id: 'u2', name: 'Bob', email: 'other@b.com' }
      });
      mockedReservation.create.mockResolvedValue({ values: { id: '5' } });

      const result = await routes.addReservation({
        body: { ...ids, event, borrowerEmail: 'other@b.com' },
        req
      });

      expect(mockedGetByEmail).toHaveBeenCalledWith('other@b.com');
      expect(mockedReservation.create).toHaveBeenCalledWith(event, 'u2', 'accepted');
      expect(result).toEqual({
        status: 200,
        body: { id: '5', borrowerName: 'Bob', borrowerEmail: 'other@b.com' }
      });
    });

    it('books under the matching user when the session user is a super admin', async () => {
      mockedIsAdmin.mockResolvedValue(false);
      mockedIsSuperAdmin.mockResolvedValue(true);
      mockedGetByEmail.mockResolvedValue({
        values: { id: 'u2', name: 'Bob', email: 'other@b.com' }
      });
      mockedReservation.create.mockResolvedValue({ values: { id: '5' } });

      const result = await routes.addReservation({
        body: { ...ids, event, borrowerEmail: 'other@b.com' },
        req
      });

      expect(mockedReservation.create).toHaveBeenCalledWith(event, 'u2', 'accepted');
      expect(result).toEqual({
        status: 200,
        body: { id: '5', borrowerName: 'Bob', borrowerEmail: 'other@b.com' }
      });
    });

    it('returns 401 when a non-admin books for another user', async () => {
      mockedIsAdmin.mockResolvedValue(false);
      mockedIsSuperAdmin.mockResolvedValue(false);
      mockedGetByEmail.mockResolvedValue({ values: { id: 'u2' } });

      const result = await routes.addReservation({
        body: { ...ids, event, borrowerEmail: 'other@b.com' },
        req
      });

      expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
      expect(mockedReservation.create).not.toHaveBeenCalled();
    });

    it('returns 400 when no user matches the email', async () => {
      mockedIsAdmin.mockResolvedValue(true);
      mockedGetByEmail.mockResolvedValue(undefined);

      const result = await routes.addReservation({
        body: { ...ids, event, borrowerEmail: 'nobody@b.com' },
        req
      });

      expect(result).toEqual({ status: 400, body: { message: 'No user found with that email' } });
      expect(mockedReservation.create).not.toHaveBeenCalled();
    });
  });

  describe('org membership', () => {
    it('returns 401 when the session user is not a member of the org', async () => {
      mockedIsSuperAdmin.mockResolvedValue(false);
      mockedGetByEmail.mockResolvedValue(selfUser);
      mockedIsMemberOfOrgById.mockResolvedValue(false);

      const result = await routes.addReservation({
        body: { ...ids, event, borrowerEmail: 'a@b.com' },
        req
      });

      expect(mockedIsMemberOfOrgById).toHaveBeenCalledWith('u1', 5);
      expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
      expect(mockedReservation.create).not.toHaveBeenCalled();
    });

    it('lets a super admin book in an org they are not a member of', async () => {
      mockedIsSuperAdmin.mockResolvedValue(true);
      mockedGetByEmail.mockResolvedValue(selfUser);
      mockedIsMemberOfOrgById.mockResolvedValue(false);
      mockedReservation.create.mockResolvedValue({ values: { id: '5' } });

      const result = await routes.addReservation({
        body: { ...ids, event, borrowerEmail: 'a@b.com' },
        req
      });

      expect(result).toEqual({
        status: 200,
        body: { id: '5', borrowerName: 'Alice', borrowerEmail: 'a@b.com' }
      });
    });

    it('returns 400 when an admin books for a user outside the org', async () => {
      mockedIsAdmin.mockResolvedValue(true);
      mockedGetByEmail.mockResolvedValue({
        values: { id: 'u2', name: 'Bob', email: 'other@b.com' }
      });
      mockedIsMemberOfOrgById.mockImplementation(async (userId: string) => userId === 'u1');

      const result = await routes.addReservation({
        body: { ...ids, event, borrowerEmail: 'other@b.com' },
        req
      });

      expect(mockedIsMemberOfOrgById).toHaveBeenCalledWith('u2', 5);
      expect(result).toEqual({
        status: 400,
        body: { message: 'That user is not a member of this org' }
      });
      expect(mockedReservation.create).not.toHaveBeenCalled();
    });

    it('returns 400 when the item does not belong to the org', async () => {
      mockedGetByEmail.mockResolvedValue(selfUser);
      mockedIsInOrg.mockResolvedValue(false);

      const result = await routes.addReservation({
        body: { ...ids, event, borrowerEmail: 'a@b.com' },
        req
      });

      expect(mockedIsInOrg).toHaveBeenCalledWith(1, 5);
      expect(result).toEqual({
        status: 400,
        body: { message: 'Item does not belong to this org' }
      });
      expect(mockedReservation.create).not.toHaveBeenCalled();
    });

    it('returns 409 when the item is damaged or unavailable', async () => {
      mockedGetByEmail.mockResolvedValue(selfUser);
      mockedIsBookable.mockResolvedValue(false);

      const result = await routes.addReservation({
        body: { ...ids, event, borrowerEmail: 'a@b.com' },
        req
      });

      expect(mockedIsBookable).toHaveBeenCalledWith(1);
      expect(result).toEqual({
        status: 409,
        body: { message: 'This item is damaged or unavailable and cannot be reserved' }
      });
      expect(mockedReservation.create).not.toHaveBeenCalled();
    });

    it('returns 400 when the outer ids do not match the event', async () => {
      mockedGetByEmail.mockResolvedValue(selfUser);

      const result = await routes.addReservation({
        body: { orgId: 6, itemId: 1, event, borrowerEmail: 'a@b.com' },
        req
      });

      expect(result).toEqual({
        status: 400,
        body: { message: 'Org or item does not match the reservation' }
      });
      expect(mockedReservation.create).not.toHaveBeenCalled();
    });
  });
});

describe('getByItemIdAndOrgPathBetweenDates', () => {
  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.getByItemIdAndOrgPathBetweenDates({
      body: { start, end },
      params: { orgId: 5, itemId: 1 },
      req
    });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
  });

  it('returns 401 when the user is neither a super admin nor a member of the org', async () => {
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedIsMemberOfOrgById.mockResolvedValue(false);

    const result = await routes.getByItemIdAndOrgPathBetweenDates({
      body: { start, end },
      params: { orgId: 5, itemId: 1 },
      req
    });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.getByItemIdAndOrgIdBetweenDates).not.toHaveBeenCalled();
  });

  it('allows org members and stringifies the reservation ids', async () => {
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedIsMemberOfOrgById.mockResolvedValue(true);
    const row = { id: 42, itemId: 1, status: 'accepted' };
    mockedReservation.getByItemIdAndOrgIdBetweenDates.mockResolvedValue([row]);

    const result = await routes.getByItemIdAndOrgPathBetweenDates({
      body: { start, end },
      params: { orgId: 5, itemId: 1 },
      req
    });

    expect(mockedIsMemberOfOrgById).toHaveBeenCalledWith('u1', 5);
    expect(mockedReservation.getByItemIdAndOrgIdBetweenDates).toHaveBeenCalledWith(
      5,
      1,
      start,
      end
    );
    expect(result).toEqual({ status: 200, body: [{ ...row, id: '42' }] });
  });

  it('allows super admins even when they are not members', async () => {
    mockedIsSuperAdmin.mockResolvedValue(true);
    mockedIsMemberOfOrgById.mockResolvedValue(false);
    mockedReservation.getByItemIdAndOrgIdBetweenDates.mockResolvedValue([]);

    const result = await routes.getByItemIdAndOrgPathBetweenDates({
      body: { start, end },
      params: { orgId: 5, itemId: 1 },
      req
    });

    expect(result).toEqual({ status: 200, body: [] });
  });
});

describe('getWithOrgIdBetweenDates', () => {
  it('returns 401 when the user is neither a super admin nor a member of the org', async () => {
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedIsMemberOfOrgById.mockResolvedValue(false);

    const result = await routes.getWithOrgIdBetweenDates({
      body: { start, end },
      params: { orgId: 5 },
      req
    });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.getByOrgIdBetweenDates).not.toHaveBeenCalled();
  });

  it('returns the org reservations for members with stringified ids', async () => {
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedIsMemberOfOrgById.mockResolvedValue(true);
    const row = { id: 7, itemId: 1, status: 'accepted' };
    mockedReservation.getByOrgIdBetweenDates.mockResolvedValue([row]);

    const result = await routes.getWithOrgIdBetweenDates({
      body: { start, end },
      params: { orgId: 5 },
      req
    });

    expect(mockedReservation.getByOrgIdBetweenDates).toHaveBeenCalledWith(5, start, end);
    expect(result).toEqual({ status: 200, body: [{ ...row, id: '7' }] });
  });

  describe('borrower names', () => {
    const mine = { id: 1, itemId: 1, borrower: 'u1', borrowerName: 'Alice' };
    const theirs = { id: 2, itemId: 1, borrower: 'u2', borrowerName: 'Bob' };

    it("hides other borrowers' names from regular members", async () => {
      mockedIsSuperAdmin.mockResolvedValue(false);
      mockedIsAdmin.mockResolvedValue(false);
      mockedIsMemberOfOrgById.mockResolvedValue(true);
      mockedReservation.getByOrgIdBetweenDates.mockResolvedValue([mine, theirs]);

      const result = (await routes.getWithOrgIdBetweenDates({
        body: { start, end },
        params: { orgId: 5 },
        req
      })) as { status: number; body: { borrowerName?: string }[] };

      expect(result.status).toBe(200);
      expect(result.body[0]!.borrowerName).toBe('Alice');
      expect(result.body[1]!.borrowerName).toBeUndefined();
    });

    it('shows every borrower name to admins', async () => {
      mockedIsSuperAdmin.mockResolvedValue(false);
      mockedIsAdmin.mockResolvedValue(true);
      mockedIsMemberOfOrgById.mockResolvedValue(true);
      mockedReservation.getByOrgIdBetweenDates.mockResolvedValue([mine, theirs]);

      const result = await routes.getWithOrgIdBetweenDates({
        body: { start, end },
        params: { orgId: 5 },
        req
      });

      expect(result).toEqual({
        status: 200,
        body: [
          { ...mine, id: '1' },
          { ...theirs, id: '2' }
        ]
      });
    });

    it("hides other borrowers' names on the per-item endpoint too", async () => {
      mockedIsSuperAdmin.mockResolvedValue(false);
      mockedIsAdmin.mockResolvedValue(false);
      mockedIsMemberOfOrgById.mockResolvedValue(true);
      mockedReservation.getByItemIdAndOrgIdBetweenDates.mockResolvedValue([theirs]);

      const result = (await routes.getByItemIdAndOrgPathBetweenDates({
        body: { start, end },
        params: { orgId: 5, itemId: 1 },
        req
      })) as { status: number; body: { borrowerName?: string }[] };

      expect(result.body[0]!.borrowerName).toBeUndefined();
    });
  });
});

describe('updateReservation', () => {
  const body = { itemId: 1, reservationId: 5, start, end };
  const existing = { values: { id: '5', borrower: 'u2', status: 'accepted' } };

  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.updateReservation({ body, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.getByIdAndItem).not.toHaveBeenCalled();
  });

  it('rejects when the end date is not after the start date', async () => {
    const result = await routes.updateReservation({ body: { ...body, end: start }, req });

    expect(result).toEqual({
      status: 500,
      body: { message: 'End date is less than or equal to start date' }
    });
    expect(mockedReservation.getByIdAndItem).not.toHaveBeenCalled();
  });

  it('returns 404 when the reservation does not exist', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue(null);

    const result = await routes.updateReservation({ body, req });

    expect(result).toEqual({ status: 404, body: { message: 'Reservation not found' } });
    expect(mockedReservation.update).not.toHaveBeenCalled();
  });

  it('returns 401 when the user is not the borrower and not an admin or super admin', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);

    const result = await routes.updateReservation({ body, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.update).not.toHaveBeenCalled();
  });

  it('allows the borrower to move their own reservation', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue({
      values: { id: '5', borrower: 'u1', status: 'accepted' }
    });
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.update.mockResolvedValue({ values: { id: '5', status: 'accepted' } });

    const result = await routes.updateReservation({ body, req });

    expect(mockedReservation.getByIdAndItem).toHaveBeenCalledWith(1, 5);
    expect(mockedReservation.update).toHaveBeenCalledWith(1, 5, start, end, undefined);
    expect(result).toEqual({ status: 200, body: { id: '5', status: 'accepted' } });
  });

  it('allows admins even when they are not the borrower', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.update.mockResolvedValue({ values: { id: '5', status: 'accepted' } });

    const result = await routes.updateReservation({ body, req });

    expect(result).toEqual({ status: 200, body: { id: '5', status: 'accepted' } });
  });

  it('converts an accepted reservation to pending when extended beyond the free limit', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.update.mockResolvedValue({ values: { id: '5', status: 'pending' } });
    const longEnd = new Date('2026-01-01T05:00:00Z'); // 5h > 4h free limit

    const result = await routes.updateReservation({ body: { ...body, end: longEnd }, req });

    expect(mockedReservation.update).toHaveBeenCalledWith(1, 5, start, longEnd, 'pending');
    expect(result).toEqual({ status: 200, body: { id: '5', status: 'pending' } });
  });

  it('allows a pending request to be extended beyond the free limit', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue({
      values: { id: '5', borrower: 'u1', status: 'pending' }
    });
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.update.mockResolvedValue({ values: { id: '5', status: 'pending' } });
    const longEnd = new Date('2026-01-01T05:00:00Z'); // 5h > 4h free limit

    const result = await routes.updateReservation({ body: { ...body, end: longEnd }, req });

    expect(mockedReservation.update).toHaveBeenCalledWith(1, 5, start, longEnd, undefined);
    expect(result).toEqual({ status: 200, body: { id: '5', status: 'pending' } });
  });

  it('returns 409 when the new window overlaps an existing reservation', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.update.mockResolvedValue(null);

    const result = await routes.updateReservation({ body, req });

    expect(result).toEqual({ status: 409, body: { message: 'Reservation overlaps' } });
  });

  it('maps an HttpError via errorResponse', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.update.mockRejectedValue(new HttpError(404, 'Reservation not found'));

    const result = await routes.updateReservation({ body, req });

    expect(result).toEqual({ status: 404, body: { message: 'Reservation not found' } });
  });
});

describe('deleteReservation', () => {
  const body = { itemId: 1, reservationId: 5 };
  const existing = { values: { id: '5', borrower: 'u2', status: 'accepted' } };

  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.deleteReservation({ body, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.getByIdAndItem).not.toHaveBeenCalled();
  });

  it('returns 404 when the reservation does not exist', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue(null);

    const result = await routes.deleteReservation({ body, req });

    expect(result).toEqual({ status: 404, body: { message: 'Reservation not found' } });
    expect(mockedReservation.cancel).not.toHaveBeenCalled();
  });

  it('returns 401 when the user is not the borrower and not an admin or super admin', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);

    const result = await routes.deleteReservation({ body, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.cancel).not.toHaveBeenCalled();
  });

  it('cancels the reservation for the borrower', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue({
      values: { id: '5', borrower: 'u1', status: 'accepted' }
    });
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.cancel.mockResolvedValue(undefined);

    const result = await routes.deleteReservation({ body, req });

    expect(mockedReservation.getByIdAndItem).toHaveBeenCalledWith(1, 5);
    expect(mockedReservation.cancel).toHaveBeenCalledWith(1, 5);
    expect(result).toEqual({ status: 200, body: {} });
  });

  it('cancels the reservation for admins even when they are not the borrower', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(true);
    mockedReservation.cancel.mockResolvedValue(undefined);

    const result = await routes.deleteReservation({ body, req });

    expect(result).toEqual({ status: 200, body: {} });
  });

  it('maps an HttpError via errorResponse', async () => {
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.cancel.mockRejectedValue(new HttpError(404, 'Reservation not found'));

    const result = await routes.deleteReservation({ body, req });

    expect(result).toEqual({ status: 404, body: { message: 'Reservation not found' } });
  });
});

describe('accept', () => {
  const existing = { values: { id: '5', orgId: 5, borrower: 'u2', status: 'pending' } };

  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.accept({ body: { itemId: 1, reservationId: '5' }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.accept).not.toHaveBeenCalled();
  });

  it('returns 401 when the user is neither an admin nor a super admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);

    const result = await routes.accept({ body: { itemId: 1, reservationId: '5' }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.accept).not.toHaveBeenCalled();
  });

  it('returns 409 when the item is damaged or unavailable', async () => {
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedIsBookable.mockResolvedValue(false);

    const result = await routes.accept({ body: { itemId: 1, reservationId: '5' }, req });

    expect(result).toEqual({
      status: 409,
      body: { message: 'This item is damaged or unavailable and cannot be reserved' }
    });
    expect(mockedReservation.accept).not.toHaveBeenCalled();
  });

  it('accepts the reservation for admins', async () => {
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedReservation.accept.mockResolvedValue(undefined);

    const result = await routes.accept({ body: { itemId: 1, reservationId: '5' }, req });

    expect(mockedReservation.accept).toHaveBeenCalledWith(1, '5');
    expect(result).toEqual({ status: 200, body: {} });
  });

  it('accepts the reservation for super admins who are not admins', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(true);
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedReservation.accept.mockResolvedValue(undefined);

    const result = await routes.accept({ body: { itemId: 1, reservationId: '5' }, req });

    expect(mockedReservation.accept).toHaveBeenCalledWith(1, '5');
    expect(result).toEqual({ status: 200, body: {} });
  });

  it('maps an HttpError via errorResponse', async () => {
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.accept.mockRejectedValue(new HttpError(404, 'Reservation not found'));

    const result = await routes.accept({ body: { itemId: 1, reservationId: '5' }, req });

    expect(result).toEqual({ status: 404, body: { message: 'Reservation not found' } });
  });
});

describe('reject', () => {
  const existing = { values: { id: '5', orgId: 5, borrower: 'u2', status: 'pending' } };

  it('returns 401 when the user is neither an admin nor a super admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);

    const result = await routes.reject({ body: { itemId: 1, reservationId: '5' }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.reject).not.toHaveBeenCalled();
  });

  it('rejects the reservation for admins', async () => {
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.getByIdAndItem.mockResolvedValue(existing);
    mockedReservation.reject.mockResolvedValue(undefined);

    const result = await routes.reject({ body: { itemId: 1, reservationId: '5' }, req });

    expect(mockedReservation.reject).toHaveBeenCalledWith(1, '5');
    expect(result).toEqual({ status: 200, body: {} });
  });

  it('maps an HttpError via errorResponse', async () => {
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.reject.mockRejectedValue(new HttpError(404, 'Reservation not found'));

    const result = await routes.reject({ body: { itemId: 1, reservationId: '5' }, req });

    expect(result).toEqual({ status: 404, body: { message: 'Reservation not found' } });
  });
});

describe('getStreamToken', () => {
  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.getStreamToken({ body: { scopes: ['org:5'] }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
  });

  it('grants the orgs scope to any signed-in user', async () => {
    mockedIsSuperAdmin.mockResolvedValue(false);

    const result = await routes.getStreamToken({ body: { scopes: ['orgs'] }, req });

    expect(result.status).toBe(200);
    const body = result.body as { token: string; expiresInMs: number };
    expect(body.expiresInMs).toBeGreaterThan(0);
    expect(verifyStreamToken(body.token, mockStreamTokenSecret)).toEqual({
      userId: 'u1',
      scopes: ['orgs']
    });
  });

  it('grants an org scope to members of that org', async () => {
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedIsMemberOfOrgById.mockResolvedValue(true);

    const result = await routes.getStreamToken({ body: { scopes: ['org:5'] }, req });

    expect(result.status).toBe(200);
    const body = result.body as { token: string };
    expect(verifyStreamToken(body.token, mockStreamTokenSecret)).toEqual({
      userId: 'u1',
      scopes: ['org:5']
    });
  });

  it('denies an org scope to non-members', async () => {
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedIsMemberOfOrgById.mockResolvedValue(false);

    const result = await routes.getStreamToken({ body: { scopes: ['org:5'] }, req });

    expect(result.status).toBe(200);
    const body = result.body as { token: string };
    expect(verifyStreamToken(body.token, mockStreamTokenSecret)).toEqual({
      userId: 'u1',
      scopes: []
    });
  });

  it('grants an org scope to super admins without membership', async () => {
    mockedIsSuperAdmin.mockResolvedValue(true);
    mockedIsMemberOfOrgById.mockResolvedValue(false);

    const result = await routes.getStreamToken({ body: { scopes: ['org:5'] }, req });

    expect(result.status).toBe(200);
    const body = result.body as { token: string };
    expect(verifyStreamToken(body.token, mockStreamTokenSecret)).toEqual({
      userId: 'u1',
      scopes: ['org:5']
    });
  });

  it('grants the items scope only to super admins', async () => {
    mockedIsSuperAdmin.mockResolvedValue(false);

    const denied = await routes.getStreamToken({ body: { scopes: ['items'] }, req });
    expect(
      verifyStreamToken((denied.body as { token: string }).token, mockStreamTokenSecret)
    ).toEqual({
      userId: 'u1',
      scopes: []
    });

    mockedIsSuperAdmin.mockResolvedValue(true);

    const granted = await routes.getStreamToken({ body: { scopes: ['items'] }, req });
    expect(
      verifyStreamToken((granted.body as { token: string }).token, mockStreamTokenSecret)
    ).toEqual({
      userId: 'u1',
      scopes: ['items']
    });
  });

  it('ignores unrecognized scopes', async () => {
    mockedIsSuperAdmin.mockResolvedValue(false);

    const result = await routes.getStreamToken({ body: { scopes: ['bogus', 'org:'] }, req });

    expect(result.status).toBe(200);
    const body = result.body as { token: string };
    expect(verifyStreamToken(body.token, mockStreamTokenSecret)).toEqual({
      userId: 'u1',
      scopes: []
    });
  });

  it('maps an HttpError via errorResponse', async () => {
    mockedIsSuperAdmin.mockRejectedValue(new HttpError(404, 'Org not found'));

    const result = await routes.getStreamToken({ body: { scopes: ['orgs'] }, req });

    expect(result).toEqual({ status: 404, body: { message: 'Org not found' } });
  });
});

describe('checkOut', () => {
  const reservation = { values: { id: '5', itemId: 1, borrower: 'u1', status: 'accepted' } };

  beforeEach(() => {
    mockedItemGetByReservationId.mockResolvedValue({ values: { id: 1, is_available: true } });
  });

  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.checkOut({ body: { reservationId: 5 }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.getById).not.toHaveBeenCalled();
  });

  it('returns 404 when the reservation does not exist', async () => {
    mockedReservation.getById.mockResolvedValue(null);

    const result = await routes.checkOut({ body: { reservationId: 5 }, req });

    expect(result).toEqual({ status: 404, body: { message: 'Reservation not found' } });
    expect(mockedItemEdit).not.toHaveBeenCalled();
  });

  it('returns 403 when a non-admin user is not the borrower', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.getById.mockResolvedValue({
      values: { id: '5', itemId: 1, borrower: 'u2', status: 'accepted' }
    });

    const result = await routes.checkOut({ body: { reservationId: 5 }, req });

    expect(result).toEqual({ status: 403, body: { message: '403 forbidden' } });
    expect(mockedItemEdit).not.toHaveBeenCalled();
  });

  it('returns 401 when an admin is not the borrower', async () => {
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedReservation.getById.mockResolvedValue({
      values: { id: '5', itemId: 1, borrower: 'u2', status: 'accepted' }
    });

    const result = await routes.checkOut({ body: { reservationId: 5 }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItemEdit).not.toHaveBeenCalled();
  });

  it('returns 401 when a super admin is not the borrower', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(true);
    mockedReservation.getById.mockResolvedValue({
      values: { id: '5', itemId: 1, borrower: 'u2', status: 'accepted' }
    });

    const result = await routes.checkOut({ body: { reservationId: 5 }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItemEdit).not.toHaveBeenCalled();
  });

  it('returns 400 when the reservation has been canceled', async () => {
    mockedReservation.getById.mockResolvedValue({
      values: { id: '5', itemId: 1, borrower: 'u1', status: 'canceled' }
    });

    const result = await routes.checkOut({ body: { reservationId: 5 }, req });

    expect(result).toEqual({
      status: 400,
      body: { message: 'This reservation is not accepted' }
    });
    expect(mockedItemEdit).not.toHaveBeenCalled();
  });

  it('returns 400 when the reservation is still pending', async () => {
    mockedReservation.getById.mockResolvedValue({
      values: { id: '5', itemId: 1, borrower: 'u1', status: 'pending' }
    });

    const result = await routes.checkOut({ body: { reservationId: 5 }, req });

    expect(result).toEqual({
      status: 400,
      body: { message: 'This reservation is not accepted' }
    });
    expect(mockedItemEdit).not.toHaveBeenCalled();
  });

  it('returns 400 when the item is damaged or unavailable', async () => {
    mockedReservation.getById.mockResolvedValue(reservation);
    mockedIsBookable.mockResolvedValue(false);

    const result = await routes.checkOut({ body: { reservationId: 5 }, req });

    expect(result).toEqual({
      status: 400,
      body: { message: 'This item is damaged or unavailable and cannot be checked out' }
    });
    expect(mockedItemEdit).not.toHaveBeenCalled();
  });

  it('marks the item as lent out and publishes an item event when the borrower checks out', async () => {
    const itemValues = {
      id: 1,
      name: 'HDMI cable',
      description: null,
      is_available: true,
      is_lent_out: true,
      is_damaged: false
    };
    mockedReservation.getById.mockResolvedValue(reservation);
    mockedItemEdit.mockResolvedValue({ values: itemValues });
    mockedItemGetOrgId.mockResolvedValue(5);

    const result = await routes.checkOut({ body: { reservationId: 5 }, req });

    expect(mockedItemEdit).toHaveBeenCalledWith(1, { is_lent_out: true });
    expect(mockedItemGetOrgId).toHaveBeenCalledWith(1);
    expect(buildItemEvent).toHaveBeenCalledWith('updated', 5, itemValues);
    expect(publishItemEvent).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ status: 200, body: {} });
  });
});

describe('getWithOrgPath', () => {
  it('returns 401 when the user is neither an admin nor a super admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);

    const result = await routes.getWithOrgPath({ params: { orgPath: 'org1' }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedReservation.getAllByOrgPath).not.toHaveBeenCalled();
  });

  it('returns the reservation values for admins', async () => {
    mockedIsAdmin.mockResolvedValue(true);
    mockedIsSuperAdmin.mockResolvedValue(false);
    const values = { id: '7', status: 'accepted' };
    mockedReservation.getAllByOrgPath.mockResolvedValue([{ values }]);

    const result = await routes.getWithOrgPath({ params: { orgPath: 'org1' }, req });

    expect(mockedReservation.getAllByOrgPath).toHaveBeenCalledWith('org1');
    expect(result).toEqual({ status: 200, body: [values] });
  });
});
