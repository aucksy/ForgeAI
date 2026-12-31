// member-edit-own-fields (R-829, part A): a save sends only what this person changed.
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { addMember, deskSaves, expectFitsPhone, openApp, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

for (const [size, width, height, theme] of [['phone', 360, 800, 'dark'], ['computer', 1280, 900, 'light']]) {
  test(`member-edit-own-fields ${size}: a save sends only what this person changed`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), theme);
    await page.setViewportSize({ width: 375, height: 812 });
    const server = await openApp(page);
    await startOnlineGym(page);
    await addMember(page, { name: 'Riya Shah', phone: '98290 44444' });
    await expect.poll(() => server.rows('member').length).toBe(1);
    // She already uses the MettleUp app with her new number.
    server.appMembers = [{ member_id: 'app-riya', name: 'Riya Sen', phone: '+919829055555', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 }];
    await page.setViewportSize({ width, height });
    const riya = () => server.rows('member')[0];
    const main = page.locator('main');
    const edit = sheet(page, 'Edit member');
    const address = edit.getByLabel('Address (optional)');
    const openEdit = async () => {
      await page.getByRole('button', { name: 'Edit', exact: true }).tap();
      await see(edit.getByLabel('Full name'));
    };
    await openEdit();
    await address.fill('New street');

    // The other desk saves a new name and a new number.
    const key = `member:${riya().id}`;
    const row = server.records.get(key);
    server.version += 1;
    server.records.set(key, { ...row, ver: server.version, d: { ...row.d, fullName: 'Riya Sen', phone: '+919829055555', updatedAt: row.d.updatedAt + 1 } });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(main).toContainText('Riya Sen', { timeout: 20_000 });
    // The boxes stay as they are; no line about the app number.
    await expect(edit.getByLabel('Full name')).toHaveValue('Riya Shah');
    await expect(address).toHaveValue('New street');
    await expect(edit.getByTestId('number-app-stops')).toHaveCount(0);
    await page.screenshot({ path: `${DIR}/member-edit-${size}-1-open.png` });

    await edit.getByRole('button', { name: 'Save changes' }).tap();
    await expect(edit).toBeHidden();
    await expect.poll(() => riya().address).toBe('New street');
    expect(riya()).toMatchObject({ fullName: 'Riya Sen', phone: '+919829055555', address: 'New street' });
    await expect(main).toContainText('Riya Sen');
    // The note from the day she joined shows her name of now.
    await expect(main).not.toContainText('Riya Shah');
    await expectFitsPhone(page, 'on the member after the save');
    await page.screenshot({ path: `${DIR}/member-edit-${size}-2-saved.png`, fullPage: true });

    // Nothing was changed: the form closes and nothing is sent.
    const sent = deskSaves(server);
    await openEdit();
    await edit.getByRole('button', { name: 'Save changes' }).tap();
    await expect(edit).toBeHidden();
    expect(deskSaves(server)).toBe(sent);

    // Closed before saving: nothing changes.
    await openEdit();
    await address.fill('Third street');
    await edit.getByRole('button', { name: 'Cancel' }).tap();
    await edit.getByTestId('form-close-yes').tap(); // R-1314: words were typed
    await expect(edit).toBeHidden();
    expect(deskSaves(server)).toBe(sent);
    expect(riya().address).toBe('New street');
  });
}
