import { test, expect, type Page } from '@playwright/test';
import { InventoryWorld, seedBooking } from './world';
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const conflict = (p: Page) =>
  expect(p.getByRole('heading', { name: 'Test conflict' }).last()).toBeVisible();

for (const action of ['Accept', 'Reject'])
  test('failed ' + action + ' restores the request and retry removes it', async ({ page }) => {
    const world = new InventoryWorld();
    seedBooking(world, 'pending');
    const check = await world.open(page, 'staff', '/orgs/media-lab');
    await page.getByRole('button', { name: /Reservation Requests/ }).click();
    world.failOnce(action === 'Accept' ? 'accept' : 'cancel');
    await button(page, action).click();
    await conflict(page);
    await expect(page.getByRole('heading', { name: 'Ada' })).toBeVisible();
    expect(world.bookings[0].status).toBe('pending');
    await button(page, action).click();
    await expect(page.getByText('No reservation requests yet')).toBeVisible();
    await page.reload();
    await expect(page.getByText('No reservation requests yet')).toBeVisible();
    check();
  });

test('failed create, edit, reorder and delete restore dashboard organization state', async ({
  page
}) => {
  const world = new InventoryWorld(),
    check = await world.open(page, 'owner', '/');
  const create = async () => {
    await button(page, 'Create Org').click();
    await page.getByLabel('Name', { exact: true }).fill('Art');
    await page.getByLabel('Description', { exact: true }).fill('Equipment');
    await button(page, 'Save').click();
  };
  world.failOnce('createOrg');
  await create();
  await conflict(page);
  await expect(page.getByRole('heading', { name: 'Art' })).toHaveCount(0);
  await create();
  await expect(page.getByRole('heading', { name: 'Art' })).toBeVisible();
  await button(page, 'Edit orgs').click();
  const cards = page.locator('[data-slot="card"]');
  const drag = async () => {
    const target = (await cards.last().boundingBox())!;
    await cards.first().locator('.lucide-grip-vertical').hover();
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 });
    await page.mouse.up();
  };
  world.failOnce('positions');
  await drag();
  await expect(cards.first()).toContainText('Art');
  await drag();
  await expect(cards.first()).toContainText('Media Lab');
  await button(page, 'Done').click();
  await page.reload();
  await expect(cards.first()).toContainText('Media Lab');
  await button(page, 'Edit orgs').click();
  const art = cards.filter({ hasText: 'Art' });
  world.failOnce('updateOrg');
  await art.getByRole('button').first().click();
  await page.getByLabel('Name', { exact: true }).fill('Studio');
  await button(page, 'Save').click();
  await expect(art).toBeVisible();
  world.failOnce('deleteOrg');
  await art.getByRole('button').last().click();
  await button(page, 'Delete').click();
  await expect(art).toBeVisible();
  await page.reload();
  await expect(art).toBeVisible();
  check();
});

test('failed item creation and deletion restore the inventory and permit retry', async ({
  page
}) => {
  const world = new InventoryWorld(),
    check = await world.open(page, 'staff', '/orgs/media-lab');
  await button(page, 'Items').click();
  world.failOnce('createItem');
  await button(page, 'Create Item').click();
  await page.getByLabel('Name', { exact: true }).fill('Scanner');
  await button(page, 'Save').click();
  await conflict(page);
  await expect(page.getByRole('heading', { name: 'Scanner' })).toHaveCount(0);
  const remove = async () => {
    await button(page, 'Options for Camera').click();
    await page.getByRole('menuitem', { name: 'Remove' }).click();
    await button(page, 'Delete').click();
  };
  world.failOnce('deleteItem');
  await remove();
  await expect(button(page, 'Options for Camera')).toBeVisible();
  await remove();
  await page.reload();
  await expect(button(page, 'Options for Camera')).toHaveCount(0);
  check();
});

for (const kind of ['User', 'Admin'])
  test(
    'failed organization ' + kind + ' membership changes restore the filtered list',
    async ({ page }) => {
      const world = new InventoryWorld(),
        check = await world.open(page, 'owner', '/orgs/media-lab');
      const list = page.locator('[data-slot="card"]').filter({ has: button(page, 'Add ' + kind) });
      const add = async () => {
        await button(page, 'Add ' + kind).click();
        await page.getByPlaceholder('Email', { exact: true }).fill('sam@example.test');
        await button(page, 'Save').click();
      };
      world.failOnce('add' + kind);
      await add();
      await conflict(page);
      await expect(list.getByText('sam@example.test')).toHaveCount(0);
      await add();
      await list.getByPlaceholder('Filter email').fill('sam');
      await expect(list.getByText('sam@example.test')).toBeVisible();
      const remove = async () => {
        await list.getByRole('button', { name: 'Remove' }).click();
        await button(page, 'Yes').click();
      };
      world.failOnce('remove' + kind);
      await remove();
      await expect(list.getByText('sam@example.test')).toBeVisible();
      await remove();
      await page.reload();
      await expect(list.getByText('sam@example.test')).toHaveCount(0);
      check();
    }
  );

test('promotion removes memberships and changes access on reload, demotion revokes that access', async ({
  page,
  browser
}) => {
  const world = new InventoryWorld(),
    check = await world.open(page, 'owner', '/super-admin/manage');
  const staff = await browser.newPage();
  try {
    const checkStaff = await world.open(staff, 'staff', '/orgs/media-lab');
    await expect(staff.getByRole('link', { name: 'Manage Admins' })).toHaveCount(0);
    await expect(button(page, 'Demote')).toHaveCount(0);
    await expect(button(page, 'Revoke')).toHaveCount(0);
    await button(page, 'Admin').click();
    await button(page, 'Add admin').click();
    for (const [email, message] of [
      ['nobody@example.test', 'Given email is not an existing user'],
      ['staff@example.test', 'Already an admin']
    ]) {
      await page.getByPlaceholder('Email', { exact: true }).fill(email);
      await button(page, 'Save').click();
      await expect(page.getByText(message)).toBeVisible();
    }
    await button(page, 'Cancel').click();
    for (const decision of ['Cancel', 'fail', 'Yes']) {
      await button(page, 'Promote').click();
      await expect(page.getByRole('dialog')).toContainText('Media Lab');
      if (decision === 'fail') world.failOnce('promote');
      await button(page, decision === 'Cancel' ? 'Cancel' : 'Yes').click();
      if (decision !== 'Yes') await expect(button(page, 'Promote')).toBeVisible();
    }
    await staff.reload();
    await expect(staff.getByRole('link', { name: 'Manage Admins' })).toBeVisible();
    await button(page, 'Super Admin').click();
    await button(page, 'Demote').click();
    await button(page, 'Cancel').click();
    await button(page, 'Demote').click();
    await button(page, 'Yes').click();
    await staff.goto('https://inventory.test/super-admin/manage');
    await expect(staff.getByRole('heading', { name: /not part of any orgs/ })).toBeVisible();
    await button(page, 'Add super admin').click();
    await page.getByPlaceholder('Email', { exact: true }).fill('sam@example.test');
    await button(page, 'Save').click();
    await expect(page.getByText('sam@example.test', { exact: true })).toBeVisible();
    expect(world.roles.get('outsider')).toBe('super');
    check();
    checkStaff();
  } finally {
    await staff.close();
  }
});

for (const [tab, grant, revoke] of [
  ['Admin', 'grant', 'revoke'],
  ['Super Admin', 'grantSuper', 'revokeSuper']
])
  test(
    'failed ' + tab + ' grants and revocations restore the original privilege list',
    async ({ page }) => {
      const world = new InventoryWorld(),
        check = await world.open(page, 'owner', '/super-admin/manage');
      await button(page, tab).click();
      const add = async () => {
        await button(page, 'Add ' + tab.toLowerCase()).click();
        await page.getByPlaceholder('Email', { exact: true }).fill('sam@example.test');
        await button(page, 'Save').click();
      };
      const email = page.getByText('sam@example.test', { exact: true });
      world.failOnce(grant);
      await add();
      await expect(email).toHaveCount(0);
      expect(world.roles.has('outsider')).toBe(false);
      await add();
      await expect(email).toBeVisible();
      await page.getByPlaceholder('Filter email').fill('sam');
      world.failOnce(revoke);
      const remove = async () => {
        await button(page, 'Revoke').click();
        await button(page, 'Yes').click();
      };
      await remove();
      await expect(email).toBeVisible();
      expect(world.roles.has('outsider')).toBe(true);
      await remove();
      await page.reload();
      await expect(email).toHaveCount(0);
      check();
    }
  );

test('failed demotion preserves super-admin privileges', async ({ page }) => {
  const world = new InventoryWorld();
  world.roles.set('outsider', 'super');
  const check = await world.open(page, 'owner', '/super-admin/manage');
  world.failOnce('demote');
  await button(page, 'Demote').click();
  await button(page, 'Yes').click();
  await expect(button(page, 'Demote')).toBeVisible();
  await page.reload();
  await expect(page.getByText('sam@example.test', { exact: true })).toBeVisible();
  check();
});
