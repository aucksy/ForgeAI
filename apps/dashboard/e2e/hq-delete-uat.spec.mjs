// R-1254: HQ's "Delete requests" when a part of the web database is left, or cannot be looked at. The HQ page is the real one
// (apps/hq/public, served as files); only its Worker (/api/*) is pretend, answering like deploy/hq/api.js.
// Pictures: e2e/.results/uat/r1254-*.png (360 x 800).
//
//  1. The gym is deleted and rows are left in the web database: the words say so; after the page loads again, the card
//     "Not finished" and "Finish the delete" end it.
//  2. (R-1323) "Cancel" sends nothing, a wrong code is refused, and after the delete no button is left on the card.
//  3. The web database cannot be looked at: the page says so, and the request itself still stands there.
//  4. The sign-in is older than 15 minutes: HQ asks for a new sign-in and comes back to this page; nothing is deleted.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { fixClock, see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const NOW = new Date('2026-12-10T05:00:00Z');
const REQUEST = {
  requestId: '22222222-3333-4444-8555-666666666666', gymId: '11111111-2222-4333-8444-555555555555', gymName: 'Test Fitness', joinCode: 'TEST01', kind: 'gym',
  memberRef: null, source: 'email', sourceRef: null, requestedAt: '2026-12-05T05:00:00Z', day: 5,
  calledAt: '2026-12-06T05:00:00Z', remindedAt: '2026-12-06T05:10:00Z', doneAt: null, cancelledAt: null,
};
const DELETED = { ok: true, gymName: 'Test Fitness', joinCode: 'TEST01', tablesChecked: 62, filesRemoved: 3, filesLeft: [], paymentsKept: { paid: 2, notChecked: 0, givenBack: 0 }, webLeft: false };

/** HQ with a pretend Worker. `state`: what the lists answer now. `answers`: the answers of "Delete the gym for ever", in order. */
async function openDeletes(page, state, answers) {
  const posted = [];
  await page.route(`${HQ}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      let answer = [404, { error: 'NOT_FOUND' }];
      if (route.request().method() === 'POST') {
        posted.push([url.pathname, route.request().postDataJSON()]);
        if (url.pathname === '/api/delete-requests/delete-gym') {
          answer = answers.shift() ?? answer;
          if (answer[0] === 200) state.requests = [{ ...REQUEST, doneAt: '2026-12-10T05:01:00Z' }];
          if (answer[1].webLeft) state.webLeft = [REQUEST.requestId];
        } else if (url.pathname === '/api/delete-requests/web-rows') {
          state.webLeft = [];
          answer = [200, { ok: true, removed: 4 }];
        }
      } else if (url.pathname === '/api/me') answer = [200, { email: 'hq@test.example' }];
      else if (url.pathname === '/api/needs') answer = [200, { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null }];
      else if (url.pathname === '/api/gyms') answer = [200, { gyms: [], groups: state.groups ?? [] }];
      else if (url.pathname === '/api/delete-requests') answer = [200, { requests: state.requests, waiting: [], webLeft: state.webLeft }];
      await route.fulfill({ status: answer[0], contentType: 'application/json', body: JSON.stringify(answer[1]) });
      return;
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!/^[a-z0-9./_-]+$/i.test(file) || file.includes('..')) {
      await route.fulfill({ status: 404, body: '' });
      return;
    }
    try {
      await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
    } catch {
      await route.fulfill({ status: 404, body: '' });
    }
  });
  await fixClock(page, NOW);
  await page.goto(`${HQ}/#deletes`);
  return posted;
}

async function shot(page, name) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing wider than the phone').toBeLessThanOrEqual(360);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1254-${name}.png`, fullPage: true });
}

test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });

const card = (page) => page.locator('.card').filter({ has: page.locator('ol.steps') });
const press = (page) => card(page).getByRole('button', { name: 'Delete the gym for ever' });

test('R-1323 HQ deletes a gym: "Cancel" sends nothing, a wrong code is refused, and after the delete no button is left', async ({ page }) => {
  const posted = await openDeletes(page, { requests: [REQUEST], webLeft: [] }, [[400, { error: 'WRONG_CODE' }], [200, DELETED]]);
  await see(press(page));
  await shot(page, '01-ready');

  let asked = '';
  page.once('dialog', (d) => {
    asked = d.message();
    void d.dismiss();
  });
  await press(page).click();
  expect(asked).toBe('Delete Test Fitness for ever? Every member, receipt and record of this gym is erased. This cannot be undone.');
  expect(posted).toEqual([]);

  page.on('dialog', (d) => void d.accept());
  await card(page).getByPlaceholder('Type the gym code').fill('TEST99');
  await press(page).click();
  await see(card(page).getByRole('alert'));
  await expect(card(page).getByRole('alert')).toHaveText('That is not this gym’s code. Nothing was deleted.');
  await expect(press(page)).toBeEnabled();
  await see(card(page).getByRole('button', { name: 'Cancel the request' }));
  await shot(page, '02-wrong-code');

  await card(page).getByPlaceholder('Type the gym code').fill('TEST01');
  await press(page).click();
  await see(card(page).getByText('Deleted Test Fitness. Checked 62 tables: nothing left. Pictures removed: 3. Kept for tax: 2 payment records (2 paid). Now tell the gym it is done.'));
  await see(card(page).getByText('Deleted \u2713', { exact: true }));
  await expect(card(page).getByRole('button')).toHaveCount(0);
  await expect(card(page).getByRole('textbox')).toHaveCount(0);
  await shot(page, '03-deleted');
  const path = '/api/delete-requests/delete-gym';
  expect(posted).toEqual([[path, { requestId: REQUEST.requestId, typedCode: 'TEST99' }], [path, { requestId: REQUEST.requestId, typedCode: 'TEST01' }]]);
});

test('R-1254 HQ deletes a gym: rows are left in the web database; the page loads again, and "Finish the delete" ends it', async ({ page }) => {
  const posted = await openDeletes(page, { requests: [REQUEST], webLeft: [] }, [[200, { ...DELETED, webLeft: true }]]);
  page.on('dialog', (d) => void d.accept());
  await see(press(page));
  await card(page).getByPlaceholder('Type the gym code').fill('TEST01');
  await press(page).click();
  await see(card(page).getByText('Load this page again and press “Finish the delete”. Tell the gym after that.', { exact: false }));
  await page.reload();
  await see(page.getByRole('heading', { name: 'Not finished (1)' }));
  await expect(press(page)).toHaveCount(0);
  await shot(page, '04-not-finished');

  await page.getByRole('button', { name: 'Finish the delete' }).click();
  await expect(page.getByRole('heading', { name: 'Not finished (1)' })).toHaveCount(0);
  await see(page.getByText('Closed (1)', { exact: true }));
  expect(posted.at(-1)).toEqual(['/api/delete-requests/web-rows', { requestId: REQUEST.requestId }]);
});

test('R-1254 HQ cannot look in the web database: the page says so and the request still stands there', async ({ page }) => {
  await openDeletes(page, { requests: [REQUEST], webLeft: null }, []);
  await see(page.getByText('We could not look in the web database. Load this page again.', { exact: true }));
  await see(press(page));
  await expect(page.getByRole('heading', { name: /^Not finished/ })).toHaveCount(0);
  await shot(page, '05-could-not-look');
});

test('R-1254 HQ signed in too long ago: the words ask for a new sign-in, the button comes back here, and the request still stands there', async ({ page }) => {
  await openDeletes(page, { requests: [REQUEST], webLeft: [] }, [[401, { error: 'FRESH' }]]);
  page.on('dialog', (d) => void d.accept());
  await see(press(page));
  await card(page).getByPlaceholder('Type the gym code').fill('TEST01');
  await press(page).click();
  await see(card(page).getByText('For this, sign in again first (it must be within the last 15 minutes).', { exact: true }));
  const again = card(page).getByRole('link', { name: 'Sign in again' });
  await see(again);
  await expect(again).toHaveAttribute('href', `/auth/login?fresh=1&back=${encodeURIComponent('/#deletes')}`);
  // R-1398: in a new tab, so what is typed here stays.
  await expect(again).toHaveAttribute('target', '_blank');
  await expect(card(page).getByPlaceholder('Type the gym code')).toHaveValue('TEST01');
  await expect(press(page)).toBeEnabled();
  await shot(page, '07-sign-in-again');
});

test('R-1313 HQ deletes the first of two branches: the page and the question say that the next one pays the full price', async ({ page }) => {
  const words = 'This is the first branch. After it is gone, the next branch pays the full price. Tell the owner first.';
  const branch = (gymId, name) => ({ gymId, name, joinCode: 'TEST01', receiptPrefix: null, membersRegister: 1, membersApp: 0 });
  const other = '99999999-2222-4333-8444-555555555555';
  const groups = (first, second) => [{ groupId: 'g', name: 'Test Fitness', branches: [branch(first, 'One'), branch(second, 'Two')] }];
  const asked = [];
  page.on('dialog', (d) => {
    asked.push(d.message());
    void d.dismiss();
  });
  const state = { requests: [REQUEST], webLeft: [], groups: groups(REQUEST.gymId, other) };
  const posted = await openDeletes(page, state, []);
  await see(card(page).getByText(words, { exact: true }));
  await shot(page, '06-first-branch');
  await card(page).getByPlaceholder('Type the gym code').fill('TEST01');
  await press(page).click();
  await expect.poll(() => asked.length).toBe(1);
  expect(asked[0]).toBe(`Delete Test Fitness for ever? Every member, receipt and record of this gym is erased. This cannot be undone. ${words}`);
  expect(posted).toEqual([]);
  // The second branch: no such words.
  state.groups = groups(other, REQUEST.gymId);
  await page.reload();
  await see(press(page));
  await expect(page.getByText(words)).toHaveCount(0);
});
