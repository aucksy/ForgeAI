// R-1403 (F647, plan desk-types-the-code): the card "MettleUp’s WhatsApp is not working now" on Today, on the real panel with made-up
// answers of /api/desk-code. Phone (360 x 800) and computer (1280 x 800), dark; one light picture on the phone.
// Made-up people only. Pictures: e2e/.results/uat/desk-code-*.png.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { expectFitsPhone, openApp, see, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'dark', width: 1280, height: 800 },
];

for (const look of LOOKS) {
  test(`R-1403 desk code, ${look.size}: closed, open, wrong code, two people, not on the list, verified`, async ({ page }) => {
    const said = { on: false, next: null, asked: [] };
    await page.route('**/api/desk-code', async (route) => {
      const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      if (route.request().method() === 'GET') return json({ on: said.on });
      said.asked.push(route.request().postDataJSON());
      return json(said.next);
    });
    const shot = async (name) => {
      await expectFitsPhone(page, `(${name})`);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `${DIR}/desk-code-${look.size}-${name}.png`, animations: 'disabled' });
    };
    const today = async (theme = look.theme) => {
      await page.setViewportSize({ width: look.width, height: look.height });
      await page.evaluate((mode) => {
        localStorage.setItem('forgeai.theme.v1', mode);
        window.location.hash = '/';
      }, theme);
      await page.reload();
      await see(page.getByRole('heading', { name: 'Today', level: 1 }), { timeout: 15_000 });
    };

    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    await startOnlineGym(page);

    const card = page.getByTestId('desk-code-card');
    await today();
    await expect(card).toHaveCount(0);

    said.on = true;
    await today();
    await see(card);
    await expect(card).toContainText('MettleUp’s WhatsApp is not working now');
    await shot('0-card');
    await page.getByTestId('desk-code-start').click();
    await see(page.getByTestId('desk-code-confirm'));
    await shot('1-open');

    await page.getByTestId('desk-code-confirm').click();
    await expect(card).toContainText('Type the 10-digit mobile number.');
    expect(said.asked).toHaveLength(0);

    const phone = card.getByLabel('Member’s own mobile number');
    const code = card.getByLabel('MettleUp code');
    await phone.fill('98290 11003');
    await code.fill('123 456');
    said.next = { error: 'NO_MATCH' };
    await page.getByTestId('desk-code-confirm').click();
    await expect(page.getByTestId('desk-code-error')).toContainText('This number and this code do not match.');
    await expect(phone).toHaveValue('98290 11003');
    expect(said.asked.at(-1)).toMatchObject({ phone: '9829011003', code: '123456' });
    await shot('2-no-match');

    said.next = { error: 'NOT_ON_LIST' };
    await page.getByTestId('desk-code-confirm').click();
    await see(page.getByTestId('desk-code-add'));
    await shot('3-not-on-list');

    said.next = { error: 'WHO', people: [{ id: 'a', name: 'Asha Verma' }, { id: 'b', name: 'Rohan Verma' }] };
    await page.getByTestId('desk-code-confirm').click();
    await see(page.getByTestId('desk-code-who'));
    await shot('4-who');
    await page.getByTestId('desk-code-back').click();
    await expect(phone).toHaveValue('98290 11003');
    await page.getByTestId('desk-code-confirm').click();
    await see(page.getByTestId('desk-code-who'));
    said.next = { ok: true, name: 'Asha Verma' };
    await page.getByTestId('desk-code-person').filter({ hasText: 'Asha Verma' }).click();
    await expect(page.getByTestId('desk-code-done')).toContainText('Your gym opens in their app in a few seconds.');
    await see(card.getByRole('heading', { name: 'Asha Verma is verified' }));
    expect(said.asked.at(-1).person).toBe('a');
    await shot('5-done');
    await page.getByTestId('desk-code-another').click();
    await expect(phone).toHaveValue('');
    await page.getByTestId('desk-code-close').click();
    await see(page.getByTestId('desk-code-start'));
    await page.getByTestId('desk-code-start').click();
    await phone.fill('98290 11003');
    await code.fill('123 456');
    await page.getByTestId('desk-code-confirm').click();
    await page.getByTestId('desk-code-finish').click();
    await see(page.getByTestId('desk-code-start'));

    if (look.size === 'phone') {
      await today('light');
      await see(card);
      await shot('6-light');
    }
  });
}
