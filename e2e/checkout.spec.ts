import { test, expect } from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { InventoryWorld, seedBooking } from './world';

test('timeline checkout validation, canceled and failed checkout, QR scan, return and item actions', async ({
  page,
  browser
}) => {
  const world = new InventoryWorld();
  seedBooking(world, 'accepted', '2030-06-04T10:00:00Z', '2030-06-04T11:00:00Z');
  const check = await world.open(page, 'staff', '/orgs/media-lab');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const booking = page.getByText("Ada's reservation", { exact: true });
  await booking.click();
  await page
    .getByRole('dialog', { name: 'Reservation details' })
    .getByRole('button', { name: 'Check out' })
    .click();
  const confirm = page.getByRole('dialog', { name: /Check out Camera/ });
  await confirm.getByLabel('Borrower email').fill('wrong@example.test');
  await confirm.getByRole('button', { name: 'Check out' }).click();
  await expect(confirm).toContainText("This does not match the borrower's email");
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  expect(world.items[11][0].is_lent_out).toBe(false);
  world.failOnce('lent');
  await page
    .getByRole('dialog', { name: 'Reservation details' })
    .getByRole('button', { name: 'Check out' })
    .click();
  await confirm.getByLabel('Borrower email').fill('ada@example.test');
  await confirm.getByRole('button', { name: 'Check out' }).click();
  await expect(page.getByText('Test conflict')).toBeVisible();
  await expect(
    page
      .getByRole('dialog', { name: 'Reservation details' })
      .getByRole('button', { name: 'Check out' })
  ).toBeVisible();
  await button('More actions').click();
  await page.getByRole('menuitem', { name: 'QR code' }).click();
  const svg = page.getByRole('dialog', { name: 'Check-out QR code' }).locator('svg').first();
  const png = PNG.sync.read(await svg.screenshot());
  const url = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
  expect(url).toBe('https://inventory.test/qr-verify/31');
  const borrower = await browser.newPage();
  try {
    const checkBorrower = await world.open(borrower, 'member', new URL(url!).pathname);
    await expect(borrower.getByRole('heading', { name: 'Checked out' })).toBeVisible();
    await borrower.reload();
    await expect(borrower.getByRole('heading', { name: 'Checked out' })).toBeVisible();
    expect(world.bookings).toHaveLength(1);
    expect(world.items[11][0].is_lent_out).toBe(true);
    checkBorrower();
  } finally {
    await borrower.close();
  }
  await page.reload();
  await booking.click();
  world.failOnce('lent');
  await button('Return').click();
  await expect(page.getByText('Test conflict')).toBeVisible();
  await expect(button('Return')).toBeVisible();
  expect(world.items[11][0].is_lent_out).toBe(true);
  await button('Return').click();
  await expect.poll(() => world.items[11][0].is_lent_out).toBe(false);
  for (const action of [
    'Set as damaged',
    'Set as repaired',
    'Set as unavailable',
    'Set as available'
  ]) {
    await button('More actions').click();
    await page.getByRole('menuitem', { name: action, exact: true }).click();
    await expect
      .poll(() =>
        action.includes('damaged') || action.includes('repaired')
          ? world.items[11][0].is_damaged
          : world.items[11][0].is_available
      )
      .toBe(action === 'Set as damaged' || action === 'Set as available');
  }
  check();
});

for (const [status, day] of [
  ['pending', 5],
  ['accepted', 2]
] as const)
  test('checkout is disabled for ' + status + ' booking on June ' + day, async ({ page }) => {
    const world = new InventoryWorld();
    seedBooking(world, status, '2030-06-0' + day + 'T09:00Z', '2030-06-0' + day + 'T10:00Z');
    const check = await world.open(page, 'staff', '/orgs/media-lab/22?date=2030-06-0' + day);
    await page.getByRole('button', { name: /Ada's reservation/ }).click();
    await expect(page.getByRole('button', { name: 'Check out' })).toBeDisabled();
    check();
  });

test('unexpected QR checkout failure shows the server message', async ({ page }) => {
  const world = new InventoryWorld();
  world.failOnce('qrCheckout');
  const check = await world.open(page, 'member', '/qr-verify/31');
  await expect(page.getByRole('heading', { name: 'Check-out failed' })).toBeVisible();
  await expect(page.getByText('Test conflict')).toBeVisible();
  check();
});
