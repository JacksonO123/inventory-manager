import { rootWebRouter } from '@invm/api-contracts/web';
import { createNextRoute } from '@ts-rest/next';
import { Item } from '../model/Item';
import { errorResponse } from './utils/errors';
import { auth } from '../auth';
import { incomingHeadersToHeaders } from './utils/headers';
import { unauthorizedResponse } from './utils/constants';
import { Admin } from '../model/Admin';
import { SuperAdmin } from '../model/SuperAdmin';
import { User } from '../model/User';
import { buildItemEvent, publishItemEvent } from './utils/publish';

export const nextItemRoute = createNextRoute(rootWebRouter.item, {
  createItem: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;
      const [isAdmin, isSuperAdmin] = await Promise.all([
        Admin.isAdmin(session.user.id),
        SuperAdmin.isSuperAdmin(session.user.id)
      ]);
      if (!isAdmin && !isSuperAdmin) return unauthorizedResponse;
      const { orgId, ...partialItem } = body;
      const createdItem = await Item.create(partialItem, orgId);

      await publishItemEvent(buildItemEvent('created', orgId, createdItem.values));

      return {
        status: 200,
        body: {
          id: createdItem.values.id,
          is_available: createdItem.values.is_available,
          is_lent_out: createdItem.values.is_lent_out,
          is_damaged: createdItem.values.is_damaged
        }
      };
    } catch (err) {
      return { status: 500, body: { message: err + '' } };
    }
  },

  getByIdAndOrgPath: async ({ params, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      // Admins are org members too, so membership covers everyone except super admins
      const [isSuperAdmin, isMember] = await Promise.all([
        SuperAdmin.isSuperAdmin(session.user.id),
        User.isMemberOfOrgByPath(session.user.id, params.orgPath)
      ]);
      if (!isSuperAdmin && !isMember) return unauthorizedResponse;

      const item = await Item.getByIdAndOrgPath(params.id, params.orgPath);

      return { status: 200, body: item.values };
    } catch (err) {
      return errorResponse(err);
    }
  },
  getAll: async ({ req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const isSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!isSuperAdmin) return unauthorizedResponse;

      const items = await Item.getAllGroupByOrgs();

      return { status: 200, body: items };
    } catch (err) {
      return errorResponse(err);
    }
  },
  editItem: async ({ params, body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;
      const [isAdmin, isSuperAdmin] = await Promise.all([
        Admin.isAdmin(session.user.id),
        SuperAdmin.isSuperAdmin(session.user.id)
      ]);
      if (!isAdmin && !isSuperAdmin) return unauthorizedResponse;
      const [updatedItem, orgId] = await Promise.all([
        Item.edit(params.id, body),
        Item.getOrgId(params.id)
      ]);
      if (orgId !== undefined) {
        await publishItemEvent(buildItemEvent('updated', orgId, updatedItem.values));
      }
      return { status: 200, body: { id: params.id } };
    } catch (err) {
      return errorResponse(err);
    }
  },

  setLentOut: async ({ params, body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const [isAdmin, isSuperAdmin] = await Promise.all([
        Admin.isAdmin(session.user.id),
        SuperAdmin.isSuperAdmin(session.user.id)
      ]);
      if (!isAdmin && !isSuperAdmin) return unauthorizedResponse;

      const [updatedItem, orgId] = await Promise.all([
        Item.edit(params.id, { is_lent_out: body.is_lent_out }),
        Item.getOrgId(params.id)
      ]);
      if (orgId !== undefined) {
        await publishItemEvent(buildItemEvent('updated', orgId, updatedItem.values));
      }

      return { status: 200, body: { id: params.id } };
    } catch (err) {
      return errorResponse(err);
    }
  },

  deleteItem: async ({ params, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;
      const [isAdmin, isSuperAdmin] = await Promise.all([
        Admin.isAdmin(session.user.id),
        SuperAdmin.isSuperAdmin(session.user.id)
      ]);
      if (!isAdmin && !isSuperAdmin) return unauthorizedResponse;
      const orgId = await Item.getOrgId(params.id);
      const deletedItem = await Item.delete(params.id);
      if (orgId !== undefined) {
        await publishItemEvent(buildItemEvent('deleted', orgId, deletedItem.values));
      }
      return { status: 200, body: { id: params.id } };
    } catch (err) {
      return errorResponse(err);
    }
  }
});
