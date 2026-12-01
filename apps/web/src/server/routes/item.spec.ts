/**
 * @jest-environment node
 */
import { nextItemRoute } from './item';
import { auth } from '../auth';
import { Item } from '../model/Item';
import { SuperAdmin } from '../model/SuperAdmin';
import { User } from '../model/User';
import { HttpError } from '../errors';
import { Admin } from '../model/Admin';
import { buildItemEvent, publishItemEvent } from './utils/publish';

jest.mock('@ts-rest/next', () => ({
  createNextRoute: (_router: unknown, handlers: unknown) => handlers
}));
jest.mock('./utils/publish', () => ({
  buildItemEvent: jest.fn(),
  publishItemEvent: jest.fn()
}));
jest.mock('../auth', () => ({ auth: { api: { getSession: jest.fn() } } }));
jest.mock('../model/Item', () => ({
  Item: {
    create: jest.fn(),
    getByIdAndOrgPath: jest.fn(),
    getAllGroupByOrgs: jest.fn(),
    edit: jest.fn(),
    delete: jest.fn(),
    getOrgId: jest.fn()
  }
}));
jest.mock('../model/Admin', () => ({
  Admin: { isAdmin: jest.fn() }
}));
jest.mock('../model/SuperAdmin', () => ({
  SuperAdmin: { isSuperAdmin: jest.fn() }
}));
jest.mock('../model/User', () => ({ User: { isMemberOfOrgByPath: jest.fn() } }));

const mockedGetSession = (auth as unknown as { api: { getSession: jest.Mock } }).api.getSession;
const mockedItem = Item as unknown as {
  create: jest.Mock;
  getByIdAndOrgPath: jest.Mock;
  getAllGroupByOrgs: jest.Mock;
  edit: jest.Mock;
  delete: jest.Mock;
  getOrgId: jest.Mock;
};
const mockedIsAdmin = Admin.isAdmin as jest.Mock;
const mockedIsSuperAdmin = (SuperAdmin as unknown as { isSuperAdmin: jest.Mock }).isSuperAdmin;
const mockedIsMemberOfOrgByPath = (User as unknown as { isMemberOfOrgByPath: jest.Mock })
  .isMemberOfOrgByPath;

const session = { user: { id: 'u1', email: 'a@b.com' } };
const req = { headers: {} } as unknown as Request;
const itemValues = {
  id: 7,
  name: 'HDMI cable',
  description: null,
  is_available: true,
  is_lent_out: false,
  is_damaged: false
};

type RouteResult = { status: number; body?: unknown };
const routes = nextItemRoute as unknown as {
  createItem: (input: { body: unknown; req: Request }) => Promise<RouteResult>;
  getByIdAndOrgPath: (input: { params: unknown; req: Request }) => Promise<RouteResult>;
  getAll: (input: { req: Request }) => Promise<RouteResult>;
  editItem: (input: { params: unknown; body: unknown; req: Request }) => Promise<RouteResult>;
  setLentOut: (input: { params: unknown; body: unknown; req: Request }) => Promise<RouteResult>;
  deleteItem: (input: { params: unknown; req: Request }) => Promise<RouteResult>;
};

beforeEach(() => {
  jest.resetAllMocks();
  mockedGetSession.mockResolvedValue(session);
});

describe('createItem', () => {
  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.createItem({ body: { orgId: 5 }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.create).not.toHaveBeenCalled();
  });

  it('splits the orgId out of the body and returns the created id and status', async () => {
    mockedIsAdmin.mockResolvedValue(true);
    mockedItem.create.mockResolvedValue({ values: itemValues });

    const result = await routes.createItem({
      body: {
        orgId: 5,
        name: 'HDMI cable',
        description: null,
        is_available: true,
        is_damaged: false
      },
      req
    });

    expect(mockedItem.create).toHaveBeenCalledWith(
      { name: 'HDMI cable', description: null, is_available: true, is_damaged: false },
      5
    );
    expect(buildItemEvent).toHaveBeenCalledWith('created', 5, itemValues);
    expect(publishItemEvent).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      status: 200,
      body: { id: 7, is_available: true, is_lent_out: false, is_damaged: false }
    });
  });

  it('maps a thrown error to a 500 with the error stringified', async () => {
    mockedIsAdmin.mockResolvedValue(true);
    mockedItem.create.mockRejectedValue(new Error('boom'));

    const result = await routes.createItem({
      body: { orgId: 5, name: 'x', description: null, is_available: true, is_damaged: false },
      req
    });

    expect(result).toEqual({ status: 500, body: { message: 'Error: boom' } });
  });

  it('allows a super admin who is not an admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(true);
    mockedItem.create.mockResolvedValue({ values: itemValues });

    const result = await routes.createItem({
      body: {
        orgId: 5,
        name: 'HDMI cable',
        description: null,
        is_available: true,
        is_damaged: false
      },
      req
    });

    expect(result.status).toBe(200);
    expect(mockedItem.create).toHaveBeenCalled();
  });

  it('returns 401 for a session that is not an admin or super admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);

    const result = await routes.createItem({ body: { orgId: 5 }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.create).not.toHaveBeenCalled();
  });
});

describe('getByIdAndOrgPath', () => {
  beforeEach(() => {
    mockedIsSuperAdmin.mockResolvedValue(false);
    mockedIsMemberOfOrgByPath.mockResolvedValue(true);
  });

  it('returns 401 when the user is not a member of the org', async () => {
    mockedIsMemberOfOrgByPath.mockResolvedValue(false);

    const result = await routes.getByIdAndOrgPath({ params: { id: 1, orgPath: 'org1' }, req });

    expect(mockedIsMemberOfOrgByPath).toHaveBeenCalledWith('u1', 'org1');
    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.getByIdAndOrgPath).not.toHaveBeenCalled();
  });

  it('lets a super admin read items in orgs they are not a member of', async () => {
    mockedIsSuperAdmin.mockResolvedValue(true);
    mockedIsMemberOfOrgByPath.mockResolvedValue(false);
    mockedItem.getByIdAndOrgPath.mockResolvedValue({ values: itemValues });

    const result = await routes.getByIdAndOrgPath({ params: { id: 1, orgPath: 'org1' }, req });

    expect(result).toEqual({ status: 200, body: itemValues });
  });

  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.getByIdAndOrgPath({ params: { id: 1, orgPath: 'org1' }, req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.getByIdAndOrgPath).not.toHaveBeenCalled();
  });

  it('returns the item values for the params', async () => {
    mockedItem.getByIdAndOrgPath.mockResolvedValue({ values: itemValues });

    const result = await routes.getByIdAndOrgPath({ params: { id: 1, orgPath: 'org1' }, req });

    expect(mockedItem.getByIdAndOrgPath).toHaveBeenCalledWith(1, 'org1');
    expect(result).toEqual({ status: 200, body: itemValues });
  });

  it('maps an HttpError to its status', async () => {
    mockedItem.getByIdAndOrgPath.mockRejectedValue(new HttpError(404, 'Item not found'));

    const result = await routes.getByIdAndOrgPath({ params: { id: 1, orgPath: 'org1' }, req });

    expect(result).toEqual({ status: 404, body: { message: 'Item not found' } });
  });

  it('maps a plain Error to a 500', async () => {
    mockedItem.getByIdAndOrgPath.mockRejectedValue(new Error('db down'));

    const result = await routes.getByIdAndOrgPath({ params: { id: 1, orgPath: 'org1' }, req });

    expect(result).toEqual({ status: 500, body: { message: 'db down' } });
  });
});

describe('getAll', () => {
  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.getAll({ req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.getAllGroupByOrgs).not.toHaveBeenCalled();
  });

  it('returns 401 for a session that is not a super admin', async () => {
    mockedIsSuperAdmin.mockResolvedValue(false);

    const result = await routes.getAll({ req });

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.getAllGroupByOrgs).not.toHaveBeenCalled();
  });

  it('returns the items grouped by org for a super admin', async () => {
    mockedIsSuperAdmin.mockResolvedValue(true);
    const grouped = [{ orgId: 1, items: [itemValues] }];
    mockedItem.getAllGroupByOrgs.mockResolvedValue(grouped);

    const result = await routes.getAll({ req });

    expect(mockedIsSuperAdmin).toHaveBeenCalledWith('u1');
    expect(result).toEqual({ status: 200, body: grouped });
  });
});

describe('editItem', () => {
  const input = { params: { id: 7 }, body: { name: 'USB cable' }, req };

  beforeEach(() => {
    mockedIsAdmin.mockResolvedValue(true);
  });

  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.editItem(input);

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.edit).not.toHaveBeenCalled();
  });

  it('returns 401 for a session that is not an admin or super admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);

    const result = await routes.editItem(input);

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.edit).not.toHaveBeenCalled();
  });

  it('edits the item and returns its id', async () => {
    mockedItem.edit.mockResolvedValue({ values: itemValues });
    mockedItem.getOrgId.mockResolvedValue(5);

    const result = await routes.editItem(input);

    expect(mockedIsAdmin).toHaveBeenCalledWith('u1');
    expect(mockedIsSuperAdmin).toHaveBeenCalledWith('u1');
    expect(mockedItem.edit).toHaveBeenCalledWith(7, { name: 'USB cable' });
    expect(mockedItem.getOrgId).toHaveBeenCalledWith(7);
    expect(buildItemEvent).toHaveBeenCalledWith('updated', 5, itemValues);
    expect(publishItemEvent).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ status: 200, body: { id: 7 } });
  });

  it('maps a 400 HttpError to its status', async () => {
    mockedItem.edit.mockRejectedValue(new HttpError(400, 'No valid edits provided'));

    const result = await routes.editItem(input);

    expect(result).toEqual({ status: 400, body: { message: 'No valid edits provided' } });
  });

  it('maps a 404 HttpError to its status', async () => {
    mockedItem.edit.mockRejectedValue(new HttpError(404, 'Item not found'));

    const result = await routes.editItem(input);

    expect(result).toEqual({ status: 404, body: { message: 'Item not found' } });
  });

  it('maps a plain Error to a 500', async () => {
    mockedItem.edit.mockRejectedValue(new Error('db down'));

    const result = await routes.editItem(input);

    expect(result).toEqual({ status: 500, body: { message: 'db down' } });
  });

  it('allows a super admin who is not an admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(true);

    const result = await routes.editItem(input);

    expect(result).toEqual({ status: 200, body: { id: 7 } });
    expect(mockedItem.edit).toHaveBeenCalledWith(7, { name: 'USB cable' });
  });
});

describe('setLentOut', () => {
  const input = { params: { id: 7 }, body: { is_lent_out: true }, req };

  beforeEach(() => {
    mockedIsAdmin.mockResolvedValue(true);
  });

  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.setLentOut(input);

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.edit).not.toHaveBeenCalled();
  });

  it('returns 401 for a session that is not an admin or super admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(false);

    const result = await routes.setLentOut(input);

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.edit).not.toHaveBeenCalled();
  });

  it('sets the lent-out flag and returns the item id', async () => {
    mockedItem.edit.mockResolvedValue({ values: itemValues });
    mockedItem.getOrgId.mockResolvedValue(5);

    const result = await routes.setLentOut(input);

    expect(mockedIsAdmin).toHaveBeenCalledWith('u1');
    expect(mockedIsSuperAdmin).toHaveBeenCalledWith('u1');
    expect(mockedItem.edit).toHaveBeenCalledWith(7, { is_lent_out: true });
    expect(mockedItem.getOrgId).toHaveBeenCalledWith(7);
    expect(buildItemEvent).toHaveBeenCalledWith('updated', 5, itemValues);
    expect(publishItemEvent).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ status: 200, body: { id: 7 } });
  });

  it('clears the lent-out flag on return', async () => {
    const result = await routes.setLentOut({ ...input, body: { is_lent_out: false } });

    expect(mockedItem.edit).toHaveBeenCalledWith(7, { is_lent_out: false });
    expect(result).toEqual({ status: 200, body: { id: 7 } });
  });

  it('maps a 404 HttpError to its status', async () => {
    mockedItem.edit.mockRejectedValue(new HttpError(404, 'Item not found'));

    const result = await routes.setLentOut(input);

    expect(result).toEqual({ status: 404, body: { message: 'Item not found' } });
  });

  it('maps a plain Error to a 500', async () => {
    mockedItem.edit.mockRejectedValue(new Error('db down'));

    const result = await routes.setLentOut(input);

    expect(result).toEqual({ status: 500, body: { message: 'db down' } });
  });

  it('allows a super admin who is not an admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(true);

    const result = await routes.setLentOut(input);

    expect(result).toEqual({ status: 200, body: { id: 7 } });
    expect(mockedItem.edit).toHaveBeenCalledWith(7, { is_lent_out: true });
  });
});

describe('deleteItem', () => {
  const input = { params: { id: 7 }, req };

  beforeEach(() => {
    mockedIsAdmin.mockResolvedValue(true);
  });

  it('returns 401 when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);

    const result = await routes.deleteItem(input);

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.delete).not.toHaveBeenCalled();
  });

  it('returns 401 for a session that is not an admin or super admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);

    const result = await routes.deleteItem(input);

    expect(result).toEqual({ status: 401, body: { message: '401 unauthorized' } });
    expect(mockedItem.delete).not.toHaveBeenCalled();
  });

  it('deletes the item and returns its id', async () => {
    mockedItem.delete.mockResolvedValue({ values: itemValues });
    mockedItem.getOrgId.mockResolvedValue(5);

    const result = await routes.deleteItem(input);

    expect(mockedIsAdmin).toHaveBeenCalledWith('u1');
    expect(mockedIsSuperAdmin).toHaveBeenCalledWith('u1');
    expect(mockedItem.getOrgId).toHaveBeenCalledWith(7);
    expect(mockedItem.delete).toHaveBeenCalledWith(7);
    expect(buildItemEvent).toHaveBeenCalledWith('deleted', 5, itemValues);
    expect(publishItemEvent).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ status: 200, body: { id: 7 } });
  });

  it('maps a 404 HttpError to its status', async () => {
    mockedItem.delete.mockRejectedValue(new HttpError(404, 'Item not found'));

    const result = await routes.deleteItem(input);

    expect(result).toEqual({ status: 404, body: { message: 'Item not found' } });
  });

  it('maps a 409 HttpError to its status', async () => {
    mockedItem.delete.mockRejectedValue(new HttpError(409, 'Item is currently lent out'));

    const result = await routes.deleteItem(input);

    expect(result).toEqual({ status: 409, body: { message: 'Item is currently lent out' } });
  });

  it('maps a plain Error to a 500', async () => {
    mockedItem.delete.mockRejectedValue(new Error('db down'));

    const result = await routes.deleteItem(input);

    expect(result).toEqual({ status: 500, body: { message: 'db down' } });
  });

  it('allows a super admin who is not an admin', async () => {
    mockedIsAdmin.mockResolvedValue(false);
    mockedIsSuperAdmin.mockResolvedValue(true);

    const result = await routes.deleteItem(input);

    expect(result).toEqual({ status: 200, body: { id: 7 } });
    expect(mockedItem.delete).toHaveBeenCalledWith(7);
  });
});
