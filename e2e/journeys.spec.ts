import { test, expect, type Page } from '@playwright/test';
import { InventoryWorld, seedBooking } from './world';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const itemPage = '/orgs/media-lab/22?date=2030-06-05';
async function selectTime(page: Page, hour: number, minutes = 30) {
  // Use a tall viewport to fit a multi-hour selection within the calendar's scroll viewport.
  await page.setViewportSize({ width: 1440, height: 1800 });
  const slot = (h: number, m: number) =>
    page
      .locator(
        '[data-time="' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00"]'
      )
      .last();
  const first = slot(hour, 0);
  await first.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const start = (await first.boundingBox())!;
  const day = (await page.locator('[data-date="2030-06-05"]').last().boundingBox())!;
  const x = day.x + day.width / 2,
    y = start.y + start.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  if (minutes !== 30)
    await page.mouse.move(x, y + (minutes / 15 - 1) * start.height, { steps: 20 });
  await page.mouse.up();
}
test('member requests a five-hour booking, staff approves it, and both sessions see the same record', async ({
  page,
  browser
}) => {
  const world = new InventoryWorld();
  const check = await world.open(page, 'member', itemPage);
  const staff = await browser.newPage();
  try {
    const checkStaff = await world.open(staff, 'staff', '/orgs/media-lab');
    await staff.getByRole('button', { name: /Reservation Requests/ }).click();
    await selectTime(page, 9, 300);
    await button(page, 'Reserve').click();
    await expect(page.getByRole('dialog')).toContainText('Request reservation?');
    await button(page, 'Yes').click();
    await expect.poll(() => world.bookings.length).toBe(1);
    expect(world.bookings[0]).toMatchObject({
      start: '2030-06-05T09:00:00.000Z',
      end: '2030-06-05T14:00:00.000Z',
      borrower: 'member',
      status: 'pending'
    });
    await page.getByRole('navigation').getByRole('link', { name: 'Media Lab' }).click();
    await page.getByRole('button', { name: /My Reservations/ }).click();
    await expect(page.getByText('Awaiting approval')).toBeVisible();
    await expect(staff.getByRole('heading', { name: 'Ada' })).toBeVisible();
    const view = staff.getByRole('link', { name: 'View' });
    await expect(view).toHaveAttribute('href', /22\?date=2030-06-05/);
    await view.click();
    await expect(staff.getByRole('button', { name: /Ada's reservation/ })).toBeVisible();
    await staff.goBack();
    await button(staff, 'Accept').click();
    await expect(page.getByText('Confirmed')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Confirmed')).toBeVisible();
    await page.getByRole('heading').getByRole('link', { name: 'Camera' }).click();
    await expect(page.getByRole('button', { name: /Ada's reservation/ })).toBeVisible();
    check();
    checkStaff();
  } finally {
    await staff.close();
  }
});

for (const [actor, start, heading] of [
  ['outsider', '/', 'You are not part of any orgs yet'],
  ['outsider', '/orgs/media-lab', 'Organization not found'],
  ['member', '/super-admin/manage', 'Media Lab'],
  ['member', '/orgs/media-lab/999', 'Item not found'],
  ['guest', '/orgs/media-lab/22', 'Inventory Manager']
] as const)
  test(actor + ' opens ' + start, async ({ page }) => {
    const world = new InventoryWorld();
    const check = await world.open(page, actor, start);
    await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
    if (actor === 'member' && start.includes('super-admin'))
      await expect(page).toHaveURL(/\/orgs\/media-lab$/);
    if (actor === 'guest') await expect(page).toHaveURL('https://inventory.test/');
    check();
  });

const icon =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="6"/></svg>'
  );
test('sidebar organization changes, custom path and image, item isolation, and reload', async ({
  page
}) => {
  const world = new InventoryWorld();
  const check = await world.open(page, 'owner', '/orgs/media-lab');
  const dialog = page.getByRole('dialog');
  await button(page, 'Create Org').click();
  await dialog.getByLabel('Name', { exact: true }).fill('Art Studio');
  await dialog.getByLabel('Description', { exact: true }).fill('Printing');
  await dialog.getByLabel('Path (optional)').fill('print');
  await dialog.getByLabel('Svg data url (optional)').fill(icon);
  await button(page, 'Save').click();
  const link = page.getByRole('link', { name: 'Art Studio', exact: true });
  const menu = async (name: string) => {
    await link.hover();
    await link.locator('..').getByRole('button').click();
    await page.getByRole('menuitem', { name }).click();
  };
  await menu('Edit');
  await dialog.getByLabel('Name', { exact: true }).fill('discarded');
  await button(page, 'Cancel').click();
  await menu('Edit');
  await dialog.getByLabel('Path (optional)').fill('print-lab');
  await button(page, 'Save').click();
  await expect(link).toHaveAttribute('href', '/orgs/print-lab');
  await link.click();
  await button(page, 'Items').click();
  await expect(page.getByRole('link', { name: 'Camera' })).toHaveCount(0);
  await button(page, 'Create Item').click();
  await button(page, 'Cancel').click();
  await button(page, 'Create Item').click();
  await dialog.getByLabel('Name', { exact: true }).fill('Printer');
  await dialog.getByLabel('Svg data url (optional)').fill(icon);
  await dialog.getByRole('switch', { name: 'Damaged' }).click();
  await dialog.getByRole('switch', { name: 'Available' }).click();
  await button(page, 'Save').click();
  await page.reload();
  await expect(page.getByRole('img', { name: 'Printer' })).toHaveAttribute('src', icon);
  await expect(page.getByText('Damaged', { exact: true })).toBeVisible();
  await expect(page.getByText('Not available', { exact: true })).toBeVisible();
  for (const image of [icon.replace('r%3D%226', 'r%3D%224'), '']) {
    await button(page, 'Options for Printer').click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await dialog.getByLabel('Svg data url (optional)').fill(image);
    await button(page, 'Save').click();
    if (image)
      await expect(page.getByRole('img', { name: 'Printer' })).toHaveAttribute('src', image);
    else await expect(page.getByRole('img', { name: 'Printer' })).toHaveCount(0);
  }
  await page.goto('https://inventory.test/orgs/media-lab');
  await menu('Remove');
  await button(page, 'Cancel').click();
  await expect(link).toBeVisible();
  await menu('Remove');
  await button(page, 'Delete').click();
  await expect(link).toHaveCount(0);
  await page.reload();
  await expect(link).toHaveCount(0);
  check();
});

test('membership validation, list filtering and canceling removal preserve access until confirmed', async ({
  page,
  browser
}) => {
  const world = new InventoryWorld(),
    check = await world.open(page, 'owner', '/orgs/media-lab');
  const outsider = await browser.newPage();
  try {
    const checkUser = await world.open(outsider, 'outsider', '/orgs/media-lab');
    await expect(outsider.getByRole('heading', { name: 'Organization not found' })).toBeVisible();
    const users = page.locator('[data-slot="card"]').filter({ has: button(page, 'Add User') });
    const input = page.getByPlaceholder('Email', { exact: true });
    await button(page, 'Add User').click();
    await button(page, 'Cancel').click();
    await button(page, 'Add User').click();
    await input.fill('invalid');
    await expect(button(page, 'Save')).toBeDisabled();
    for (const email of ['missing@example.test', 'ada@example.test']) {
      await input.fill(email);
      await button(page, 'Save').click();
      await expect(page.getByText('Unknown or existing member').last()).toBeVisible();
    }
    await input.fill('sam@example.test');
    await button(page, 'Save').click();
    await users.getByPlaceholder('Filter email').fill('sam');
    await expect(users.getByText('ada@example.test')).toHaveCount(0);
    await outsider.reload();
    await expect(outsider.getByRole('heading', { name: 'Media Lab' })).toBeVisible();
    await users.getByRole('button', { name: 'Remove' }).click();
    await button(page, 'Cancel').click();
    await users.getByRole('button', { name: 'Remove' }).click();
    await button(page, 'Yes').click();
    await expect(users.getByText('sam@example.test')).toHaveCount(0);
    await outsider.reload();
    await expect(outsider.getByRole('heading', { name: 'Organization not found' })).toBeVisible();
    check();
    checkUser();
  } finally {
    await outsider.close();
  }
});

test('a missed approval is fetched on socket reconnect', async ({ page, browser }) => {
  const world = new InventoryWorld();
  seedBooking(world, 'pending');
  const check = await world.open(page, 'member', itemPage);
  const staff = await browser.newPage();
  try {
    const checkStaff = await world.open(staff, 'staff', '/orgs/media-lab');
    await staff.getByRole('button', { name: /Reservation Requests/ }).click();
    await expect(page.getByRole('button', { name: /Waiting for approval/ })).toBeVisible();
    await expect.poll(() => world.connected('member')).toBe(true);
    world.disconnect('member');
    await button(staff, 'Accept').click();
    await expect.poll(() => world.bookings[0].status).toBe('accepted');
    await expect.poll(() => world.connected('member')).toBe(true);
    await expect(page.getByRole('button', { name: /Waiting for approval/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Ada's reservation/ })).toBeVisible();
    check();
    checkStaff();
  } finally {
    await staff.close();
  }
});

for (const [actor, duration, forOther, status] of [
  ['member', 240, false, 'accepted'],
  ['member', 255, false, 'pending'],
  ['staff', 300, true, 'accepted']
] as const)
  test(
    actor + ' books ' + duration + ' minutes ' + (forOther ? 'for another borrower' : 'for self'),
    async ({ page }) => {
      const world = new InventoryWorld();
      const check = await world.open(page, actor, itemPage);
      await selectTime(page, 9, duration);
      await button(page, 'Reserve').click();
      if (forOther) {
        await button(page, 'For another user').click();
        await page.getByLabel('User email').fill('ada@example.test');
      }
      await button(page, 'Yes').click();
      await expect.poll(() => world.bookings[0]?.status).toBe(status);
      expect(world.bookings[0].borrower).toBe('member');
      await page.reload();
      await expect(page.getByRole('button', { name: /Ada's reservation/ })).toBeVisible();
      check();
    }
  );

test('a failed booking can be retried, a rejected delete restores it and the successful retry persists', async ({
  page
}) => {
  const world = new InventoryWorld(),
    check = await world.open(page, 'member', itemPage);
  world.failOnce('book');
  await selectTime(page, 10);
  await button(page, 'Reserve').click();
  await button(page, 'Yes').click();
  await expect(page.getByText('Test conflict')).toBeVisible();
  expect(world.bookings).toHaveLength(0);
  await selectTime(page, 10);
  await button(page, 'Reserve').click();
  await button(page, 'Cancel').click();
  await button(page, 'Reserve').click();
  await button(page, 'Yes').click();
  const event = page.getByRole('button', { name: /Ada's reservation/ });
  await expect(event).toBeVisible();
  await expect(page.getByText('Successfully added item reservation')).toBeVisible();
  world.failOnce('cancel');
  const remove = async () => {
    await button(page, 'Delete').click();
    await page
      .getByRole('dialog', { name: 'Delete reservation?' })
      .getByRole('button', { name: 'Delete' })
      .click();
  };
  await event.click();
  await remove();
  await page
    .getByRole('dialog', { name: 'Delete reservation?' })
    .getByRole('button', { name: 'Cancel' })
    .click();
  await expect(event).toBeVisible();
  await page.reload();
  await event.click();
  await remove();
  await expect(event).toHaveCount(0);
  await page.reload();
  await expect(event).toHaveCount(0);
  check();
});

test('calendar navigation, all-day draft, cancellation and mobile overlay', async ({ page }) => {
  const world = new InventoryWorld(),
    check = await world.open(page, 'member', itemPage);
  await page.getByRole('tab', { name: 'Day view' }).click();
  await button(page, 'Next Day').click();
  await expect(page.locator('[data-date="2030-06-06"]').first()).toBeVisible();
  await button(page, 'Previous Day').click();
  await button(page, 'Today').click();
  await expect(page.locator('[data-date="2030-06-04"]').first()).toBeVisible();
  await page
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: 'All-day' }) })
    .getByRole('cell')
    .last()
    .click();
  await button(page, 'Reserve').click();
  await expect(page.getByRole('dialog')).toContainText('Request reservation?');
  await page
    .getByRole('dialog', { name: 'Request reservation?' })
    .getByRole('button', { name: 'Cancel' })
    .click();
  await page.getByRole('status').getByRole('button', { name: 'Cancel' }).click();
  expect(world.bookings).toHaveLength(0);
  await page.getByRole('tab', { name: 'Week view' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const toggle = () =>
    page.getByRole('button', { name: 'Toggle sidebar' }).and(page.locator(':not([inert])'));
  await toggle().click();
  await toggle().click();
  await expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  await toggle().click();
  await page.locator('.bg-black\\/50').click({ position: { x: 350, y: 30 } });
  await toggle().click();
  await page.getByRole('link', { name: 'Media Lab', exact: true }).first().click();
  await expect(page).toHaveURL(/media-lab$/);
  check();
});

test('language, dates, selected tab and both themes survive reload', async ({ page }) => {
  const world = new InventoryWorld();
  seedBooking(world);
  const check = await world.open(page, 'member', '/orgs/media-lab');
  await page.getByRole('button', { name: /My Reservations/ }).click();
  await button(page, 'Switch to dark mode').click();
  await button(page, 'English').click();
  await page.getByRole('menuitem', { name: 'Español' }).click();
  await expect(button(page, 'Artículos')).toBeVisible();
  await expect(page.getByText('jun', { exact: true })).toBeVisible();
  await page.reload();
  await expect(button(page, 'Español')).toBeVisible();
  await expect(page.getByText('jun', { exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await button(page, 'Español').click();
  await page.getByRole('menuitem', { name: 'English' }).click();
  await button(page, 'Switch to light mode').click();
  await page.reload();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  check();
});

test('guest landing page anchor and Get started, and header login returns to the requested organization', async ({
  page
}) => {
  const world = new InventoryWorld();
  const check = await world.open(page, 'guest', '/');
  await page.getByRole('link', { name: 'See how it works' }).click();
  await expect(page).toHaveURL(/#how-it-works$/);
  const signIn = page.waitForRequest((r) => r.url().endsWith('/mock/signIn'));
  await button(page, 'Get started').click();
  expect((await signIn).postDataJSON()).toEqual({ provider: 'google' });
  await expect(page.getByRole('heading', { name: 'Media Lab' })).toBeVisible();
  await button(page, 'ada@example.test').click();
  await button(page, 'Sign out').click();
  await expect(button(page, 'Get started')).toBeVisible();
  await page.goto('https://inventory.test/orgs/media-lab');
  const headerLogin = page.waitForRequest((r) => r.url().endsWith('/mock/signIn'));
  await button(page, 'Log In').click();
  expect((await headerLogin).postDataJSON()).toEqual({
    provider: 'google',
    callbackURL: '/orgs/media-lab'
  });
  await expect(page.getByRole('heading', { name: 'Media Lab' })).toBeVisible();
  await expect(page).toHaveURL('https://inventory.test/orgs/media-lab');
  check();
});

test('My Reservations orders upcoming bookings and omits expired and canceled bookings', async ({
  page
}) => {
  const world = new InventoryWorld();
  for (const [name, day, status] of [
    ['Later', 8, 'accepted'],
    ['Expired', 2, 'accepted'],
    ['Sooner', 5, 'pending'],
    ['Canceled', 7, 'canceled']
  ] as const) {
    const id = world.items[11].length + 22;
    world.items[11].push({ ...world.items[11][0], id, name });
    seedBooking(
      world,
      status,
      '2030-06-0' + day + 'T10:00:00Z',
      '2030-06-0' + day + 'T11:00:00Z'
    ).itemId = id;
  }
  const check = await world.open(page, 'member', '/orgs/media-lab');
  await page.getByRole('button', { name: /My Reservations/ }).click();
  await expect(page.locator('main h3')).toHaveText(['Sooner', 'Later']);
  await page.getByRole('heading', { name: 'Sooner' }).getByRole('link').click();
  await expect(page).toHaveURL(/\/25$/);
  check();
});

test('timeline previous, next, today and day view request the displayed dates', async ({
  page
}) => {
  const world = new InventoryWorld();
  const check = await world.open(page, 'member', '/orgs/media-lab');
  await button(page, 'Calendar').click();
  for (const [action, day] of [
    ['Next Day', '05'],
    ['Previous Day', '04'],
    ['Previous Day', '03'],
    ['Today', '04']
  ]) {
    const read = page.waitForRequest(
      (req) =>
        req.url().endsWith('/mock/orgEvents') &&
        req.postDataJSON().body.start === '2030-06-' + day + 'T00:00:00.000Z'
    );
    await button(page, action).click();
    await read;
  }
  await page.getByRole('tab', { name: /month/i }).click();
  await page.getByRole('tab', { name: /day/i }).click();
  await expect(page.getByRole('tab', { name: /day/i })).toHaveAttribute('aria-selected', 'true');
  check();
});

test('invalid item IDs and unknown organizations render the page error', async ({ page }) => {
  const world = new InventoryWorld(),
    check = await world.open(page, 'owner', '/orgs/media-lab/bad-id');
  await expect(page.getByText('Invalid item id')).toBeVisible();
  await page.goto('https://inventory.test/orgs/unknown');
  await expect(page.getByRole('heading', { name: 'Organization not found' })).toBeVisible();
  check();
});

test('member sees rejection clear the request and can select the released slot', async ({
  page,
  browser
}) => {
  const world = new InventoryWorld();
  seedBooking(world, 'pending');
  const check = await world.open(page, 'member', '/orgs/media-lab');
  await page.getByRole('button', { name: /My Reservations/ }).click();
  const admin = await browser.newPage();
  try {
    const checkAdmin = await world.open(admin, 'staff', '/orgs/media-lab');
    await admin.getByRole('button', { name: /Reservation Requests/ }).click();
    await button(admin, 'Reject').click();
    await expect(page.getByText(/No upcoming reservations/)).toBeVisible();
    await page.goto('https://inventory.test' + itemPage);
    await expect(page.getByRole('button', { name: /Ada's reservation/ })).toHaveCount(0);
    await selectTime(page, 9);
    await expect(page.getByRole('status')).toContainText('9:00 AM');
    check();
    checkAdmin();
  } finally {
    await admin.close();
  }
});

test('reordering three organizations in either direction survives fresh page loads', async ({
  page
}) => {
  const world = new InventoryWorld();
  world.orgs.push(
    { ...world.orgs[0], id: 12, path: 'print', name: 'Print' },
    { ...world.orgs[0], id: 13, path: 'film', name: 'Film' }
  );
  world.order = [11, 12, 13];
  const check = await world.open(page, 'owner', '/');
  const cards = page.locator('[data-slot="card"]');
  for (const [from, to, order] of [
    [2, 0, [13, 12, 11]],
    [0, 2, [11, 12, 13]]
  ] as const) {
    await button(page, 'Edit orgs').click();
    const target = (await cards.nth(to).boundingBox())!;
    await cards.nth(from).locator('.lucide-grip-vertical').hover();
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 });
    await page.mouse.up();
    await expect.poll(() => world.order).toEqual(order);
    await button(page, 'Done').click();
    await page.reload();
    await expect(cards.getByRole('heading')).toHaveText(
      order.map((id) => world.orgs.find((org) => org.id === id)!.name)
    );
  }
  check();
});
