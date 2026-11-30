/**
 * @jest-environment node
 */
import { ZodError } from 'zod';
import { Item } from './Item';
import { fakeDb } from './fake-db';
import { itemTable, orgItemTable } from '@invm/inventory-db-utils';

jest.mock('../db', () => ({ db: require('./fake-db').fakeDb.db }));

const itemRow = {
  id: 1,
  name: 'HDMI cable',
  description: null,
  is_available: true,
  is_lent_out: false,
  is_damaged: false
};

afterEach(() => {
  jest.clearAllMocks();
  fakeDb.clear();
});

describe('Item.create', () => {
  it('parses the values, inserts the item and the org link, and returns an Item', async () => {
    fakeDb.queue([itemRow], [{ itemId: itemRow.id, orgId: 5 }]);

    const item = await Item.create({ name: 'HDMI cable', description: null, is_damaged: false }, 5);

    expect(item).toBeInstanceOf(Item);
    expect(item.values).toEqual(itemRow);

    // Both inserts run on the transaction builder, in order.
    const tx = fakeDb.builders[0]!;
    expect(tx.insert).toHaveBeenNthCalledWith(1, itemTable);
    expect(tx.insert).toHaveBeenNthCalledWith(2, orgItemTable);
    expect(tx.values).toHaveBeenNthCalledWith(1, {
      name: 'HDMI cable',
      description: null,
      is_damaged: false
    });
    expect(tx.values).toHaveBeenNthCalledWith(2, { itemId: 1, orgId: 5 });
  });

  it('rejects when the partial item fails schema validation', async () => {
    // name is required (min 1 after trim); an empty name must be rejected before any db write.
    await expect(
      Item.create({ name: '   ', description: null, is_damaged: false }, 5)
    ).rejects.toMatchObject({
      name: 'ZodError'
    });
    // and no insert should have been attempted
    expect(fakeDb.db.insert).not.toHaveBeenCalled();
  });
});

describe('Item.getByIdAndOrgPath', () => {
  it('returns an Item when a row is found', async () => {
    fakeDb.queue([itemRow]);

    const item = await Item.getByIdAndOrgPath(1, 'org1');

    expect(item).toBeInstanceOf(Item);
    expect(item.values).toEqual(itemRow);
  });

  it('throws a 404 HttpError when no row is found', async () => {
    fakeDb.queue([]);

    await expect(Item.getByIdAndOrgPath(1, 'org1')).rejects.toMatchObject({ status: 404 });
  });
});

describe('Item.getAllGroupByOrgs', () => {
  it('returns the grouped rows', async () => {
    const rows = [
      { orgId: 1, items: [itemRow] },
      { orgId: 2, items: [] }
    ];
    fakeDb.queue(rows);

    await expect(Item.getAllGroupByOrgs()).resolves.toEqual(rows);
  });
});

describe('Item.edit', () => {
  it('updates the item with the parsed values', async () => {
    fakeDb.queue([{ id: 1 }]);

    await expect(Item.edit(1, { name: '  USB cable  ' })).resolves.toBeUndefined();

    expect(fakeDb.db.update).toHaveBeenCalledWith(itemTable);
    // the schema trims the name before it is written
    expect(fakeDb.lastBuilder.set).toHaveBeenCalledWith({ name: 'USB cable' });
  });

  it('throws a 404 HttpError when no row is updated', async () => {
    fakeDb.queue([]);

    await expect(Item.edit(1, { name: 'USB cable' })).rejects.toMatchObject({
      status: 404,
      message: 'Item not found'
    });
  });

  it('throws a 400 HttpError when no edits are provided', async () => {
    await expect(Item.edit(1, {})).rejects.toMatchObject({
      status: 400,
      message: 'No valid edits provided'
    });
    // and no update should have been attempted
    expect(fakeDb.db.update).not.toHaveBeenCalled();
  });

  it('rejects when the edit fails schema validation', async () => {
    await expect(Item.edit(1, { name: '   ' })).rejects.toBeInstanceOf(ZodError);
    expect(fakeDb.db.update).not.toHaveBeenCalled();
  });
});

describe('Item.delete', () => {
  it('deletes the item without a follow-up lookup', async () => {
    fakeDb.queue([{ id: 1 }]);

    await expect(Item.delete(1)).resolves.toBeUndefined();

    expect(fakeDb.db.delete).toHaveBeenCalledWith(itemTable);
    expect(fakeDb.db.select).not.toHaveBeenCalled();
  });

  it('throws a 404 HttpError when the item does not exist', async () => {
    // the delete removes nothing, and the lookup finds nothing
    fakeDb.queue([], []);

    await expect(Item.delete(1)).rejects.toMatchObject({
      status: 404,
      message: 'Item not found'
    });
  });

  it('throws a 409 HttpError when the item is lent out', async () => {
    // the delete removes nothing, but the item still exists
    fakeDb.queue([], [{ id: 1 }]);

    await expect(Item.delete(1)).rejects.toMatchObject({
      status: 409,
      message: 'Item is currently lent out'
    });
  });
});
