import { expect, test, type Locator, type Page } from '@playwright/test';
import { InventoryWorld, seedBooking } from './world';

const path = '/orgs/media-lab/22?date=2030-06-05';
async function box(locator: Locator) {
  await expect(locator).toBeVisible();
  const bounds = await locator.boundingBox();
  if (!bounds) throw Error('Missing calendar bounds');
  return bounds;
}
async function widthOfDay(page: Page) {
  return (await box(page.locator('[data-date="2030-06-05"]').last())).width;
}
async function shift(page: Page, event: Locator, dx: number) {
  await event.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const bounds = await box(event),
    x = bounds.x + bounds.width / 2,
    y = bounds.y + 5;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 20 });
  await page.mouse.up();
}
async function resize(page: Page, event: Locator, slots: number) {
  await event.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await event.hover();
  const grip = event.locator(':scope > :last-child');
  await grip.hover();
  const handle = await box(grip),
    slot = await box(page.locator('[data-time="10:00:00"]').last());
  const x = handle.x + handle.width / 2,
    y = handle.y + handle.height / 2;
  await page.mouse.down();
  await page.mouse.move(x, y + slots * slot.height, { steps: 20 });
  await page.mouse.up();
}

test('member move rollback, persistent retry and resize across the approval boundary', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 1800 });
  const world = new InventoryWorld();
  const booking = seedBooking(world, 'accepted', '2030-06-05T09:00:00Z', '2030-06-05T13:00:00Z');
  const check = await world.open(page, 'member', path);
  const event = page.getByRole('button', { name: /Ada's reservation/ });
  const day = await widthOfDay(page);
  const original = (await box(event)).x;
  world.failOnce('move');
  await shift(page, event, day);
  await expect(page.getByText('Test conflict')).toBeVisible();
  await expect.poll(async () => Math.abs((await box(event)).x - original)).toBeLessThan(2);
  expect(+new Date(booking.start)).toBe(Date.parse('2030-06-05T09:00Z'));
  await shift(page, event, day);
  await expect.poll(() => +new Date(booking.start)).toBe(Date.parse('2030-06-06T09:00Z'));
  await page.reload();
  await expect.poll(async () => Math.abs((await box(event)).x - original - day)).toBeLessThan(2);
  world.failOnce('move');
  await resize(page, event, 1);
  await expect(page.getByText('Test conflict')).toBeVisible();
  await expect(event).toContainText('9:00 – 1:00');
  await resize(page, event, 1);
  await expect(event).toContainText('Waiting for approval');
  expect(+new Date(booking.end)).toBe(Date.parse('2030-06-06T13:15Z'));
  await page.reload();
  await expect(event).toContainText('Waiting for approval');
  check();
});

test('dragging another member’s reservation leaves its time unchanged', async ({ page }) => {
  const world = new InventoryWorld();
  const booking = seedBooking(world);
  booking.borrower = 'outsider';
  const check = await world.open(page, 'member', path);
  const other = page.getByRole('button', { name: /Reserved/ });
  const x = (await box(other)).x;
  await shift(page, other, await widthOfDay(page));
  await expect(other).toBeVisible();
  expect((await box(other)).x).toBe(x);
  expect(+new Date(booking.start)).toBe(Date.parse('2030-06-05T09:00Z'));
  check();
});

test.describe('touch calendar', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('a member selects, moves and resizes a draft before booking', async ({ page }) => {
    const world = new InventoryWorld();
    const check = await world.open(page, 'member', path);
    await page.getByRole('tab', { name: 'Day view' }).tap();
    const slot = page.locator('[data-time="10:00:00"]').last();
    await slot.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const bounds = await box(slot),
      day = await box(page.locator('[data-date="2030-06-05"]').last());
    const touch = await page.context().newCDPSession(page);
    // FullCalendar activates touch selection and dragging on a long press.
    const drag = async (x: number, y: number, dy: number) => {
      const point = { x, y, id: 1 };
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await page.waitForTimeout(1150);
      for (let i = 1; i <= 10; i++)
        await touch.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ ...point, y: y + (dy * i) / 10 }]
        });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await drag(day.x + day.width / 2, bounds.y + bounds.height / 2, 0);
    const draft = page.locator('.event-draft');
    await expect(draft).toBeVisible();
    await draft.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect(page.getByRole('status')).toContainText('10:00 AM – 10:15 AM');
    const event = await box(draft);
    await drag(event.x + event.width / 2, event.y + 5, bounds.height * 2);
    await expect(page.getByRole('status')).toContainText('10:30');
    await draft.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect(page.getByRole('status')).toContainText('10:30 AM – 10:45 AM');
    const grip = await box(draft.locator(':scope > :last-child'));
    await drag(grip.x + grip.width / 2, grip.y + grip.height / 2, bounds.height);
    await expect(page.getByRole('status')).toContainText('10:30 AM – 11:00 AM');
    await page.getByRole('button', { name: 'Reserve', exact: true }).tap();
    await page.getByRole('button', { name: 'Yes' }).tap();
    await expect.poll(() => world.bookings.length).toBe(1);
    expect(world.bookings[0]).toMatchObject({
      start: '2030-06-05T10:30:00.000Z',
      end: '2030-06-05T11:00:00.000Z'
    });
    check();
  });
});
