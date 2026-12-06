import { expect, test } from '@playwright/test';
import { setup } from './browser';

test('super admin grant requires confirming lost memberships and can be revoked', async ({
  page
}) => {
  const { calls, check } = await setup(page, '/super-admin/manage');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const email = 'lead@example.test';
  for (const decision of ['Cancel', 'Yes']) {
    await button('Add super admin').click();
    await page.getByPlaceholder('Email', { exact: true }).fill(email);
    await button('Save').click();
    await expect(page.getByRole('dialog')).toContainText('1 organization: Media Lab');
    await button(decision).click();
    if (decision === 'Cancel') expect(calls.grantSuper).toBeUndefined();
  }
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  expect(calls.grantSuper).toEqual([{ body: { email } }]);
  await page.getByPlaceholder('Filter email').fill('unknown');
  await expect(page.getByText('No items')).toBeVisible();
  await page.getByPlaceholder('Filter email').fill('');
  await button('Revoke').click();
  await button('Cancel').click();
  expect(calls.revokeSuper).toBeUndefined();
  await button('Revoke').click();
  await button('Yes').click();
  await expect(page.getByText('No items')).toBeVisible();
  expect(calls.revokeSuper).toEqual([{ body: { userId: 'super-staff' } }]);
  check();
});

test('an item form preserves saved fields and discards canceled changes', async ({ page }) => {
  const { calls, check } = await setup(page, '/orgs/media-lab');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Items').click();
  const edit = async () => {
    await button('Options for Camera').click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
  };
  await edit();
  await page.getByLabel('Name', { exact: true }).fill('   ');
  await expect(button('Save')).toBeDisabled();
  await button('Cancel').click();
  expect(calls.editItem).toBeUndefined();
  await edit();
  await page.getByLabel('Description (optional)').fill('Kit B');
  await page.getByRole('switch', { name: 'Damaged' }).click();
  await page.getByRole('switch', { name: 'Available' }).click();
  await button('Save').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Camera Kit B' })).toBeVisible();
  await expect(page.getByText('Damaged', { exact: true })).toBeVisible();
  await expect(page.getByText('Not available', { exact: true })).toBeVisible();
  expect(calls.editItem[0]).toMatchObject({
    params: { id: 22 },
    body: { description: 'Kit B', is_available: false, is_damaged: true }
  });
  await page.getByRole('link', { name: /Camera/ }).click();
  await expect(page.getByRole('status')).toContainText("can't be reserved");
  await button('Set as available').click();
  await expect(page.getByText(/Click a time to start/)).toBeVisible();
  check();
});

test('member browses the organization timeline and inspects a reservation without staff controls', async ({
  page
}) => {
  const { calls, check } = await setup(page, '/orgs/media-lab?member');
  await page.getByRole('button', { name: 'Calendar', exact: true }).click();
  const next = page.getByRole('button', { name: /next/i });
  await next.click();
  await expect.poll(() => calls.orgEvents?.at(-1)?.body.start).toBe('2030-06-05T00:00:00.000Z');
  await page.getByText("Ada's reservation", { exact: true }).click();
  const details = page.getByRole('dialog', { name: 'Reservation details' });
  await expect(details).toContainText('pending');
  await expect(details.getByRole('button', { name: 'More actions' })).toHaveCount(0);
  await details.getByRole('button', { name: 'Close' }).click();
  await expect(details).toHaveCount(0);
  await page.getByRole('tab', { name: /week/i }).click();
  await page.getByRole('tab', { name: /month/i }).click();
  await expect.poll(() => calls.orgEvents?.at(-1)?.body.end).toBe('2030-07-01T00:00:00.000Z');
  check();
});

test('a regular admin manages inventory without membership or global admin controls', async ({
  page
}) => {
  const { calls, check } = await setup(page, '/orgs/media-lab?admin');
  await expect(page.getByRole('banner')).toContainText('Admin');
  await expect(page.getByRole('link', { name: 'Manage Admins' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add User' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Items', exact: true }).click();
  await page.getByRole('button', { name: 'Options for Camera' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Field Camera');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: 'Field Camera' })).toBeVisible();
  expect(calls.editItem[0]).toMatchObject({ params: { id: 22 }, body: { name: 'Field Camera' } });
  check();
});

test('a different borrower gets a scannable QR code and can return to the dashboard', async ({
  page
}) => {
  const { calls, check } = await setup(page, '/qr-verify/98');
  await expect(page.getByRole('heading', { name: 'Not your reservation' })).toBeVisible();
  await expect(page.locator('main svg path').first()).toBeVisible();
  await page.getByRole('link', { name: 'Back to Dashboard' }).click();
  await expect(page.getByRole('button', { name: 'Create Org' })).toBeVisible();
  expect(calls.qrCheckout).toEqual([{ body: { reservationId: 98 } }]);
  check();
});

test('retry from the authentication error page returns to the dashboard', async ({ page }) => {
  const { check } = await setup(page, '/auth-error');
  await expect(page.getByRole('heading', { name: 'Auth Error' })).toBeVisible();
  await page.getByRole('link', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Create Org' })).toBeVisible();
  check();
});

test('members can delete their own booking from its calendar details only after confirmation', async ({
  page
}) => {
  const { calls, check } = await setup(page, '/orgs/media-lab/22?member');
  const other = page.getByRole('button', { name: /Sam's reservation/ });
  await other.click();
  const details = page.getByRole('dialog', { name: 'Reservation details' });
  await expect(details.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await details.getByRole('button', { name: 'Close' }).click();
  const mine = page.getByRole('button', { name: /Ada's reservation/ });
  await mine.click();
  await details.getByRole('button', { name: 'Delete' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Delete reservation?' });
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  expect(calls.cancel).toBeUndefined();
  await details.getByRole('button', { name: 'Delete' }).click();
  await confirmation.getByRole('button', { name: 'Delete' }).click();
  await expect(mine).toHaveCount(0);
  await expect(other).toBeVisible();
  expect(calls.cancel).toEqual([{ body: { itemId: 22, reservationId: 31 } }]);
  check();
});
