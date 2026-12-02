import { rootWebRouter } from '@invm/api-contracts/web';
import { createNextRoute } from '@ts-rest/next';
import { SuperAdmin, SuperAdminWithEmail } from '../model/SuperAdmin';
import { auth } from '../auth';
import { unauthorizedResponse } from './utils/constants';
import { User } from '../model/User';
import { incomingHeadersToHeaders } from './utils/headers';
import { Admin } from '../model/Admin';
import { OrgMember } from '../model/OrgMember';

export const superAdminRoute = createNextRoute(rootWebRouter.superAdmin, {
  isSuperAdmin: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const queriedUser = await User.getById(body.id);
      if (!queriedUser) return unauthorizedResponse;

      const userIsSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!userIsSuperAdmin) {
        if (queriedUser.values.email === session.user.email) {
          return { status: 200, body: { isAdmin: false } };
        }
        return unauthorizedResponse;
      }

      const isAdmin = await SuperAdmin.isSuperAdmin(body.id);
      return { status: 200, body: { isAdmin } };
    } catch (err) {
      return { status: 500, body: { message: err + '' } };
    }
  },
  isValidSuperAdminEmail: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const isSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!isSuperAdmin) return unauthorizedResponse;

      const queriedUser = await User.getByEmail(body.email);
      if (!queriedUser) {
        return { status: 200, body: { status: 'no_user_exists' } };
      }

      const [isQueriedUserSuperAdmin, isQueriedUserAdmin] = await Promise.all([
        SuperAdmin.isSuperAdmin(queriedUser.values.id),
        Admin.isAdmin(queriedUser.values.id)
      ]);

      if (isQueriedUserSuperAdmin) {
        return { status: 200, body: { status: 'super_admin_exists' } };
      }

      if (isQueriedUserAdmin) {
        return { status: 200, body: { status: 'user_is_admin' } };
      }

      return { status: 200, body: { status: 'success' } };
    } catch (err) {
      return { status: 500, body: { message: err + '' } };
    }
  },
  isValidAdminEmail: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const isSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!isSuperAdmin) return unauthorizedResponse;

      const queriedUser = await User.getByEmail(body.email);
      if (!queriedUser) {
        return { status: 200, body: { status: 'no_user_exists' } };
      }

      const [isQueriedUserSuperAdmin, isQueriedUserAdmin] = await Promise.all([
        SuperAdmin.isSuperAdmin(queriedUser.values.id),
        Admin.isAdmin(queriedUser.values.id)
      ]);

      if (isQueriedUserAdmin) {
        return { status: 200, body: { status: 'admin_exists' } };
      }

      if (isQueriedUserSuperAdmin) {
        return { status: 200, body: { status: 'user_is_super_admin' } };
      }

      return { status: 200, body: { status: 'success' } };
    } catch (err) {
      return { status: 500, body: { message: err + '' } };
    }
  },
  addSuperAdmin: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const userIsSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!userIsSuperAdmin) return unauthorizedResponse;

      const queriedUser = await User.getByEmail(body.email);
      if (queriedUser === undefined) {
        return { status: 500, body: { message: 'User does not exist' } };
      }

      const admin = await SuperAdmin.create(queriedUser.values.id);
      if (admin === undefined) {
        return { status: 500, body: { message: 'Failed to create admin' } };
      }

      await OrgMember.removeAllForUser(queriedUser.values.id);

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

      const allAdmins = await SuperAdminWithEmail.getAll();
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
  revokeSuperAdmin: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const userIsSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!userIsSuperAdmin) return unauthorizedResponse;

      await SuperAdmin.revoke(body.userId);
      return { status: 200 };
    } catch (err) {
      return { status: 500, body: { message: err + '' } };
    }
  },
  demote: async ({ body, req }) => {
    try {
      const session = await auth.api.getSession({ headers: incomingHeadersToHeaders(req.headers) });
      if (session === null) return unauthorizedResponse;

      const userIsSuperAdmin = await SuperAdmin.isSuperAdmin(session.user.id);
      if (!userIsSuperAdmin) return unauthorizedResponse;

      const superAdmin = await SuperAdmin.getByUserId(body.userId);
      if (!superAdmin) {
        return { status: 500, body: { message: 'Failed to demote, user is not a super admin' } };
      }

      await SuperAdmin.revoke(body.userId);
      await Admin.create(superAdmin.userId);

      return { status: 200 };
    } catch (err) {
      return { status: 500, body: { message: err + '' } };
    }
  }
});
