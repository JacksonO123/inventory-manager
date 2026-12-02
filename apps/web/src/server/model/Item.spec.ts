/**
 * @jest-environment node
 */
import { Item } from './Item';
import { fakeDb } from './fake-db';
import { itemTable, orgItemTable } from '@invm/inventory-db-utils';

jest.mock('../db', () => ({ db: require('./fake-db').fakeDb.db }));

const itemRow = {
  id: 1,
  name: 'HDMI cable',
  description: null,
  svgDataUrl: null,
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

    const item = await Item.create(
      {
        name: 'HDMI cable',
        description: null,
        svgDataUrl: null,
        is_available: true,
        is_damaged: false
      },
      5
    );

    expect(item).toBeInstanceOf(Item);
    expect(item.values).toEqual(itemRow);

    // Both inserts run on the transaction builder, in order.
    const tx = fakeDb.builders[0]!;
    expect(tx.insert).toHaveBeenNthCalledWith(1, itemTable);
    expect(tx.insert).toHaveBeenNthCalledWith(2, orgItemTable);
    expect(tx.values).toHaveBeenNthCalledWith(1, {
      name: 'HDMI cable',
      description: null,
      svgDataUrl: null,
      is_available: true,
      is_damaged: false
    });
    expect(tx.values).toHaveBeenNthCalledWith(2, { itemId: 1, orgId: 5 });
  });

  it('rejects when the partial item fails schema validation', async () => {
    // name is required (min 1 after trim); an empty name must be rejected before any db write.
    await expect(
      Item.create(
        { name: '   ', description: null, svgDataUrl: null, is_available: true, is_damaged: false },
        5
      )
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
  it('returns the grouped rows, mapping the raw svg_data_url column to svgDataUrl', async () => {
    // json_agg(itemTable.*) returns DB column names, so the SVG field is snake_case.
    const rawItemRow = {
      id: 1,
      name: 'HDMI cable',
      description: null,
      svg_data_url: 'data:image/svg+xml;base64,abc',
      is_available: true,
      is_lent_out: false,
      is_damaged: false
    };
    const rows = [
      { orgId: 1, items: [rawItemRow] },
      { orgId: 2, items: [] }
    ];
    fakeDb.queue(rows);

    await expect(Item.getAllGroupByOrgs()).resolves.toEqual([
      { orgId: 1, items: [{ ...itemRow, svgDataUrl: 'data:image/svg+xml;base64,abc' }] },
      { orgId: 2, items: [] }
    ]);
  });
});

describe('Item.edit', () => {
  it('updates the item and returns the updated row', async () => {
    fakeDb.queue([itemRow]);

    const item = await Item.edit(1, { name: 'USB cable' });

    expect(item).toBeInstanceOf(Item);
    expect(item.values).toEqual(itemRow);

    expect(fakeDb.db.update).toHaveBeenCalledWith(itemTable);
    expect(fakeDb.lastBuilder.set).toHaveBeenCalledWith({ name: 'USB cable' });
  });

  it('throws a 404 HttpError when no row is updated', async () => {
    fakeDb.queue([]);

    await expect(Item.edit(1, { name: 'USB cable' })).rejects.toMatchObject({
      status: 404,
      message: 'Item not found'
    });
  });
});

describe('Item.delete', () => {
  it('deletes the item without a follow-up lookup and returns the deleted row', async () => {
    fakeDb.queue([itemRow]);

    const item = await Item.delete(1);

    expect(item).toBeInstanceOf(Item);
    expect(item.values).toEqual(itemRow);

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

describe('Item.isInOrg', () => {
  it('returns true when the item is linked to the org', async () => {
    fakeDb.queue([{ id: 1 }]);
    await expect(Item.isInOrg(10, 1)).resolves.toBe(true);
  });

  it('returns false when the item is not linked to the org', async () => {
    fakeDb.queue([]);
    await expect(Item.isInOrg(10, 1)).resolves.toBe(false);
  });
});

describe('Item.isBookable', () => {
  it('returns true for an available, undamaged item', async () => {
    fakeDb.queue([{ is_available: true, is_damaged: false }]);
    await expect(Item.isBookable(1)).resolves.toBe(true);
  });

  it('returns false for a damaged item', async () => {
    fakeDb.queue([{ is_available: true, is_damaged: true }]);
    await expect(Item.isBookable(1)).resolves.toBe(false);
  });

  it('returns false for an item marked unavailable', async () => {
    fakeDb.queue([{ is_available: false, is_damaged: false }]);
    await expect(Item.isBookable(1)).resolves.toBe(false);
  });

  it('returns false when the item does not exist', async () => {
    fakeDb.queue([]);
    await expect(Item.isBookable(1)).resolves.toBe(false);
  });
});
