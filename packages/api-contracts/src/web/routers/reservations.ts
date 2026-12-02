import {
  errorMsgSchema,
  reservationSchema,
  partialReservationSchema,
  unrefinedReservationSchema,
  reservationStatusEnum
} from '@invm/api-contracts/schemas';
import { c } from '../../contract';
import { z } from 'zod';

export const reservationRouter = c.router(
  {
    addReservation: {
      path: '/add',
      method: 'PUT',
      body: z.object({
        orgId: z.number().int().gte(0),
        itemId: z.number().int().gte(0),
        event: partialReservationSchema.extend({ status: unrefinedReservationSchema.shape.status }),
        borrowerEmail: z.email()
      }),
      responses: {
        200: reservationSchema,
        400: errorMsgSchema,
        500: errorMsgSchema,
        401: errorMsgSchema,
        409: errorMsgSchema
      }
    },
    getByItemIdAndOrgPathBetweenDates: {
      path: '/get-by-item-between-dates/:orgId/:itemId',
      method: 'POST',
      pathParams: z.object({
        orgId: z.coerce.number().int().gte(0),
        itemId: z.coerce.number().int().gte(0)
      }),
      body: z.object({
        start: z.coerce.date(),
        end: z.coerce.date()
      }),
      responses: {
        200: z.array(reservationSchema),
        401: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    getWithOrgPath: {
      path: '/get-by-org/:orgPath',
      method: 'GET',
      pathParams: z.object({
        orgPath: z.string().min(1)
      }),
      responses: {
        200: z.array(reservationSchema),
        401: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    getWithOrgIdBetweenDates: {
      path: '/get-between-dates/:orgId',
      method: 'POST',
      pathParams: z.object({
        orgId: z.coerce.number().int().gte(0)
      }),
      body: z.object({
        start: z.coerce.date(),
        end: z.coerce.date()
      }),
      responses: {
        200: z.array(reservationSchema),
        401: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    updateReservation: {
      path: '/update',
      method: 'PUT',
      body: z.object({
        itemId: z.number().int().gte(0),
        reservationId: z.number().int().gte(0),
        start: z.coerce.date(),
        end: z.coerce.date()
      }),
      responses: {
        200: z.object({
          id: z.string().min(1),
          status: reservationStatusEnum
        }),
        401: errorMsgSchema,
        404: errorMsgSchema,
        409: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    deleteReservation: {
      path: '/delete',
      method: 'DELETE',
      body: z.object({
        itemId: z.number().int().gte(0),
        reservationId: z.number().int().gte(0)
      }),
      responses: {
        200: z.object({}),
        401: errorMsgSchema,
        404: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    accept: {
      path: '/accept',
      method: 'POST',
      body: z.object({
        itemId: z.number().int().gte(0),
        reservationId: z.number().int().gte(0)
      }),
      responses: {
        200: z.object({}),
        401: errorMsgSchema,
        404: errorMsgSchema,
        409: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    reject: {
      path: '/reject',
      method: 'POST',
      body: z.object({
        itemId: z.number().int().gte(0),
        reservationId: z.number().int().gte(0)
      }),
      responses: {
        200: z.object({}),
        401: errorMsgSchema,
        404: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    getStreamToken: {
      path: '/stream-token',
      method: 'POST',
      body: z.object({
        scopes: z.array(z.string().min(1)).min(1)
      }),
      responses: {
        200: z.object({
          token: z.string().min(1),
          expiresInMs: z.number().int().positive()
        }),
        401: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    checkOut: {
      path: '/check-out',
      method: 'POST',
      body: z.object({
        reservationId: z.number().int().gte(0)
      }),
      responses: {
        200: z.object({}),
        400: errorMsgSchema,
        401: errorMsgSchema,
        403: errorMsgSchema,
        404: errorMsgSchema,
        500: errorMsgSchema
      }
    }
  },
  { pathPrefix: '/reservation' }
);
