import { test, expect } from '@playwright/test';
import { setup } from './browser';

test('manage an organization, its inventory and calendar', async ({ page }) => {
  const { calls, check } = await setup(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Create Org').click();
  await page.getByLabel('Name', { exact: true }).fill('Media Lab');
  await page.getByLabel('Description', { exact: true }).fill('Equipment');
  await button('Save').click();
  await page.getByRole('link', { name: /Media Lab/ }).click();
  await expect(page).toHaveURL(/\/orgs\/media-lab$/);
  for (const role of ['User', 'Admin']) {
    const email = role.toLowerCase() + '@example.test';
    await button('Add ' + role).click();
    await page.getByPlaceholder('Email', { exact: true }).fill(email);
    await button('Save').click();
    await expect(page.getByText(email, { exact: true })).toBeVisible();
    await button('Remove').click();
    await button('Yes').click();
    await expect(page.getByText(email, { exact: true })).toHaveCount(0);
    await expect
      .poll(() => calls['remove' + role]?.[0])
      .toMatchObject({ params: { orgPath: 'media-lab' }, body: { userId: role } });
  }
  await page.getByRole('button', { name: /Reservation Requests/ }).click();
  await expect(page.getByText('No reservation requests yet')).toBeVisible();
  await button('Items').click();
  await button('Create Item').click();
  await page.getByLabel('Name', { exact: true }).fill('Camera');
  await button('Save').click();
  await button('Options for Camera').click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Video camera');
  await button('Save').click();
  await expect
    .poll(() => calls.editItem?.[0])
    .toMatchObject({ params: { id: 22 }, body: { name: 'Video camera' } });
  await page.getByRole('link', { name: /Video camera/ }).click();
  await expect(page).toHaveURL(/\/22$/);
  await expect.poll(() => calls.events?.length).toBeGreaterThan(0);
  await expect(page.getByText(/Click a time to start/)).toBeVisible();
  const slot = page.locator('[data-time="10:00:00"]').last();
  await slot.scrollIntoViewIfNeeded();
  const row = (await slot.boundingBox())!;
  const day = (await page.locator('[data-date="2030-06-05"]').last().boundingBox())!;
  await page.mouse.click(day.x + day.width / 2, row.y + row.height / 2);
  await page.keyboard.press('Escape');
  await expect(button('Reserve')).toHaveCount(0);
  expect(calls.book).toBeUndefined();
  await slot.scrollIntoViewIfNeeded();
  const clearRow = (await slot.boundingBox())!;
  await page.mouse.click(day.x + day.width / 2, clearRow.y + clearRow.height / 2);
  await button('Reserve').click();
  await button('Yes').click();
  const booking = page.getByRole('button', { name: /Ada's reservation/ });
  await expect(booking).toBeVisible();
  expect(calls.book[0]).toMatchObject({
    body: {
      itemId: 22,
      orgId: 11,
      borrowerEmail: 'ada@example.test',
      event: { start: '2030-06-05T10:00:00.000Z', end: '2030-06-05T10:30:00.000Z' }
    }
  });
  await booking.hover();
  const event = (await booking.boundingBox())!;
  const x = event.x + event.width / 2;
  const y = event.y + 5;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + day.width, y, { steps: 20 });
  await page.mouse.move(x + day.width + 1, y);
  await page.mouse.up();
  await expect
    .poll(() => calls.move?.[0])
    .toMatchObject({
      body: {
        reservationId: 33,
        itemId: 22,
        start: '2030-06-06T10:00:00.000Z',
        end: '2030-06-06T10:30:00.000Z'
      }
    });
  await booking.hover();
  // Leave room below the event for the user's drag within the scrollable time grid.
  await booking.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await booking.hover();
  const grip = booking.locator(':scope > :last-child');
  await grip.hover();
  const handle = (await grip.boundingBox())!;
  const gripX = handle.x + handle.width / 2;
  const gripY = handle.y + handle.height / 2;
  await page.mouse.down();
  await page.mouse.move(gripX, gripY + row.height, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(() => calls.move?.[1])
    .toMatchObject({
      body: { start: '2030-06-06T10:00:00.000Z', end: '2030-06-06T10:45:00.000Z' }
    });
  await booking.click();
  await button('More actions').click();
  await page.getByRole('menuitem', { name: 'QR code' }).click();
  await expect(page.getByRole('dialog').locator('svg').first()).toBeVisible();
  await page.keyboard.press('Escape');
  if (!(await button('Check out').isVisible())) await booking.click();
  await button('Check out').click();
  await page.getByLabel('Borrower email').fill('ada@example.test');
  await page.getByRole('dialog').getByRole('button', { name: 'Check out' }).click();
  await button('Return').click();
  await expect.poll(() => calls.lent?.map((call) => call.body.is_lent_out)).toEqual([true, false]);
  for (const action of [
    'Set as damaged',
    'Set as repaired',
    'Set as unavailable',
    'Set as available'
  ]) {
    await button('More actions').click();
    await page.getByRole('menuitem', { name: action, exact: true }).click();
  }
  expect(calls.editItem.slice(1).map((call) => call.body)).toEqual([
    { is_damaged: true },
    { is_damaged: false },
    { is_available: false },
    { is_available: true }
  ]);
  await button('More actions').click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(booking).toHaveCount(0);
  await page.goBack();
  await button('Options for Video camera').click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await button('Cancel').click();
  await button('Options for Video camera').click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await button('Delete').click();
  await expect(page.getByRole('link', { name: /Video camera/ })).toHaveCount(0);
  expect(calls.deleteItem).toEqual([{ params: { id: 22 } }]);
  await page.goBack();
  await button('Edit orgs').click();
  const card = page.locator('[data-slot="card"]').filter({ hasText: 'Media Lab' });
  await card.getByRole('button').first().click();
  await page.getByLabel('Name', { exact: true }).fill('Media Studio');
  await button('Save').click();
  await expect(page.getByRole('heading', { name: 'Media Studio' })).toBeVisible();
  await page
    .locator('[data-slot="card"]')
    .filter({ hasText: 'Media Studio' })
    .getByRole('button')
    .last()
    .click();
  await button('Delete').click();
  await expect(page.getByText('No orgs yet')).toBeVisible();
  await expect.poll(() => calls.deleteOrg).toEqual([{ body: { id: 11 } }]);
  check();
});

test('a member sees their own request and can keep or cancel it', async ({ page }) => {
  const { calls, check } = await setup(page, '/orgs/media-lab?member');
  await expect(page.getByRole('link', { name: 'Camera' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create Item' })).toHaveCount(0);
  await page.getByRole('button', { name: /My Reservations/ }).click();
  await expect(page.getByText('Awaiting approval')).toHaveCount(1);
  await expect(page.getByText('Sam', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  expect(calls.cancel).toBeUndefined();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel reservation' }).click();
  await expect(page.getByText(/No upcoming reservations/)).toBeVisible();
  expect(calls.cancel).toEqual([{ body: { itemId: 22, reservationId: 31 } }]);
  check();
});

test('an administrator approves and rejects pending bookings', async ({ page }) => {
  const { calls, check } = await setup(page, '/orgs/media-lab');
  await page.getByRole('button', { name: /Reservation Requests/ }).click();
  await expect(page.getByText('Ada', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Accept' }).first().click();
  await expect(page.getByText('Ada', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByText('No reservation requests yet')).toBeVisible();
  expect(calls.accept).toEqual([{ body: { itemId: 22, reservationId: 31 } }]);
  expect(calls.cancel).toEqual([{ body: { itemId: 22, reservationId: 32 } }]);
  check();
});

test('grant, promote, demote and revoke an administrator', async ({ page }) => {
  const { calls, check } = await setup(page, '/super-admin/manage');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Admin').click();
  await button('Add admin').click();
  await page.getByPlaceholder('Email', { exact: true }).fill('staff@example.test');
  await button('Save').click();
  await button('Promote').click();
  await button('Yes').click();
  await button('Super Admin').click();
  await expect(page.getByText('staff@example.test', { exact: true })).toBeVisible();
  await button('Demote').click();
  await button('Yes').click();
  await button('Admin').click();
  await button('Revoke').click();
  await button('Yes').click();
  await expect(page.getByText('staff@example.test', { exact: true })).toHaveCount(0);
  for (const action of ['promote', 'demote', 'revoke'])
    expect(calls[action]).toEqual([{ body: { userId: 'staff' } }]);
  check();
});

test('scan a QR code, sign in and check out the corresponding booking', async ({ page }) => {
  const { calls, check } = await setup(page, '/qr-verify/33?guest');
  await expect(page.getByRole('heading', { name: 'Sign in to check out' })).toBeVisible();
  expect(calls.qrCheckout).toBeUndefined();
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page.getByRole('heading', { name: 'Checked out' })).toBeVisible();
  expect(calls.signIn).toEqual([{ provider: 'google', callbackURL: '/qr-verify/33' }]);
  expect(calls.qrCheckout).toEqual([{ body: { reservationId: 33 } }]);
  await page.goto('https://inventory.test/qr-verify/99');
  await expect(page.getByText('You are not allowed to check out this reservation.')).toBeVisible();
  await page.goto('https://inventory.test/qr-verify/invalid');
  await expect(page.getByText('This QR code is invalid.')).toBeVisible();
  expect(calls.qrCheckout).toHaveLength(2);
  check();
});

test('switch appearance and language, manage admins, sign out and sign back in', async ({
  page
}) => {
  const { calls, check } = await setup(page);
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('menuitem', { name: 'Español' }).click();
  await expect(page.getByRole('button', { name: 'Español' })).toBeVisible();
  await page.getByRole('link', { name: 'Manage Admins' }).click();
  await expect(page).toHaveURL(/super-admin\/manage$/);
  await page.getByRole('button', { name: 'ada@example.test' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page
    .getByRole('button', { name: /Sign in with Google/i })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Create Org' })).toBeVisible();
  expect(calls.signOut).toHaveLength(1);
  expect(calls.signIn).toEqual([{ provider: 'google' }]);
  check();
});

test('filter organizations and change their display order', async ({ page }) => {
  const { calls, check } = await setup(page);
  for (const name of ['Robotics', 'Media']) {
    await page.getByRole('button', { name: 'Create Org' }).click();
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByLabel('Description', { exact: true }).fill('Equipment');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible();
  }
  const filter = page.getByPlaceholder('Filter email');
  await filter.fill('robot');
  await expect(page.getByRole('heading', { name: 'Media' })).toHaveCount(0);
  await filter.fill('');
  await page.getByRole('button', { name: 'Edit orgs' }).click();
  const cards = page.locator('[data-slot="card"]');
  const target = (await cards.last().boundingBox())!;
  await cards.first().locator('.lucide-grip-vertical').hover();
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => calls.positions).toEqual([{ body: { positions: [11, 12] } }]);
  await expect(cards.first()).toContainText('Robotics');
  check();
});

test('a rejected item edit restores the previous name and permits a retry', async ({ page }) => {
  const { calls, check } = await setup(page, '/orgs/media-lab');
  await page.getByRole('button', { name: 'Items', exact: true }).click();
  await page.route(
    '**/mock/editItem',
    (route) => route.fulfill({ status: 409, json: { message: 'Name taken' } }),
    { times: 1 }
  );
  for (const [name, expected] of [
    ['Taken', 'Camera'],
    ['Tripod', 'Tripod']
  ]) {
    await page.getByRole('button', { name: 'Options for Camera' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { name: expected, exact: true })).toBeVisible();
  }
  expect(calls.editItem[0]).toMatchObject({ params: { id: 22 }, body: { name: 'Tripod' } });
  check();
});

test('a mobile member opens the inventory sidebar and follows an organization breadcrumb', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { check } = await setup(page, '/orgs/media-lab/22?member');
  const toggle = page
    .getByRole('button', { name: 'Toggle sidebar' })
    .and(page.locator(':not([inert])'));
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Collapse items' }).click();
  await page.getByRole('button', { name: 'Expand items' }).click();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('navigation').getByRole('link', { name: 'Media Lab' }).click();
  await expect(page.getByRole('button', { name: /My Reservations/ })).toBeVisible();
  check();
});

test('an admin books on behalf of a verified borrower', async ({ page }) => {
  const { calls, check } = await setup(page, '/orgs/media-lab/22');
  const slot = page.locator('[data-time="10:00:00"]').last();
  await slot.scrollIntoViewIfNeeded();
  const row = (await slot.boundingBox())!;
  const day = (await page.locator('[data-date="2030-06-06"]').last().boundingBox())!;
  await page.mouse.click(day.x + day.width / 2, row.y + row.height / 2);
  await page.getByRole('button', { name: 'Reserve', exact: true }).click();
  await page.getByRole('button', { name: 'For another user' }).click();
  await page.getByLabel('User email').fill('unknown@example.test');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.getByText('Not a valid new member')).toBeVisible();
  expect(calls.book).toBeUndefined();
  await page.getByLabel('User email').fill('sam@example.test');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect
    .poll(() => calls.book?.[0])
    .toMatchObject({ body: { itemId: 22, borrowerEmail: 'sam@example.test' } });
  check();
});
