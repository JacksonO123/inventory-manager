import { errorMsgSchema } from '@invm/api-contracts/schemas';
import { c } from '../../contract';
import { z } from 'zod';

export const userRouter = c.router(
  {
    getAdminStatus: {
      path: '/get-admin-status',
      method: 'GET',
      responses: {
        200: z.object({
          admin: z.boolean(),
          superAdmin: z.boolean()
        }),
        500: errorMsgSchema,
        401: errorMsgSchema
      }
    },
    checkUserExists: {
      path: '/check-user-exists',
      method: 'POST',
      body: z.object({
        email: z.email()
      }),
      responses: {
        200: z.object({
          exists: z.boolean()
        }),
        401: errorMsgSchema,
        500: errorMsgSchema
      }
    }
  },
  { pathPrefix: '/user' }
);
