import { itemTable, orgItemTable, orgTable } from '@invm/inventory-db-utils';
import { partialItemSchema } from '@invm/api-contracts/schemas';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../db';
import { HttpError } from '../errors';
import { PartialItem, Item as ItemType } from '../../types/types';

export type RawItemRow = Omit<ItemType, 'svgDataUrl'> & { svg_data_url: string | null };

export function rawItemRowToItem(row: RawItemRow): ItemType {
  const { svg_data_url, ...rest } = row;
  return { ...rest, svgDataUrl: svg_data_url };
}

export class Item {
  values: ItemType;

  constructor(values: ItemType) {
    this.values = values;
  }

  static async create(values: PartialItem, orgId: number) {
    const parsed = partialItemSchema.parse(values);
    const createdItem = await db.transaction(async (tx) => {
      const [createdItem] = await tx.insert(itemTable).values(parsed).returning();
      await tx.insert(orgItemTable).values({ itemId: createdItem!.id, orgId: orgId });
      return createdItem!;
    });

    return new Item(createdItem);
  }

  static async getByIdAndOrgPath(itemId: number, orgPath: string) {
    const [item] = await db
      .select({
        id: itemTable.id,
        name: itemTable.name,
        description: itemTable.description,
        svgDataUrl: itemTable.svgDataUrl,
        is_available: itemTable.is_available,
        is_lent_out: itemTable.is_lent_out,
        is_damaged: itemTable.is_damaged
      })
      .from(itemTable)
      .innerJoin(orgItemTable, eq(orgItemTable.itemId, itemTable.id))
      .innerJoin(orgTable, and(eq(orgTable.id, orgItemTable.orgId), eq(orgTable.path, orgPath)))
      .where(eq(itemTable.id, itemId));
    if (item === undefined) {
      throw new HttpError(404, 'Item not found');
    }

    return new Item(item);
  }

  static async edit(itemId: number, values: Partial<Omit<ItemType, 'id'>>) {
    const [updated] = await db
      .update(itemTable)
      .set(values)
      .where(eq(itemTable.id, itemId))
      .returning();
    if (!updated) throw new HttpError(404, 'Item not found');
    return new Item(updated);
  }

  static async delete(itemId: number) {
    const [deleted] = await db
      .delete(itemTable)
      .where(and(eq(itemTable.id, itemId), eq(itemTable.is_lent_out, false)))
      .returning();

    if (deleted) return new Item(deleted);

    const [existing] = await db
      .select({ id: itemTable.id })
      .from(itemTable)
      .where(eq(itemTable.id, itemId))
      .limit(1);

    if (!existing) {
      throw new HttpError(404, 'Item not found');
    }

    throw new HttpError(409, 'Item is currently lent out');
  }

  static async getOrgId(itemId: number) {
    const [res] = await db
      .select({ orgId: orgItemTable.orgId })
      .from(orgItemTable)
      .where(eq(orgItemTable.itemId, itemId))
      .limit(1);
    return res?.orgId;
  }

  static async isInOrg(itemId: number, orgId: number) {
    const res = await db
      .select({ id: orgItemTable.id })
      .from(orgItemTable)
      .where(and(eq(orgItemTable.itemId, itemId), eq(orgItemTable.orgId, orgId)))
      .limit(1);

    return res.length > 0;
  }

  // false when missing, marked unavailable, or damaged
  static async isBookable(itemId: number) {
    const [res] = await db
      .select({ is_available: itemTable.is_available, is_damaged: itemTable.is_damaged })
      .from(itemTable)
      .where(eq(itemTable.id, itemId))
      .limit(1);

    return res !== undefined && res.is_available && !res.is_damaged;
  }

  static async getAllGroupByOrgs() {
    const rows = await db
      .select({
        orgId: orgItemTable.orgId,
        items: sql<RawItemRow[]>`coalesce(json_agg(${itemTable}.*), '[]'::json)`
      })
      .from(itemTable)
      .innerJoin(orgItemTable, eq(orgItemTable.itemId, itemTable.id))
      .groupBy(orgItemTable.orgId);
    return rows.map(({ orgId, items }) => ({
      orgId,
      items: items.map(rawItemRowToItem)
    }));
  }
}
