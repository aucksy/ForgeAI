// R-1249 (server-small-repairs): what HQ shows after "Send reply" and when a gym's AI limit is not saved. The HQ page is
// the real one (apps/hq/public, served as files); only its Worker (/api/*) is pretend, answering like deploy/hq/api.js.
// Pictures: e2e/.results/uat/r1249-*.png (360 x 800).
//
//  1. The pop-up failed: the card says so and the words stay in the box. "Send reply" again: sent, one reply in the list.
//  2. The phone's address is dead: the card says that they probably removed the app, and the box is empty.
//  3. The database fails on an AI limit: an error in words, no "Saved"; the next try is saved.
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
const GYM_ID = '11111111-2222-4333-8444-555555555555';
const GYM = {
  gymId: GYM_ID, name: 'Test Fitness', joinCode: 'TEST01', status: 'active', createdAt: '2026-10-10T05:00:00Z',
  trialStartsAt: '2026-10-10T05:00:00Z', trialEndsAt: '2027-01-10T18:29:59Z', plan: null, billing: null, paidUntil: null,
  membersRegister: 40, membersApp: 12, checkins7: 30, checkins30: 90, moneyThisMonthP: 4500000, moneyLastMonthP: 0,
  receiptsCancelledThisMonth: 0, orders30: 0, staff: 2, liveDevices: 2, failedSignins24h: 0, lastDeskActivity: '2026-12-10T04:00:00Z',
  owners: [{ staffId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', name: 'Test Owner', phone: '9000000000' }],
  deleteRequest: null, supportUntil: null, supportOpenedBy: null, recentHq: [],
};
// One help question the AI could not answer, from a phone that left a push address.
const QUESTION = {
  id: 7, at: '2026-12-10T04:00:00.000Z', source: 'member', app: '1.40.0', gym: '', screen: '', text: 'How do I change my unit to kg?', status: 'new', note: '',
  answer: '', helped: '', covered: 'no', reply: '', reply_at: '', replyList: [], replyListKept: true, can_push: 1, needsReply: true,
};

/** HQ with a pretend Worker. `next`: path -> the answers of its POSTs, one after the other. Returns what was posted. */
async function openHq(page, hash, next, rows = [QUESTION]) {
  const posted = [];
  await page.route(`${HQ}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      let answer = [404, { error: 'NOT_FOUND' }];
      if (route.request().method() === 'POST') {
        const waiting = next[url.pathname] ?? [];
        if (waiting.length > 0) {
          posted.push(route.request().postDataJSON());
          answer = waiting.shift();
        }
      } else if (url.pathname === '/api/me') answer = [200, { email: 'hq@test.example' }];
      else if (url.pathname === '/api/needs') answer = [200, { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null }];
      else if (url.pathname === '/api/feedback') answer = [200, { rows }];
      else if (url.pathname === '/api/english') answer = [200, { keyOn: false, month: null }];
      else if (url.pathname === '/api/gyms') answer = [200, { gyms: [GYM], groups: [] }];
      else if (url.pathname === '/api/gym') {
        answer = [200, { gym: GYM, aiLimit: 20, aiDays: [], normalAiLimit: 20, plansReady: true, webPage: null, pagesLive: false,
          assistOwn: { perDay: null, voiceMinutes: null }, assistNormal: { perDay: 20, voiceMinutes: 10, paid: false } }];
      }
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
  await page.goto(`${HQ}/#${hash}`);
  return posted;
}

async function shot(page, name) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing wider than the phone').toBeLessThanOrEqual(360);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1249-${name}.png`, fullPage: true });
}

test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });

const REPLY = 'Open Settings, then Units, and pick kg.';
const WILL_POP = 'We also send a pop-up to their phone: “The MettleUp team replied”.';
const question = (page) => page.locator('.card').filter({ hasText: QUESTION.text });

test('R-1249 HQ: the pop-up of a reply failed: the card says so, the words stay, and "Send reply" again sends only the pop-up', async ({ page }) => {
  const posted = await openHq(page, 'feedback', {
    '/api/feedback/reply': [[200, { ok: true, pushed: 'retry', again: false }], [200, { ok: true, pushed: 'sent', again: true }]],
  });
  const card = question(page);
  const box = card.getByPlaceholder('Your reply. The person reads it in the app’s Help and feedback.');
  await see(card.getByText(WILL_POP));
  await see(card.getByText('Needs reply', { exact: true }));
  await box.fill(REPLY);
  await card.getByRole('button', { name: 'Send reply' }).click();
  await see(card.getByText('Your reply is saved, but the pop-up did not go out. Press “Send reply” to try the pop-up again.'));
  await expect(box).toHaveValue(REPLY);
  // The words over the box say what a second tap does.
  await see(card.getByText('Your reply is saved. The same words again send only the pop-up; other words go as a new reply.'));
  await see(card.getByText(WILL_POP));
  await expect(card.locator('.reply-sent')).toHaveCount(1);
  await expect(card.getByText('Needs reply', { exact: true })).toHaveCount(0);
  await shot(page, '01-pop-up-failed');

  await card.getByRole('button', { name: 'Send reply' }).click();
  await see(card.getByText('Sent. We sent a pop-up to their phone.'));
  await expect(card.getByText('the pop-up did not go out', { exact: false })).toHaveCount(0);
  await expect(box).toHaveValue('');
  await expect(card.locator('.reply-sent')).toHaveCount(1);
  await expect(card.locator('.reply-sent .quote')).toHaveText(REPLY);
  await expect(card.getByText(WILL_POP)).toHaveCount(0);
  expect(posted).toEqual([{ id: 7, reply: REPLY }, { id: 7, reply: REPLY }]);
  await shot(page, '02-pop-up-sent');
});

test('R-1249 HQ: the phone took no pop-up because the app is gone: the card says so and offers no second try', async ({ page }) => {
  await openHq(page, 'feedback', { '/api/feedback/reply': [[200, { ok: true, pushed: 'dead', again: false }]] });
  const card = question(page);
  const box = card.getByPlaceholder('Your reply. The person reads it in the app’s Help and feedback.');
  await box.fill(REPLY);
  await card.getByRole('button', { name: 'Send reply' }).click();
  await see(card.getByText('Your reply is saved. No pop-up went out: they probably removed the app from that phone.'));
  await expect(box).toHaveValue('');
  await expect(card.locator('.reply-sent .quote')).toHaveText(REPLY);
  await expect(card.getByText(WILL_POP)).toHaveCount(0);
  await shot(page, '03-app-gone');
});

test('R-1320 HQ: a question from a signed-in gym shows the code of the gym; a question of the member app shows none', async ({ page }) => {
  const asked = { ...QUESTION, id: 8, source: 'admin', app: '', gym: 'TEST01', text: 'How do I change the fees of my gym?', can_push: 0 };
  await openHq(page, 'feedback', {}, [asked, QUESTION]);
  const card = (text) => page.locator('.card').filter({ hasText: text });
  await see(card(asked.text).getByText('Admin app · says it is gym TEST01', { exact: false }));
  await see(card(QUESTION.text).getByText('Member app 1.40.0', { exact: false }));
  await expect(card(QUESTION.text).getByText('gym TEST01', { exact: false })).toHaveCount(0);
  await shot(page, '05-code-of-the-gym');
});

test('R-1249 HQ: the database fails on an AI limit: an error in words and no "Saved"; the next try is saved', async ({ page }) => {
  const posted = await openHq(page, `gym/${GYM_ID}`, { '/api/ai/limit': [[503, { error: 'UNKNOWN' }], [200, { ok: true, aiLimit: 7 }]] });
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'AI column matching' }) });
  await see(card);
  await card.getByLabel('Reads a day for this gym').fill('7');
  await card.getByRole('button', { name: 'Save the limit' }).click();
  await see(card.getByRole('alert'));
  await expect(card.getByRole('alert')).toHaveText('Something went wrong. Try again, or tell Claude.');
  await expect(card.getByText(/^Saved: /)).toHaveCount(0);
  await shot(page, '04-limit-not-saved');

  await card.getByRole('button', { name: 'Save the limit' }).click();
  await see(card.getByText('Saved: 7 a day.'));
  await expect(card.getByRole('alert')).toHaveCount(0);
  expect(posted).toEqual([{ gymId: GYM_ID, perDay: 7 }, { gymId: GYM_ID, perDay: 7 }]);
});
