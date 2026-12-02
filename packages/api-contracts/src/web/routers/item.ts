import { errorMsgSchema, itemSchema, partialItemSchema } from '@invm/api-contracts/schemas';
import { c } from '../../contract';
import { z } from 'zod';

const itemIdParamsSchema = z.object({ id: z.coerce.number().int().gte(0) });

export const itemRouter = c.router(
  {
    createItem: {
      path: '/create',
      method: 'PUT',
      body: partialItemSchema.extend({ orgId: z.number().int().gte(0) }),
      responses: {
        200: z.object({ id: z.number().gte(0), is_damaged: itemSchema.shape.is_damaged }),
        401: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    getByIdAndOrgPath: {
      path: '/get/:orgPath/:id',
      method: 'GET',
      pathParams: itemIdParamsSchema.extend({
        orgPath: z.string().min(1),
        id: z.coerce.number().int().gte(0)
      }),
      responses: {
        200: itemSchema,
        401: errorMsgSchema,
        404: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    getAll: {
      path: '/get-all',
      method: 'GET',
      responses: {
        200: z.array(
          z.object({
            orgId: z.number().int().gte(0),
            items: z.array(itemSchema)
          })
        ),
        500: errorMsgSchema
      }
    },
    editItem: {
      path: '/:id',
      method: 'PUT',
      pathParams: itemIdParamsSchema,
      body: itemSchema
        .omit({ id: true, is_lent_out: true })
        .partial()
        .refine((edits) => Object.values(edits).some((value) => value !== undefined), {
          message: 'No valid edits provided'
        }),
      responses: {
        200: z.object({ id: z.number().gte(0) }),
        400: errorMsgSchema,
        401: errorMsgSchema,
        404: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    setLentOut: {
      path: '/:id/lent-out',
      method: 'PUT',
      pathParams: itemIdParamsSchema,
      body: z.object({ is_lent_out: z.boolean() }),
      responses: {
        200: z.object({ id: z.number().gte(0) }),
        400: errorMsgSchema,
        401: errorMsgSchema,
        404: errorMsgSchema,
        500: errorMsgSchema
      }
    },
    deleteItem: {
      path: '/:id',
      method: 'DELETE',
      pathParams: itemIdParamsSchema,
      body: c.noBody(),
      responses: {
        200: z.object({ id: z.number().gte(0) }),
        404: errorMsgSchema,
        401: errorMsgSchema,
        409: errorMsgSchema,
        500: errorMsgSchema
      }
    }
  },

  { pathPrefix: '/item' }
);
