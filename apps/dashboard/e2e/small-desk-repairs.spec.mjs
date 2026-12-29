// R-1398 (openspec small-desk-repairs): a fault is not called "not switched on yet", the card number finds the member, and
// HQ keeps what is typed when the sign-in has ended. The real pages, a pretend server. Pictures: e2e/.results/uat/r1398-*.png.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { addMember, addPlan, expectFitsPhone, fixClock, openApp, runClock, see, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 90_000 });

/** The card's number, the same sum as logic/memberNumber.ts. */
function cardNumber(id) {
  let h = 0x811c9dc5;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  const n = String(h % 100_000_000).padStart(8, '0');
  return `${n.slice(0, 4)} ${n.slice(4)}`;
}

test.describe('the gym panel', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

  test('R-1398 Payments: a fault says so and "Try again" reads it again; the card number finds the member', async ({ page }) => {
    let answer = [500, { error: 'SERVER' }];
    const server = await openApp(page);
    await page.route('**/api/pay/desk', (route) => route.fulfill({ status: answer[0], contentType: 'application/json', body: JSON.stringify(answer[1]) }));
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
    await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
    const main = page.getByRole('main');
    // With a UPI ID the page can say more: after a fault nothing on it may say "not switched on yet" (review, 30 Dec).
    await page.evaluate(() => {
      window.location.hash = '/settings';
    });
    await page.getByLabel('Gym UPI ID (optional)').fill('shaktigym@okhdfc');
    await page.getByRole('button', { name: 'Save details' }).tap();
    await see(page.getByText('Saved.'));
    const go = (path) => page.evaluate((p) => {
      window.location.hash = p;
    }, path);

    await go('/settings/payments');
    const line = main.getByText('Could not read your online payments just now. Tap “Try again”.', { exact: true });
    const again = main.getByTestId('payments-try-again');
    await see(line, { timeout: 15_000 });
    await expect(again).toHaveText('Try again');
    await expect(main).not.toContainText('not switched on yet');
    await expect(main.getByText('Where members can pay online', { exact: true })).toHaveCount(0);
    await again.scrollIntoViewIfNeeded();
    await expectFitsPhone(page, 'R-1398 Payments with a fault');
    await page.screenshot({ path: `${DIR}/r1398-phone-payments-fault.png`, animations: 'disabled' });

    // The same fault again: the button comes back.
    await again.tap();
    await see(line);
    await expect(again).toBeEnabled();

    answer = [200, { on: false, why: 'NOT_READY' }];
    await again.tap();
    await see(main.getByText('Online payments are not switched on yet. Until then, members can pay by the UPI QR above.', { exact: true }));
    await expect(line).toHaveCount(0);
    await expect(again).toHaveCount(0);
    await see(main.getByText('Where members can pay online', { exact: true }));

    // The number on the member card: the whole number finds her, a wrong one does not.
    const number = cardNumber(server.rows('member')[0].id);
    await go('/members');
    const search = page.getByPlaceholder(/Search/).first();
    await search.fill(number);
    await see(main.getByText('Asha Verma', { exact: true }).first());
    await search.fill(number === '1111 1111' ? '2222 2222' : '1111 1111');
    await expect(main.getByText('Asha Verma', { exact: true })).toHaveCount(0);

    // R-1397: Dark | Light is one choice, so an arrow key goes to the other one. On a phone it is behind a button.
    await page.getByRole('button', { name: 'Screen and language' }).click();
    const colours = page.getByRole('group', { name: 'Screen and language' }).getByRole('radiogroup', { name: 'Screen colours' });
    const [dark, light] = ['Dark', 'Light'].map((name) => colours.getByRole('radio', { name }));
    await dark.click();
    await page.keyboard.press('ArrowRight');
    await expect(light).toHaveAttribute('aria-checked', 'true');
    await expect(light).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(dark).toHaveAttribute('aria-checked', 'true');
  });
});

test.describe('HQ', () => {
  test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });
  const HQ = 'http://hq.test';
  const PUBLIC = new URL('../../hq/public/', import.meta.url);
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
  const NEEDS = { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null };

  /** The real files of HQ and a pretend server. `state`: { signedIn, looks, logins, mark, api }. */
  async function pretendHq(page, state) {
    await page.route(`${HQ}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/auth/login') {
        state.logins.push(route.request().url());
        return route.fulfill({ status: 200, contentType: 'text/html', body: 'the sign-in page' });
      }
      if (pathname.startsWith('/api/')) {
        if (pathname === '/api/needs') state.looks += 1;
        const json = { '/api/me': { email: 'hq@test.example' }, '/api/needs': NEEDS, '/api/messages': { rows: [] } }[pathname];
        const [status, body] = state.signedIn ? [json ? 200 : 404, json ?? { error: 'NOT_FOUND' }] : [401, { error: 'SIGN_IN' }];
        return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      }
      const file = pathname === '/' ? 'index.html' : pathname.slice(1);
      try {
        return await route.fulfill({ status: 200, headers: { ETag: `"${state.mark}"` }, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
      } catch {
        return route.fulfill({ status: 404, body: '' });
      }
    });
    await fixClock(page, new Date('2026-12-28T06:45:00Z'));
    await page.goto(`${HQ}/#messages`);
  }

  test('R-1397 HQ: a page that stays open says that HQ was updated, once there is another version, and keeps the typed words', async ({ page }) => {
    const state = { signedIn: true, looks: 0, logins: [], mark: 'v1' };
    await pretendHq(page, state);
    const words = page.locator('#main textarea').first();
    await see(words);
    const line = page.locator('#main').getByText('HQ was updated. Finish what you are typing, then reload this page.');
    // The same version, 16 minutes later: nothing.
    await runClock(page, 16 * 60_000);
    await expect(line).toHaveCount(0);

    await words.fill('Gym timings can be set for each day now.');
    state.mark = 'v2';
    await runClock(page, 16 * 60_000);
    await expect(line).toHaveCount(1);
    await expect(words).toHaveValue('Gym timings can be set for each day now.');
    const reload = page.locator('#main').getByRole('button', { name: 'Reload', exact: true });
    await reload.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expectFitsPhone(page, 'R-1397 HQ was updated');
    await page.screenshot({ path: `${DIR}/r1397-phone-hq-updated.png`, animations: 'disabled' });

    // Typed words: it asks first. "Cancel" keeps them, "OK" reloads, and the line is gone.
    let asked = '';
    page.once('dialog', (d) => {
      asked = d.message();
      void d.dismiss();
    });
    await reload.click();
    expect(asked).toBe('Something on this page is not sent. Reload now? It will be lost.');
    await expect(words).toHaveValue('Gym timings can be set for each day now.');
    page.once('dialog', (d) => void d.accept());
    await reload.click();
    await expect(words).toHaveValue('');
    await expect(line).toHaveCount(0);
  });

  test('R-1398 HQ: the sign-in ends while a message is typed: the look by itself and the send keep the words', async ({ page }) => {
    const state = { signedIn: true, looks: 0, logins: [], mark: 'v1' };
    const { logins } = state;
    page.on('dialog', (d) => d.accept());
    await pretendHq(page, state);
    const words = page.locator('#main textarea').first();
    await see(words);
    await words.fill('Gym timings can be set for each day now.');

    state.signedIn = false;
    const before = state.looks;
    // Two looks by itself, one each minute.
    await runClock(page, 61_000);
    await runClock(page, 60_000);
    await expect.poll(() => state.looks, { timeout: 15_000 }).toBeGreaterThan(before + 1);
    expect(logins).toEqual([]);
    await expect(words).toHaveValue('Gym timings can be set for each day now.');
    // The top of the page says it by itself.
    const said = page.locator('#main').getByText('You were signed out. Sign in again.');
    await expect(said).toHaveCount(1);
    await see(page.locator('#main').getByText(/Until then HQ shows old numbers\./));

    await page.getByRole('button', { name: 'Send to every gym' }).click();
    await expect(said).toHaveCount(2);
    const link = page.locator('#main').getByRole('link', { name: 'Open the sign-in page' }).last();
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(words).toHaveValue('Gym timings can be set for each day now.');
    expect(logins).toEqual([]);
    await link.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expectFitsPhone(page, 'R-1398 HQ signed out');
    await page.screenshot({ path: `${DIR}/r1398-phone-hq-signed-out.png`, animations: 'disabled' });

    // Still so: opening a page goes to the sign-in page.
    await page.evaluate(() => {
      window.location.hash = 'needs';
    });
    await page.evaluate(() => {
      window.location.hash = 'messages';
    }).catch(() => {});
    await expect.poll(() => logins.length, { timeout: 15_000 }).toBeGreaterThan(0);
  });
});
