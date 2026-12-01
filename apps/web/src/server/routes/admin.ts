import { rootWebRouter } from '@invm/api-contracts/web';
import { createNextRoute } from '@ts-rest/next';
import { Admin, AdminWithEmail } from '../model/Admin';
import { SuperAdmin } from '../model/SuperAdmin';
import { auth } from '../auth';
import { unauthorizedResponse } from './utils/constants';
import { User } from '../model/User';
import { OrgMember } from '../model/OrgMember';
import { incomingHeadersToHeaders } from './utils/headers';

export const adminRoute = createNextRoute(rootWebRouter.admin, {
  addAdmin: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const userIsSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!userIsSuperAdmin) return unauthorizedResponse;

      const queriedUser = await User.getByEmail(body.email);
      if (queriedUser === undefined) {
        return { status: 500, body: { message: 'User does not exist' } };
      }

      const admin = await Admin.create(queriedUser.values.id);
      if (admin === undefined) {
        return { status: 500, body: { message: 'Failed to create admin' } };
      }

      return { status: 200, body: { userId: admin.values.userId, id: admin.values.id } };
    } catch (err) {
      return { status: 500, body: { message: err + '' } };
    }
  },
  getAllWithEmail: async ({ req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const userIsSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!userIsSuperAdmin) return unauthorizedResponse;

      const allAdmins = await AdminWithEmail.getAll();
      return {
        status: 200,
        body: {
          admins: allAdmins.map((item) => ({
            id: item.values.id,
            userId: item.values.userId,
            email: item.email
          }))
        }
      };
    } catch (err) {
      return { status: 500, body: { message: err + '' } };
    }
  },
  revokeAdmin: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const userIsSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!userIsSuperAdmin) return unauthorizedResponse;

      await Admin.revoke(body.userId);
      return { status: 200 };
    } catch (err) {
      return { status: 500, body: { message: err + '' } };
    }
  },
  promote: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const userIsSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!userIsSuperAdmin) return unauthorizedResponse;

      const admin = await Admin.getByUserId(body.userId);
      if (!admin) {
        return { status: 500, body: { message: 'Failed to promote, user is not an admin' } };
      }

      await Admin.revoke(body.userId);
      await SuperAdmin.create(admin.values.userId);
      await OrgMember.removeAllForUser(admin.values.userId);

      return { status: 200 };
    } catch (err) {
      return { status: 500, body: { message: err + '' } };
    }
  }
});
