// R-945 part 5 (G5, 10 Dec 2026): HQ's System page totals say what they count, so a smaller number the morning after
// the nightly clean-up carries its reason. The HQ page is the real one (apps/hq/public, served as files); only its
// Worker (/api/*) is pretend, answering /api/system the way deploy/hq/api.js does (hq_system + web.js webTotals).
// Pictures: e2e/.results/uat/hq-system-*.png (phone 390 x 844 light and dark, computer 1280 x 900).
//
//  1. Feedback and leads with their counting words.   2. None at all (a new install).
//  3. The website database could not be read: no totals, one warning.
//  4. R-1231 F561: "Sign out of all devices": the Google step first, a question, cancel, a failure, and then the signed-out page.
//  7. R-1234: failed jobs and pop-ups that do not leave.
//  7b. R-1263: the AI stopped: the red line in the bar and under Needs you (picture r1263-hq-red-line.png).
//  8. R-1238: alerts also when HQ is closed: turned on now, on before, the browser refuses, blocked.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { fixClock, runClock, see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const NOW = new Date('2026-12-10T05:00:00Z');
const SYSTEM = { dbBytes: 19 * 1024 * 1024, dbLimitBytes: 500 * 1024 * 1024, gyms: 6, gymsNew7: 1, membersRegister: 412, membersApp: 37, liveDevices: 9 };
const WEB = { aiThisMonth: { calls: 120, failed: 2, rupees: 18.4 }, feedback: { new: 2, all: 40 }, leads: { new: 1, all: 9 } };
const AI_COST = { columns: WEB.aiThisMonth, assist: { calls: 640, rupees: 41.2 }, help: { calls: 12, rupees: 3.05 }, english: { calls: 4, rupees: 0.6 } };
const NEEDS = { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null };

async function serve(page, web, signOut = () => [200, { ok: true }], alarmPhone = () => [404, { error: 'NOT_FOUND' }], app = () => [200, { state: 'none' }]) {
  await page.route(`${HQ}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      const answer = url.pathname === '/api/me' ? [200, { email: 'hq@test.example' }]
        : url.pathname === '/api/needs' ? [200, NEEDS]
          : url.pathname === '/api/system' ? [200, { system: SYSTEM, web, releases: [], usage: null, aiCost: web ? AI_COST : { english: AI_COST.english } }]
            : url.pathname === '/api/gyms' ? [200, { gyms: [], groups: [] }]
              : url.pathname === '/api/sign-out-all' && route.request().method() === 'POST' ? signOut()
                : url.pathname === '/api/alarm-phone' && route.request().method() === 'POST' ? alarmPhone(route.request().postDataJSON())
                  : ['/api/app-phone', '/api/alarm-test'].includes(url.pathname) ? app(url.pathname, route.request().postDataJSON())
                  : [404, { error: 'NOT_FOUND' }];
      await route.fulfill({ status: answer[0], contentType: 'application/json', body: JSON.stringify(answer[1]) });
      return;
    }
    if (url.pathname === '/push/web-key') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: 'B'.repeat(87) }) });
      return;
    }
    if (url.pathname === '/signed-out') {
      await route.fulfill({ status: 200, contentType: 'text/html', body: `<p>signed out ${url.search}</p>` });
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
}

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/hq-system-${name}.png`, fullPage: true });
}

test.use({ serviceWorkers: 'block' });

const stat = (page, label) => page.locator('.stat').filter({ has: page.locator('.stat-label', { hasText: new RegExp(`^${label}$`) }) });

for (const scheme of ['light', 'dark']) {
  test(`R-945 HQ System totals (${scheme}): feedback and leads say what they count`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await serve(page, WEB);
    await fixClock(page, NOW);
    await page.goto(`${HQ}/#system`);
    await see(page.getByRole('heading', { name: 'System', exact: true }));
    await expect(stat(page, 'Feedback')).toContainText('2 new');
    await expect(stat(page, 'Feedback').locator('.stat-hint')).toHaveText('40 in the last 12 months');
    await expect(stat(page, 'Leads')).toContainText('1 new');
    // R-1236: every AI cost, not only the column matching.
    await expect(stat(page, 'AI cost this month')).toContainText('about ₹63.25');
    const ai = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'AI cost this month' }) });
    await expect(ai.getByRole('listitem')).toHaveText([
      'AI Assistant: about ₹41.20, 640 requests',
      'Matching the columns of member lists: about ₹18.40, 120 reads, 2 failed',
      'Answers to help questions: about ₹3.05, 12 answers',
      'English helper in HQ: about ₹0.60, 4 uses',
    ]);
    await expect(stat(page, 'Leads').locator('.stat-hint')).toHaveText('9 in all (won leads stay; others are deleted after 12 months)');
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, 'nothing wider than the phone').toBeLessThanOrEqual(390);
    await shot(page, `1-totals-${scheme}`);
    if (scheme === 'light') {
      await page.setViewportSize({ width: 1280, height: 900 });
      await shot(page, '1-totals-computer');
    }
  });
}

test('R-945 HQ System totals: none yet, and a website database that could not be read', async ({ page }) => {
  await serve(page, { aiThisMonth: { calls: 0, failed: 0, rupees: 0 }, feedback: { new: 0, all: 0 }, leads: { new: 0, all: 0 } });
  await fixClock(page, NOW);
  await page.goto(`${HQ}/#system`);
  await expect(stat(page, 'Feedback').locator('.stat-hint')).toHaveText('0 in the last 12 months');
  await expect(stat(page, 'Leads').locator('.stat-hint')).toHaveText('0 in all (won leads stay; others are deleted after 12 months)');
  await shot(page, '2-none-light');

  await page.unroute(`${HQ}/**`);
  await serve(page, null);
  await page.reload();
  await expect(page.locator('#main')).toContainText('Feedback, leads and AI use could not be read right now.');
  await expect(stat(page, 'Feedback')).toHaveCount(0);
  await expect(stat(page, 'AI cost this month')).toContainText('at least ₹0.60');
  await expect(page.locator('#main')).toContainText('AI Assistant: could not be read right now');
  await shot(page, '3-web-unread-light');
});

test('R-1231 HQ: Sign out of all devices: Google first, a question, cancel, a failure, then out', async ({ page }) => {
  let calls = 0;
  let answer = [503, { error: 'SIGN_OUT_FAILED' }];
  await serve(page, WEB, () => {
    calls += 1;
    return answer;
  });
  await fixClock(page, NOW);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`${HQ}/#system`);
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Your sign-in to HQ' }) });
  await see(card);
  await expect(card).toContainText('First remove it from your Google account, or it can sign in to HQ again.');
  await expect(card.getByRole('link', { name: 'your Google account' })).toHaveAttribute('href', 'https://myaccount.google.com/device-activity');
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing wider than the phone').toBeLessThanOrEqual(360);
  await shot(page, '4-sign-out-phone');
  const button = card.getByRole('button', { name: 'Sign out of all devices' });

  page.once('dialog', (d) => {
    expect(d.message()).toBe('Sign out of HQ on all devices, this one too?');
    void d.dismiss();
  });
  await button.click();
  await expect(button).toBeEnabled();
  expect(calls, 'Cancel does nothing').toBe(0);

  page.on('dialog', (d) => void d.accept());
  await button.click();
  await expect(card.getByRole('alert')).toHaveText('You are not signed out: HQ could not save it. Try again in a minute.');
  await shot(page, '4-sign-out-failed');

  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, '4-sign-out-computer');
  answer = [200, { ok: true }];
  await button.click();
  await page.waitForURL(`${HQ}/signed-out?all=1`);
  expect(calls).toBe(2);
});

test('R-1231 HQ: the gym server is down: the System page cannot load, and the sign-out card is still there', async ({ page }) => {
  await serve(page, WEB);
  await page.route(`${HQ}/api/system`, (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"DB_DOWN"}' }));
  await fixClock(page, NOW);
  await page.goto(`${HQ}/#system`);
  await see(page.getByRole('button', { name: 'Sign out of all devices' }));
  await see(page.locator('#main').getByRole('alert'));
  await shot(page, '5-server-down');
});

test('R-1233 HQ Needs you: the Alerts card says that an email comes when HQ is closed', async ({ page }) => {
  await serve(page, WEB);
  await fixClock(page, NOW);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`${HQ}/#needs`);
  const words = page.getByText('When HQ is closed, you get an email, and an alert goes to your phone app and to the 3 browsers that you used last, if alerts are on there. On a computer, the browser must be running. For something new, that is at most one an hour, sooner when an owner cannot sign in or a report in the Gym feed must be answered, and none from 10 pm to 8 am. For an outage, it is at any hour.');
  await see(words); // HQ draws this page again when its first answers come: see() tries again (TF-409)
  await shot(page, '6-needs-alerts');
});

test('R-1234 HQ: failed jobs and pop-ups that do not leave: two lines in Needs you, the names on System, nothing on a good day', async ({ page }) => {
  await serve(page, WEB);
  await fixClock(page, NOW);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`${HQ}/#system`);
  await see(page.getByRole('heading', { name: 'System', exact: true }));
  await expect(page.getByText('Small jobs that failed on the gym server')).toHaveCount(0);

  const faults = { day: 3, last: '2026-12-10T04:10:00.000Z', week: [{ fn: '_alert_shop_order', state: '23514', n: 3 }, { fn: '_push_note', state: '23503', n: 1 }] };
  const answer = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(`${HQ}/api/system`, (route) => answer(route, { system: SYSTEM, web: WEB, releases: [], usage: null, room: { at: '2026-12-10T04:35:00.000Z', faults } }));
  await page.route(`${HQ}/api/needs`, (route) => answer(route, { ...NEEDS, faults, pushDown: { since: Date.parse('2026-12-10T03:30:00Z'), why: 'google' } }));
  await page.reload();
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Small jobs that failed on the gym server' }) });
  await see(card);
  await expect(card).toContainText('_alert_shop_order (23514): 3 times');
  await expect(card).toContainText('_push_note (23503): 1 time');
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing wider than the phone').toBeLessThanOrEqual(360);
  await shot(page, '7-failed-jobs-phone');

  await page.goto(`${HQ}/#needs`);
  await see(page.locator('#main').getByText('Last time: 10 Dec 2026, 09:40 (3 times in 24 hours).'));
  await see(page.locator('#main').getByText('Pop-ups do not reach members\u2019 phones since 10 Dec 2026, 09:00: Google does not accept our key, or Google is down.'));
  await expect(page.locator('#main .lead')).toHaveText('2 things to do. Tap one with an arrow to open it.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing wider than the phone').toBeLessThanOrEqual(360);
  await shot(page, '7-needs-phone');
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, '7-needs-computer');
});

test('R-1263 HQ: the AI stopped: the red line on top of every page and under Needs you; no line while it works', async ({ page }) => {
  await serve(page, WEB);
  await fixClock(page, NOW);
  await page.setViewportSize({ width: 360, height: 800 });
  const line = 'The AI does not answer in the AI Assistant and in Help since 10 Dec 2026, 09:40: its credit is used up, or a spending limit is reached. Gym owners cannot use the AI Assistant. In Help, people get no AI answer. Only you can repair the credit: add credit or raise the limit on platform.claude.com.';
  const answered = page.waitForResponse(`${HQ}/api/needs`);
  await page.goto(`${HQ}/#needs`);
  await answered;
  await see(page.getByRole('heading', { name: 'Needs you', exact: true }));
  await expect(page.locator('#main')).not.toContainText('The AI does not answer');

  await page.route(`${HQ}/api/needs`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...NEEDS, ai: { why: 'assist:credit+help:credit', since: '2026-12-10T04:10:00.000Z' } }) }));
  await page.reload();
  const bar = page.locator('#main .banner');
  await see(bar.getByText(line));
  await expect(page.locator('#main').getByText(line)).toHaveCount(2); // the bar, and the list of Needs you
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing wider than the phone').toBeLessThanOrEqual(360);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1263-hq-red-line.png`, fullPage: true });

  await page.goto(`${HQ}/#system`);
  await see(page.getByRole('heading', { name: 'System', exact: true }));
  await see(bar.getByText(line));
});

// ------------------------------------------------------------------ R-1238: alerts also when HQ is closed

const ADDRESS = 'https://fcm.googleapis.com/fcm/send/e2e-hq-phone';

/** A browser whose permission is `permission`; after "Allow" it is granted. `refuse`: the push company says no. */
async function alertsBrowser(page, permission, { refuse = false } = {}) {
  await page.addInitScript(([start, address, no]) => {
    window.__shownByPage = [];
    window.__ended = () => sessionStorage.getItem('e2e.ended');
    class FakeNotification {
      constructor(title) { window.__shownByPage.push(title); }
      close() {}
      static get permission() { return localStorage.getItem('e2e.permission') ?? start; }
      static async requestPermission() { localStorage.setItem('e2e.permission', 'granted'); return 'granted'; }
    }
    window.Notification = FakeNotification;
    const sub = { endpoint: address, toJSON: () => ({ endpoint: address, keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } }), unsubscribe: async () => sessionStorage.setItem('e2e.ended', 'yes') };
    const pushManager = {
      // __oldAddress (R-1245): an address that was made with another key; it must be taken away before a new one is made.
      getSubscription: async () => (window.__oldAddress ? { endpoint: window.__oldAddress, unsubscribe: async () => { window.__oldAddress = ''; } } : sub),
      subscribe: async (o) => {
        if (window.__oldAddress) throw new DOMException('another key', 'InvalidStateError');
        if (no && !window.__allowNow) throw new Error('refused');
        window.__keyLength = o.applicationServerKey.length;
        return sub;
      },
    };
    // A new service worker is still on its way at the first moment: the page must wait for it.
    const fresh = Object.assign(new EventTarget(), { state: 'installing' });
    const reg = { pushManager, active: {}, installing: fresh, update: async () => setTimeout(() => { fresh.state = 'activated'; reg.installing = null; fresh.dispatchEvent(new Event('statechange')); }, 50),
      showNotification: async (title, o) => window.__shownByWorker.push([title, o.body, o.tag, o.renotify, o.data.href]) };
    window.__shownByWorker = [];
    const box = Object.assign(new EventTarget(), { ready: Promise.resolve(reg), register: async () => reg, getRegistration: async () => reg });
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: box });
  }, [permission, ADDRESS, refuse]);
  await page.setViewportSize({ width: 360, height: 800 });
}
const alertsCard = (page) => page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Alerts', exact: true }) });

test('R-1238: one tap turns alerts on, also for a closed HQ; HQ opened again adds the device by itself', async ({ page }) => {
  await fixClock(page, NOW);
  await alertsBrowser(page, 'default');
  const saved = [];
  await serve(page, WEB, undefined, (b) => [200, { ok: true, isNew: saved.push(b) === 1, took: true, lastAt: NOW.getTime() }]);
  await page.goto(`${HQ}/#needs`);
  const card = alertsCard(page);
  await expect(card).toContainText('HQ can alert you on this device when something new needs you, even when HQ is closed.');
  expect(saved, 'nothing is asked before the tap').toEqual([]);
  await shot(page, 'r1238-1-offer');
  await card.getByRole('button', { name: 'Turn on alerts' }).click();
  await expect(card).toContainText('Alerts are on for this device, even when HQ is closed. The last one went out on 10 Dec 2026, 10:30.');
  expect(saved).toEqual([{ endpoint: ADDRESS, p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) }]);
  expect(await page.evaluate(() => window.__keyLength)).toBe(65);
  await expect(card.getByRole('button', { name: 'Turn on alerts' }), 'the offer goes when alerts are on').toHaveCount(0);
  await shot(page, 'r1238-2-on');

  // HQ opens on another page: the device is added with no tap, and the card knows it.
  await page.goto(`${HQ}/#system`);
  await page.reload();
  await expect.poll(() => saved.length).toBe(2);
  await expect(page.locator('.card').filter({ hasText: 'Errors and outages' })).toContainText('Every 10 minutes, HQ tries our website');
  await page.goto(`${HQ}/#needs`);
  await expect(alertsCard(page)).toContainText('Alerts are on for this device, even when HQ is closed.');
  await expect(alertsCard(page).getByRole('button', { name: 'Turn on alerts' })).toHaveCount(0);
  await shot(page, 'r1238-3-on-before');
});

for (const [what, setup, answer] of [
  ['the push company refuses', { refuse: true }, [200, { ok: true, isNew: true, took: true, lastAt: NOW.getTime() }]],
  ['the first alert did not go', {}, [200, { ok: true, isNew: true, took: false, lastAt: null }]],
  ['our server does not answer', {}, [503, { error: 'NOT_SET_UP' }]],
]) {
  test(`R-1238: ${what}: the card says that alerts work only while HQ is open`, async ({ page }) => {
    await fixClock(page, NOW);
    await alertsBrowser(page, 'granted', setup);
    await serve(page, WEB, undefined, () => answer);
    await page.goto(`${HQ}/#needs`);
    await expect(alertsCard(page)).toContainText('Alerts work on this device only while HQ is open. The set-up did not finish: the browser or our server did not answer. Tap "Try again".');
    if (!setup.refuse) return;
    await shot(page, 'r1238-4-only-open');
    await page.evaluate(() => { window.__allowNow = true; });
    await alertsCard(page).getByRole('button', { name: 'Try again' }).click();
    await expect(alertsCard(page)).toContainText('Alerts are on for this device, even when HQ is closed.');
    await expect(alertsCard(page).getByRole('button', { name: 'Try again' })).toHaveCount(0);
  });
}

test('R-1243: a browser that can never show alerts for a closed HQ says so, with no "Try again"', async ({ page }) => {
  await fixClock(page, NOW);
  await alertsBrowser(page, 'granted');
  await page.addInitScript(() => { void navigator.serviceWorker.ready.then((reg) => { delete reg.pushManager; }); });
  const saved = [];
  await serve(page, WEB, undefined, (b) => [200, { ok: true, isNew: saved.push(b) === 1, took: true, lastAt: NOW.getTime() }]);
  await page.goto(`${HQ}/#needs`);
  await expect(alertsCard(page)).toContainText('Alerts work on this device only while HQ is open. This browser cannot show them when HQ is closed.');
  await expect(alertsCard(page).getByRole('button', { name: 'Try again' })).toHaveCount(0);
  expect(saved).toEqual([]);
});

test('R-1238: alerts blocked in the browser: how to allow them, and nothing is sent', async ({ page }) => {
  await fixClock(page, NOW);
  await alertsBrowser(page, 'denied');
  const saved = [];
  await serve(page, WEB, undefined, (b) => [200, { ok: true, isNew: saved.push(b) === 1, took: true, lastAt: NOW.getTime() }]);
  await page.goto(`${HQ}/#needs`);
  await expect(alertsCard(page)).toContainText('Alerts are blocked in this browser. To get them, tap the icon to the left of the web address, open the permissions, and allow notifications. In the installed app, allow them in the settings of your phone or computer. Then open HQ again.');
  expect(saved).toEqual([]);
  await shot(page, 'r1238-5-blocked');
});

// ------------------------------------------------------------------ R-1245: alerts through the MettleUp app

/** HQ's server for the phone app: `now` is the state, `rows` the messages, `sent` what Google says to a test. */
function appServer({ now = { state: 'none' }, rows = [], sent = 'sent', yes = null, test: tested = null } = {}) {
  const w = { now, rows, sent, asked: [] };
  w.answer = (path, body) => {
    if (!body) return w.now === null ? [503, { error: 'NOT_SET_UP' }] : [200, w.now];
    w.asked.push(path === '/api/alarm-test' ? { test: body.endpoint } : body);
    if (path === '/api/alarm-test') return [200, tested];
    if (body.what === 'list') return [200, { rows: w.rows }];
    if (body.what === 'test') return [200, { sent: w.sent }];
    if (body.what === 'yes') return yes ?? [200, { state: 'on', lastAt: NOW.getTime() }];
    return [200, { state: 'none' }];
  };
  return w;
}
const MINE = { id: 7, at: '2026-12-10T04:58:30.000Z', words: 'HQ', canPush: true };
const THEIRS = { id: 6, at: '2026-12-10T04:54:00.000Z', words: 'My plan shows the wrong end date. I paid at the desk on Monday, and the app still says that it ends…', canPush: true };
const openCard = async (page, server, alarmPhone = () => [200, { ok: true, isNew: false, took: true, lastAt: NOW.getTime() }]) => {
  await fixClock(page, NOW);
  await alertsBrowser(page, 'granted');
  await serve(page, WEB, undefined, alarmPhone, server.answer);
  await page.goto(`${HQ}/#needs`);
  return alertsCard(page);
};
/** No text and no button of the card leaves the screen at 360 wide. */
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing is wider than the phone').toBe(true);

for (const scheme of ['light', 'dark']) {
  test(`R-1245 (${scheme}): he adds his phone: a message, the test, his yes; then a test of all ways, and off again`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const server = appServer({ test: { browsers: { asked: 2, took: 2 }, app: { asked: 1, took: 1 }, here: true } });
    const card = await openCard(page, server);
    page.on('dialog', (d) => d.accept());
    await expect(card).toContainText('HQ can alert your phone through the MettleUp app. This way does not need Chrome.');
    await shot(page, `r1245-1-none-${scheme}`);

    await card.getByRole('button', { name: 'Add my phone' }).click();
    await expect(card).toContainText('On your phone, open MettleUp. Go to Profile > Settings > Help and feedback. Send any message, for example: HQ.');
    await shot(page, `r1245-2-send-${scheme}`);
    await card.getByRole('button', { name: 'I sent it' }).click();
    await expect(card).toContainText('No message came in the last 10 minutes. Wait a few seconds, then look again.');
    await shot(page, `r1245-3-nothing-${scheme}`);

    server.rows = [MINE, THEIRS];
    await card.getByRole('button', { name: 'Look again' }).click();
    await expect(card).toContainText('Which message is yours?');
    await expect(card.getByRole('heading', { name: 'Your phone, through the MettleUp app' }), 'the keyboard stays in the card').toBeFocused();
    await expect(card.getByRole('button', { name: 'This is my phone' })).toHaveCount(2);
    // The look for news each minute draws the page again: the question stays open.
    await runClock(page, 61_000);
    await expect(card).toContainText('Which message is yours?');
    await fits(page);
    await shot(page, `r1245-4-pick-${scheme}`);

    await card.getByRole('button', { name: 'This is my phone' }).first().click();
    await expect(card).toContainText('The test alert went out. Did your phone show it?');
    await shot(page, `r1245-5-showed-${scheme}`);
    await card.getByRole('button', { name: 'Yes, it showed' }).click();
    await expect(card).toContainText('This phone gets the alerts of HQ. The last one went out on 10 Dec 2026, 10:30.');
    await expect(card.getByRole('button', { name: 'Add my phone' })).toHaveCount(0);
    expect(server.asked).toEqual([{ what: 'list' }, { what: 'list' }, { what: 'test', id: 7 }, { what: 'yes', id: 7 }]);

    await card.getByRole('button', { name: 'Send me a test' }).click();
    await expect(card).toContainText('The test went out to your phone app and to 2 of 2 browsers. If a device shows nothing, look at its notification settings.');
    expect(server.asked.at(-1)).toEqual({ test: ADDRESS });
    await expect(card).not.toContainText(/rang/i);
    await fits(page);
    await shot(page, `r1245-6-on-${scheme}`);

    await card.getByRole('button', { name: 'Take this phone off' }).click();
    await see(card.getByRole('button', { name: 'Add my phone' }));
    expect(server.asked.at(-1)).toEqual({ what: 'off' });
  });
}

test('R-1245: the test did not show: nothing is saved, the phone setting is named, and the test can go again', async ({ page }) => {
  const server = appServer({ rows: [MINE] });
  const card = await openCard(page, server);
  page.on('dialog', (d) => d.accept());
  for (const name of ['Add my phone', 'I sent it', 'This is my phone', 'No, nothing came']) await card.getByRole('button', { name }).click();
  await expect(card).toContainText('Your phone is not added yet. On your phone, open Settings > Apps > MettleUp > Notifications, and turn on "Messages from your gym".');
  expect(server.asked.some((a) => a.what === 'yes')).toBe(false);
  await shot(page, 'r1245-7-not-shown');
  await card.getByRole('button', { name: 'Send the test again' }).click();
  await expect(card).toContainText('Did your phone show it?');
});

for (const [what, row, sent, words, button] of [
  ['the phone sent no address', { ...MINE, canPush: false }, 'sent', 'This phone sent no address for alerts. It must be an Android phone that is in a gym, with "Messages from your gym" on.', 'Look again'],
  ['the phone cannot be reached', MINE, 'dead', 'This phone cannot be reached. Open MettleUp on it, then send a new message.', 'Look again'],
  ['Google does not take the test', MINE, 'retry', 'The test did not go out. Try again in a minute.', 'Send the test again'],
]) {
  test(`R-1245: ${what}: the card says so and does not ask if it showed`, async ({ page }) => {
    const server = appServer({ rows: [row], sent });
    const card = await openCard(page, server);
    page.on('dialog', (d) => d.accept());
    for (const name of ['Add my phone', 'I sent it', 'This is my phone']) await card.getByRole('button', { name }).click();
    await expect(card).toContainText(words);
    await see(card.getByRole('button', { name: button }));
    await expect(card).not.toContainText('Did your phone show it?');
    if (!row.canPush) {
      expect(server.asked, 'no test to a phone without an address').toEqual([{ what: 'list' }]);
      await shot(page, 'r1245-8-no-address');
    }
    await card.getByRole('button', { name: 'Cancel' }).click();
    await see(card.getByRole('button', { name: 'Add my phone' }));
  });
}

test('R-1245: the message is gone at his yes: he sends a new one', async ({ page }) => {
  const card = await openCard(page, appServer({ rows: [MINE], yes: [404, { error: 'GONE' }] }));
  page.on('dialog', (d) => d.accept());
  for (const name of ['Add my phone', 'I sent it', 'This is my phone', 'Yes, it showed']) await card.getByRole('button', { name }).click();
  await expect(card).toContainText('This message is too old, or it is not there any more. Send a new message.');
});

test('R-1245: the app was deleted, and nobody knows if this browser is reached: the card says both, and a test clears it', async ({ page }) => {
  const server = appServer({ now: { state: 'dead' }, test: { browsers: { asked: 1, took: 1 }, app: { asked: 0, took: 0, outcome: 'dead' }, here: true } });
  const card = await openCard(page, server, () => [200, { ok: true, isNew: false, took: true, lastAt: null }]);
  await expect(card).toContainText('This phone is not reached any more. MettleUp was deleted there, or the phone is new.');
  await expect(card).toContainText('HQ does not know if alerts still reach this device. Tap "Send me a test" below.');
  await expect(card).not.toContainText('Alerts are on');
  await shot(page, 'r1245-9-not-reached');
  await card.getByRole('button', { name: 'Send me a test' }).click();
  await expect(card).toContainText('The test went out to 1 of 1 browser.');
  await expect(card).toContainText('Alerts are on for this device, even when HQ is closed.');
  await expect(card).toContainText('This phone is not reached any more.');
});

test('R-1245: the test did not go out to this browser: the card does not say "Alerts are on" any more', async ({ page }) => {
  const server = appServer({ now: { state: 'on', lastAt: NOW.getTime() }, test: { browsers: { asked: 0, took: 0 }, app: { asked: 1, took: 1 }, here: false } });
  const card = await openCard(page, server);
  await expect(card).toContainText('Alerts are on for this device');
  await card.getByRole('button', { name: 'Send me a test' }).click();
  await expect(card).toContainText('The test went out to your phone app.');
  await expect(card).not.toContainText('Alerts are on for this device');
  await see(card.getByRole('button', { name: 'Try again' }));
});

test('R-1245: his "Yes" was saved but the answer was lost: the second tap shows that the phone is on', async ({ page }) => {
  const server = appServer({ rows: [MINE], yes: [404, { error: 'GONE' }] });
  const card = await openCard(page, server);
  page.on('dialog', (d) => d.accept());
  for (const name of ['Add my phone', 'I sent it', 'This is my phone']) await card.getByRole('button', { name }).click();
  await expect(card).toContainText('Did your phone show it?');
  server.now = { state: 'on', lastAt: NOW.getTime() };
  await card.getByRole('button', { name: 'Yes, it showed' }).click();
  await expect(card).toContainText('This phone gets the alerts of HQ.');
});

test('R-1245: the server does not answer about the phone: the card says so, and "Try again" reads it', async ({ page }) => {
  const server = appServer({ now: null });
  const card = await openCard(page, server);
  await expect(card).toContainText('HQ cannot read this right now. Try again in a minute.');
  server.now = { state: 'on', lastAt: NOW.getTime() - 60_000 };
  await card.getByRole('button', { name: 'Try again' }).click();
  await expect(card).toContainText('This phone gets the alerts of HQ. The last one went out on 10 Dec 2026, 10:29.');
});

test('R-1245: a browser with a new address tells HQ its old one', async ({ page }) => {
  const saved = [];
  await page.addInitScript(() => { window.__oldAddress = 'https://fcm.googleapis.com/fcm/send/old'; });
  await openCard(page, appServer(), (b) => [200, { ok: true, isNew: saved.push(b) === 1, took: true, lastAt: NOW.getTime() }]);
  await expect.poll(() => saved[0]?.was).toBe('https://fcm.googleapis.com/fcm/send/old');
});

test('R-1238: our website is down: a red line on every page and in Needs you, and an open HQ shows the alert', async ({ page }) => {
  await fixClock(page, NOW);
  await alertsBrowser(page, 'granted');
  await serve(page, WEB, undefined, () => [200, { ok: true, isNew: false, took: true, lastAt: NOW.getTime() }]);
  let outage;
  await page.route(`${HQ}/api/needs`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...NEEDS, outage }) }));
  await page.goto(`${HQ}/#system`);
  await see(page.getByRole('heading', { name: 'System', exact: true }));
  outage = { keys: ['site', 'panel'], names: 'the website and the gym panel', since: '2026-12-10T04:10:00.000Z' };
  await runClock(page, 61_000);
  const words = /MettleUp is down since .*: the website and the gym panel\. Members or gyms may not be able to use it now\./;
  await see(page.getByText(words));
  await expect.poll(() => page.evaluate(() => window.__shownByWorker.map(([title, , ...rest]) => [title, ...rest]))).toEqual([['MettleUp HQ: needs you', 'hq-needs', true, '#needs']]);
  expect(await page.evaluate(() => window.__shownByPage)).toEqual([]);
  await page.goto(`${HQ}/#needs`);
  await expect(page.locator('.needs-line.outage')).toHaveText(words);
  await expect(page.getByText('All clear')).toHaveCount(0);
  await shot(page, 'r1238-6-down');
});

test('R-1238: a tap on an alert opens Needs you in the open HQ, but words that are half typed stay', async ({ page }) => {
  await fixClock(page, NOW);
  await alertsBrowser(page, 'granted');
  await serve(page, WEB, undefined, () => [200, { ok: true, isNew: false, took: true, lastAt: NOW.getTime() }]);
  await page.goto(`${HQ}/#system`);
  await see(page.getByRole('heading', { name: 'System', exact: true }));
  const tap = () => page.evaluate(() => navigator.serviceWorker.dispatchEvent(Object.assign(new Event('message'), { data: { open: '#needs' } })));
  await page.evaluate(() => {
    const box = document.createElement('textarea');
    box.value = 'Hello, your plan';
    document.querySelector('main').append(box);
  });
  await tap();
  await expect(page).toHaveURL(`${HQ}/#system`);
  await page.evaluate(() => document.querySelector('main textarea').remove());
  await tap();
  await expect(page).toHaveURL(`${HQ}/#needs`);
});

test('R-1238: the normal "Sign out" ends the alerts of this device', async ({ page }) => {
  await fixClock(page, NOW);
  await alertsBrowser(page, 'granted');
  await serve(page, WEB, undefined, () => [200, { ok: true, isNew: false, took: true, lastAt: NOW.getTime() }]);
  await page.route(`${HQ}/auth/logout`, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>signed out</p>' }));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${HQ}/#system`);
  await see(page.getByRole('heading', { name: 'System', exact: true }));
  await page.getByRole('link', { name: 'Sign out', exact: true }).click();
  await page.waitForURL(`${HQ}/auth/logout`);
  expect(await page.evaluate(() => window.__ended())).toBe('yes');
});
