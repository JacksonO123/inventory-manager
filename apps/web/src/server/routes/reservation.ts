import type { IncomingHttpHeaders } from 'http';
import { rootWebRouter } from '@invm/api-contracts/web';
import { signStreamToken, STREAM_TOKEN_TTL_MS } from '@invm/push-service';
import { createNextRoute } from '@ts-rest/next';
import { unauthorizedResponse, forbiddenResponse } from './utils/constants';
import { incomingHeadersToHeaders } from './utils/headers';
import {
  buildItemEvent,
  buildReservationEvent,
  publishItemEvent,
  publishReservationEvent
} from './utils/publish';
import { auth } from '../auth';
import { env } from '../../env';
import { errorResponse } from './utils/errors';
import { HttpError } from '../errors';
import { hoursBetween } from '../../utils/date';
import { MAX_FREE_RESERVE_HOURS } from '../../utils/constants';
import { Reservation } from '../model/Reservation';
import { SuperAdmin } from '../model/SuperAdmin';
import { User } from '../model/User';
import { Admin } from '../model/Admin';
import { Item } from '../model/Item';
import { redactBorrowerNames } from './utils/reservations';

type ReservationAuthBody = { itemId: number; reservationId: number };

const OUT_OF_SERVICE_MESSAGE = 'This item is damaged or unavailable and cannot be reserved';

async function authorizeReservation(headers: IncomingHttpHeaders, body: ReservationAuthBody) {
  const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(headers) });
  if (session === null) return unauthorizedResponse;

  const [existing, isAdmin, isSuperAdmin] = await Promise.all([
    Reservation.getByIdAndItem(body.itemId, body.reservationId),
    Admin.isAdmin(session.user.id),
    SuperAdmin.isSuperAdmin(session.user.id)
  ]);

  if (existing === null) {
    return { status: 404, body: { message: 'Reservation not found' } } as const;
  }

  if (!isAdmin && !isSuperAdmin && existing.values.borrower !== session.user.id) {
    return unauthorizedResponse;
  }

  return { status: 200, body: { reservation: existing } } as const;
}

export const reservationRoute = createNextRoute(rootWebRouter.reservation, {
  addReservation: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      if (body.event.end <= body.event.start) {
        return { status: 500, body: { message: 'End date is less than or equal to start date' } };
      }

      const numHours = hoursBetween(body.event.start, body.event.end);

      const [targetUser, isAdmin, isSuperAdmin] = await Promise.all([
        User.getByEmail(body.borrowerEmail),
        Admin.isAdmin(session.user.id),
        SuperAdmin.isSuperAdmin(session.user.id)
      ]);

      if (targetUser === undefined) {
        return { status: 400, body: { message: 'No user found with that email' } };
      }

      const isSelf = targetUser.values.id === session.user.id;
      if (!isSelf && !isAdmin && !isSuperAdmin) return unauthorizedResponse;

      const canReserveDirectly = (isAdmin || isSuperAdmin) && !isSelf;
      if (
        numHours > MAX_FREE_RESERVE_HOURS &&
        !canReserveDirectly &&
        body.event.status !== 'pending'
      ) {
        return { status: 500, body: { message: 'Event too long, send a request instead' } };
      }

      // The event's org and item are what gets stored, so they must match the outer ids
      const { orgId, itemId } = body.event;
      if (orgId !== body.orgId || itemId !== body.itemId) {
        return { status: 400, body: { message: 'Org or item does not match the reservation' } };
      }

      const [requesterIsMember, borrowerIsMember, itemInOrg, itemBookable] = await Promise.all([
        User.isMemberOfOrgById(session.user.id, orgId),
        isSelf ? Promise.resolve(true) : User.isMemberOfOrgById(targetUser.values.id, orgId),
        Item.isInOrg(itemId, orgId),
        Item.isBookable(itemId)
      ]);

      // Super admins can book in any org; everyone else only in orgs they belong to
      if (!isSuperAdmin && !requesterIsMember) return unauthorizedResponse;
      if (!isSelf && !borrowerIsMember) {
        return { status: 400, body: { message: 'That user is not a member of this org' } };
      }
      if (!itemInOrg) {
        return { status: 400, body: { message: 'Item does not belong to this org' } };
      }
      if (!itemBookable) {
        return { status: 409, body: { message: OUT_OF_SERVICE_MESSAGE } };
      }

      const event = await Reservation.create(body.event, targetUser.values.id, body.event.status);

      if (event === null) {
        return { status: 409, body: { message: 'Reservation overlaps' } };
      }

      await publishReservationEvent(
        buildReservationEvent('created', body.orgId, body.itemId, {
          ...event.values,
          borrowerName: targetUser.values.name,
          borrowerEmail: targetUser.values.email
        })
      );

      return {
        status: 200,
        body: {
          ...event.values,
          borrowerName: targetUser.values.name,
          borrowerEmail: targetUser.values.email
        }
      };
    } catch (err) {
      return errorResponse(err);
    }
  },
  getByItemIdAndOrgPathBetweenDates: async ({ req, body, params }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const [isSuperAdmin, isAdmin, memberOfOrg] = await Promise.all([
        SuperAdmin.isSuperAdmin(session.user.id),
        Admin.isAdmin(session.user.id),
        User.isMemberOfOrgById(session.user.id, params.orgId)
      ]);

      if (!isSuperAdmin && !memberOfOrg) {
        return unauthorizedResponse;
      }

      const reservations = await Reservation.getByItemIdAndOrgIdBetweenDates(
        params.orgId,
        params.itemId,
        body.start,
        body.end
      );

      return {
        status: 200,
        body: redactBorrowerNames(
          reservations.map((reservation) => ({ ...reservation, id: reservation.id + '' })),
          session.user.id,
          isAdmin || isSuperAdmin
        )
      };
    } catch (err) {
      return errorResponse(err);
    }
  },
  getWithOrgIdBetweenDates: async ({ req, params, body }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const [isSuperAdmin, isAdmin, memberOfOrg] = await Promise.all([
        SuperAdmin.isSuperAdmin(session.user.id),
        Admin.isAdmin(session.user.id),
        User.isMemberOfOrgById(session.user.id, params.orgId)
      ]);

      if (!isSuperAdmin && !memberOfOrg) {
        return unauthorizedResponse;
      }

      const reservations = await Reservation.getByOrgIdBetweenDates(
        params.orgId,
        body.start,
        body.end
      );

      return {
        status: 200,
        body: redactBorrowerNames(
          reservations.map((reservation) => ({ ...reservation, id: reservation.id + '' })),
          session.user.id,
          isAdmin || isSuperAdmin
        )
      };
    } catch (err) {
      return errorResponse(err);
    }
  },
  updateReservation: async ({ body, req }) => {
    try {
      if (body.end <= body.start) {
        return { status: 500, body: { message: 'End date is less than or equal to start date' } };
      }

      const authz = await authorizeReservation(req.headers, body);
      if (authz.status !== 200) return authz;

      const existing = authz.body.reservation;
      const numHours = hoursBetween(body.start, body.end);
      if (numHours > MAX_FREE_RESERVE_HOURS && existing.values.status !== 'pending') {
        return {
          status: 422,
          body: { message: 'Cannot extend an accepted reservation beyond the free limit' }
        };
      }

      const event = await Reservation.update(body.itemId, body.reservationId, body.start, body.end);

      if (event === null) {
        return { status: 409, body: { message: 'Reservation overlaps' } };
      }

      await publishReservationEvent(
        buildReservationEvent('updated', existing.values.orgId, body.itemId, event.values)
      );

      return { status: 200, body: { id: event.values.id } };
    } catch (err) {
      return errorResponse(err);
    }
  },
  deleteReservation: async ({ body, req }) => {
    try {
      const authz = await authorizeReservation(req.headers, body);
      if (authz.status !== 200) return authz;

      const existing = authz.body.reservation;
      await Reservation.cancel(body.itemId, body.reservationId);

      await publishReservationEvent(
        buildReservationEvent('deleted', existing.values.orgId, body.itemId, existing.values)
      );

      return { status: 200, body: {} };
    } catch (err) {
      return errorResponse(err);
    }
  },
  accept: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const [isAdmin, isSuperAdmin] = await Promise.all([
        Admin.isAdmin(session.user.id),
        SuperAdmin.isSuperAdmin(session.user.id)
      ]);

      if (!isAdmin && !isSuperAdmin) {
        return unauthorizedResponse;
      }

      const existing = await Reservation.getByIdAndItem(body.itemId, body.reservationId);
      if (existing === null) {
        return { status: 404, body: { message: 'Reservation not found' } } as const;
      }

      if (!(await Item.isBookable(body.itemId))) {
        return { status: 409, body: { message: OUT_OF_SERVICE_MESSAGE } } as const;
      }

      await Reservation.accept(body.itemId, body.reservationId);

      await publishReservationEvent(
        buildReservationEvent('status-changed', existing.values.orgId, body.itemId, {
          ...existing.values,
          status: 'accepted'
        })
      );

      return { status: 200, body: {} };
    } catch (err) {
      return errorResponse(err);
    }
  },
  reject: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const [isAdmin, isSuperAdmin] = await Promise.all([
        Admin.isAdmin(session.user.id),
        SuperAdmin.isSuperAdmin(session.user.id)
      ]);

      if (!isAdmin && !isSuperAdmin) {
        return unauthorizedResponse;
      }

      const existing = await Reservation.getByIdAndItem(body.itemId, body.reservationId);
      if (existing === null) {
        return { status: 404, body: { message: 'Reservation not found' } } as const;
      }

      await Reservation.reject(body.itemId, body.reservationId);

      await publishReservationEvent(
        buildReservationEvent('deleted', existing.values.orgId, body.itemId, existing.values)
      );

      return { status: 200, body: {} };
    } catch (err) {
      return errorResponse(err);
    }
  },
  getStreamToken: async ({ req, body }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const isSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      const grantedScopes: string[] = [];

      for (const scope of body.scopes) {
        if (scope === 'orgs') {
          grantedScopes.push(scope);
          continue;
        }

        if (scope === 'items') {
          if (isSuperAdmin) grantedScopes.push(scope);
          continue;
        }

        const orgMatch = /^org:(\d+)$/.exec(scope);
        if (orgMatch !== null) {
          const orgId = Number(orgMatch[1]);
          if (isSuperAdmin || (await User.isMemberOfOrgById(session.user.id, orgId))) {
            grantedScopes.push(scope);
          }
        }
      }

      const token = signStreamToken(
        { userId: session.user.id, scopes: grantedScopes },
        env.BETTER_AUTH_SECRET
      );

      return { status: 200, body: { token, expiresInMs: STREAM_TOKEN_TTL_MS } };
    } catch (err) {
      return errorResponse(err);
    }
  },
  checkOut: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const reservation = await Reservation.getById(body.reservationId);
      if (reservation === null) {
        throw new HttpError(404, 'Reservation not found');
      }

      if (reservation.values.borrower !== session.user.id) {
        const [isAdmin, isSuperAdmin] = await Promise.all([
          Admin.isAdmin(session.user.id),
          SuperAdmin.isSuperAdmin(session.user.id)
        ]);

        if (isAdmin || isSuperAdmin) {
          return unauthorizedResponse;
        }

        return forbiddenResponse;
      }

      if (reservation.values.status !== 'accepted') {
        throw new HttpError(400, 'This reservation is not accepted');
      }

      if (!(await Item.isBookable(reservation.values.itemId))) {
        throw new HttpError(400, 'This item is damaged or unavailable and cannot be checked out');
      }

      const [updatedItem, orgId] = await Promise.all([
        Item.edit(reservation.values.itemId, { is_lent_out: true }),
        Item.getOrgId(reservation.values.itemId)
      ]);
      if (orgId !== undefined) {
        await publishItemEvent(buildItemEvent('updated', orgId, updatedItem.values));
      }

      return { status: 200, body: {} };
    } catch (err) {
      return errorResponse(err);
    }
  },
  getWithOrgPath: async ({ req, params }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const [isAdmin, isSuperAdmin] = await Promise.all([
        Admin.isAdmin(session.user.id),
        SuperAdmin.isSuperAdmin(session.user.id)
      ]);

      if (!isAdmin && !isSuperAdmin) {
        return unauthorizedResponse;
      }

      const reservations = await Reservation.getAllByOrgPath(params.orgPath);
      return { status: 200, body: reservations.map((reservation) => reservation.values) };
    } catch (err) {
      return errorResponse(err);
    }
  }
});
