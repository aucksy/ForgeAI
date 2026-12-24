// owner-forms-own-fields (R-1204): a save sends only what this person changed, and an open Gym details page shows the
// newest saved texts. Two devices of one gym use Gym details and Edit plan.
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { addPlan, deskSaves, expectFitsPhone, freshGym, openApp, openSettings, see, settle, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

/** The other device saves `change` on this record. This page reads it with its next look (every 15 s, or on focus). */
function otherDevice(server, key, change) {
  const row = server.records.get(key);
  server.version += 1;
  server.records.set(key, { ...row, ver: server.version, d: { ...row.d, ...change } });
}
const look = (page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));

/** Settings -> Gym details of an online gym, with a first UPI ID, phone and address saved. */
async function gymDetails(page, server) {
  await page.goto('./#/settings');
  const box = {
    name: page.getByLabel('Gym name'),
    upi: page.getByLabel('Gym UPI ID (optional)'),
    phone: page.getByLabel('Phone', { exact: true }),
    address: page.getByLabel('Address', { exact: true }),
    save: page.getByRole('button', { name: 'Save details' }),
    gym: () => server.records.get('gym:gym')?.d ?? {},
  };
  await see(box.upi, { timeout: 15_000 });
  await box.upi.fill('first@okhdfc');
  await box.phone.fill('98290 11111');
  await box.address.fill('First street');
  await box.save.click();
  await expect.poll(() => box.gym().upiId).toBe('first@okhdfc');
  return box;
}

for (const [size, width, height, scheme] of [['phone', 360, 800, 'dark'], ['computer', 1280, 900, 'light']]) {
  test(`R-1204 ${size}: two devices use Gym details, and the gym has what each one changed`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ colorScheme: scheme });
    const server = await openApp(page);
    await startOnlineGym(page);
    await page.setViewportSize({ width, height });
    const { name, upi, phone, address, save, gym } = await gymDetails(page, server);
    const saved = page.getByText('Saved.', { exact: true });

    // The phone is typed here and not saved yet. The other device saves.
    await phone.fill('98290 77777');
    server.gym.name = 'Shakti Gym Jaipur';
    otherDevice(server, 'gym:gym', { name: 'Shakti Gym Jaipur', upiId: 'second@okaxis', phone: '98290 66666' });
    await look(page);
    await expect(upi).toHaveValue('second@okaxis', { timeout: 20_000 });
    await expect(name).toHaveValue('Shakti Gym Jaipur');
    await expect(phone).toHaveValue('98290 77777');
    await see(upi);
    await page.screenshot({ path: `${DIR}/r1204-gym-${size}-1-open.png` });

    await address.fill('Second street');
    await save.click();
    await expect.poll(() => gym().address).toBe('Second street');
    expect(gym()).toMatchObject({ name: 'Shakti Gym Jaipur', upiId: 'second@okaxis', phone: '98290 77777' });

    // The two save one right after the other, with no look in between.
    otherDevice(server, 'gym:gym', { upiId: 'third@oksbi' });
    await address.fill('Third street');
    await save.click();
    await expect.poll(() => gym().address).toBe('Third street');
    expect(gym().upiId).toBe('third@oksbi');
    await expect(upi).toHaveValue('third@oksbi');

    // Nothing changed: "Saved." as before, and nothing is sent.
    await expect(saved).toHaveCount(0);
    const sent = deskSaves(server);
    await save.click();
    await see(saved);
    expect(deskSaves(server)).toBe(sent);
    await expectFitsPhone(page, 'on Gym details');
    await page.screenshot({ path: `${DIR}/r1204-gym-${size}-2-saved.png` });

    // A rename is asked for only when the name was changed here.
    expect(server.calls).not.toContain('owner_rename_gym');
    await name.fill('Power House');
    await save.click();
    await expect.poll(() => gym().name).toBe('Power House');
    await expect.poll(() => server.calls.includes('owner_rename_gym')).toBe(true);
  });

  test(`R-1204 ${size}: two devices use Edit plan, and the plan has what each one changed`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ colorScheme: scheme });
    const server = await openApp(page);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500' });
    await expect.poll(() => server.rows('plan').length).toBe(1);
    await page.setViewportSize({ width, height });
    const main = page.locator('main');
    const edit = sheet(page, 'Edit plan');
    await page.getByRole('button', { name: 'Edit Monthly' }).click();
    await edit.getByLabel('Description (optional)').fill('Gym floor only');

    otherDevice(server, `plan:${server.rows('plan')[0].id}`, { priceP: 200_000, joiningFeeP: 50_000 });
    await look(page);
    await expect(main).toContainText('₹2,000', { timeout: 20_000 });
    await expect(edit.getByLabel('Price (₹)')).toHaveValue('1500');
    await page.screenshot({ path: `${DIR}/r1204-plan-${size}-1-open.png` });

    await edit.getByRole('button', { name: 'Save plan' }).click();
    await expect(edit).toBeHidden();
    expect(server.rows('plan')[0]).toMatchObject({ name: 'Monthly', priceP: 200_000, joiningFeeP: 50_000, description: 'Gym floor only' });
    await expect(main).toContainText('₹2,000');
    await expect(main).toContainText('+ ₹500 joining fee');
    await expect(main).toContainText('Gym floor only');
    await expectFitsPhone(page, 'on Plans');
    await page.screenshot({ path: `${DIR}/r1204-plan-${size}-2-saved.png` });

    // Nothing changed: the form closes and nothing is sent.
    const sent = deskSaves(server);
    await page.getByRole('button', { name: 'Edit Monthly' }).click();
    await edit.getByRole('button', { name: 'Save plan' }).click();
    await expect(edit).toBeHidden();
    expect(deskSaves(server)).toBe(sent);
  });
}

test('R-1204 still works: a rename reaches the member app, and Erase and start fresh empties the boxes', async ({ page }) => {
  const server = await freshGym(page);
  await openSettings(page, 'Gym');
  const upi = page.getByLabel('Gym UPI ID (optional)');
  const address = page.getByLabel('Address', { exact: true });
  await see(upi);
  await upi.fill('first@okhdfc');
  await page.getByLabel('Gym name').fill('Power House');
  await page.getByRole('button', { name: 'Save details' }).tap();
  await see(page.getByText('Saved.', { exact: true }));
  expect(server.shopGym.name).toBe('Power House');
  // Typed and not saved; then the gym is erased under the open page.
  await address.fill('Half typed');
  const tab = (name) => page.getByRole('group', { name: 'Settings view' }).getByRole('button', { name });
  await tab('Sign-in & data').tap();
  await page.getByRole('button', { name: 'Erase and start fresh' }).tap();
  const erase = sheet(page, 'Erase everything?');
  await erase.getByRole('button', { name: 'Erase everything' }).tap();
  await expect(erase).toBeHidden();
  await tab('Gym').tap();
  await expect(upi).toHaveValue('');
  await expect(address).toHaveValue('');
  await expect(page.getByLabel('Gym name')).toHaveValue('Power House');
});

test('R-1204 a save with a late answer: the page follows the gym again, a text typed since then stays; with no internet the button waits', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  const { name, upi, address, save, gym } = await gymDetails(page, server);

  // No answer: the error shows, and what was typed stays.
  server.dropAfterCalls('crm_push', 0);
  await upi.fill('second@okhdfc');
  await address.fill('Late street');
  await save.click();
  await expect(page.locator('main')).toContainText('Can’t reach the internet.', { timeout: 30_000 });
  await expect(upi).toHaveValue('second@okhdfc');
  await expect(page.locator('main').getByRole('alert')).toBeInViewport(); // in-view
  await page.screenshot({ path: `${DIR}/r1204-late-1-error.png` });

  // The first UPI ID is typed again. The internet is back: the panel sends the waiting save by itself.
  await upi.fill('first@okhdfc');
  server.reconnect();
  await look(page);
  await expect.poll(() => gym().upiId, { timeout: 30_000 }).toBe('second@okhdfc');
  await settle(page);
  // The other device saves a name and an address: the page shows both, and the UPI ID typed here stays for the next save.
  server.gym.name = 'Shakti Gym Jaipur';
  otherDevice(server, 'gym:gym', { name: 'Shakti Gym Jaipur', address: 'Other street' });
  await look(page);
  await expect(name).toHaveValue('Shakti Gym Jaipur', { timeout: 20_000 });
  await expect(address).toHaveValue('Other street');
  await expect(upi).toHaveValue('first@okhdfc');
  await save.click();
  await expect.poll(() => gym().upiId, { timeout: 20_000 }).toBe('first@okhdfc');
  expect(gym()).toMatchObject({ name: 'Shakti Gym Jaipur', address: 'Other street' });
  await settle(page);

  // Saved: the box follows the other device again.
  otherDevice(server, 'gym:gym', { upiId: 'third@okaxis' });
  await look(page);
  await expect(upi).toHaveValue('third@okaxis', { timeout: 20_000 });
  await address.fill('Second street');
  await save.click();
  await expect.poll(() => gym().address, { timeout: 20_000 }).toBe('Second street');
  expect(gym().upiId).toBe('third@okaxis');

  // No internet at all: the button waits, and what was typed stays.
  await address.fill('Third street');
  server.disconnect();
  await look(page);
  await expect(save).toBeDisabled({ timeout: 20_000 });
  await expect(address).toHaveValue('Third street');
  await page.screenshot({ path: `${DIR}/r1204-late-2-no-internet.png` });
});
