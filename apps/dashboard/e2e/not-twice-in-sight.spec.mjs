// R-1392 (openspec not-twice-in-sight): the desk reads that the member's app sends the same message too; an error that
// comes in a sheet is in view; a question goes along to Help and feedback; HQ makes a sound only where alerts are on.
// The gym's server is the fake one (support.mjs); the AI answers and HQ's answers are page routes. Nothing real is reached.
// Pictures go to e2e/.results/uat/r1392-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { NOW, TODAY, addPlan, expectFitsPhone, fixClock, openApp, runClock, see, sheet, startDemo, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'light', width: 1280, height: 900 },
];
const main = (page) => page.getByRole('main');
const go = (page, path) => page.evaluate((p) => void (window.location.hash = p), path);

async function shot(page, look, name, at) {
  if (at) await see(at);
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1392-${look.size}-${name}.png`, animations: 'disabled' });
}

/** The page at `path`, loaded new, in this size and these colours. */
async function fresh(page, look, path) {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate(
    ([mode, hash]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      window.location.hash = hash;
    },
    [look.theme, path],
  );
  await page.reload();
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

/** An online gym with one plan, "Gold" at ₹1,000. Made on a phone. */
async function gym(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Gold', price: '1000' });
  await expect.poll(() => server.rows('plan').length, { timeout: 15_000 }).toBe(1);
  return server;
}

/** A record that is on the gym server already (the page reads it at its next load). */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { gymId: server.gym.gymId, ...d, id } });
}

function putMember(server, id, fullName, phone, endsOn, priceP = 100_000) {
  const at = NOW.getTime() - 3_600_000;
  put(server, 'member', id, {
    fullName, phone, email: null, gender: null, dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: '2026-09-01',
    photoUri: null, notes: null, batch: null, archived: false, appUserId: null, createdAt: at, updatedAt: at,
  });
  const plan = server.rows('plan')[0];
  put(server, 'membership', `ms-${id}`, {
    memberId: id, planId: plan.id, planName: 'Gold', priceP, joiningFeeP: 0, listPriceP: priceP, startsOn: '2026-09-21', endsOn,
    cancelled: false, notes: null, soldBy: null, createdAt: Date.parse('2026-09-21T10:00:00+05:30'), updatedAt: at,
  });
}

const inTheApp = (member_id, name, phone, last_seen = '2026-10-16T10:00:00Z') => ({ member_id, name, phone, joined_at: '2026-09-22T10:00:00Z', last_seen, orders: 0, spent_p: 0 });
const RULES = { plan_ends_soon: { on: true, days: [3, 1] }, plan_ends_today: { on: true }, plan_ended: { on: true, days: [7, 1] }, birthday: { on: true } };
const APP_TOO = 'Their MettleUp app sends them this too, if its notifications are on.';

/** Nobody owes money, so the first message is about the plan. Asha uses the app and her plan ends in 3 days. Ravi's ends then too, with no app. Dev has the app, not opened for 9 days. */
async function threeMembers(page) {
  const server = await gym(page);
  putMember(server, 'mem-asha', 'Asha Verma', '+919829011001', '2026-10-20', 0);
  putMember(server, 'mem-ravi', 'Ravi Kumar', '+919829011002', '2026-10-20', 0);
  putMember(server, 'mem-dev', 'Dev Mehta', '+919829011003', '2026-10-20', 0);
  server.appMembers = [inTheApp('app-1', 'Asha Verma', '+919829011001'), inTheApp('app-3', 'Dev Mehta', '+919829011003', '2026-10-08T10:00:00Z')];
  server.reminderServer = true;
  server.autoReminders = { settings: RULES, updatedAt: NOW.toISOString(), updatedByName: 'Owner' };
  return server;
}

/** The whole box of `locator` is inside the window. */
const inView = (locator) => expect.poll(() => locator.evaluate((e) => {
  const r = e.getBoundingClientRect();
  return r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight;
}), { timeout: 5_000 }).toBe(true);

for (const look of LOOKS) {
  test(`R-1392 ${look.size}: the desk reads that the member's app sends this message too`, async ({ page }) => {
    const server = await threeMembers(page);
    await fresh(page, look, '/');
    const too = main(page).getByTestId('nudge-app-sends');
    await expect(too).toHaveText('1 of them also gets a reminder from the MettleUp app, if its notifications are on.', { timeout: 15_000 });
    await too.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await shot(page, look, '1-today', too);

    // Her page: the tag by the server's own match, and the line in the box. Another message: no line.
    await go(page, '/members/mem-asha');
    await see(main(page).getByText('Using the app', { exact: true }), { timeout: 15_000 });
    await see(main(page).getByTestId('share-app-link'));
    await main(page).getByRole('button', { name: 'WhatsApp', exact: true }).click();
    const hers = sheet(page, 'WhatsApp Asha Verma');
    await expect(hers.getByTestId('app-sends-too')).toHaveText(APP_TOO);
    await see(hers.getByText(APP_TOO, { exact: true }));
    await shot(page, look, '2-whatsapp-app-too', hers.getByRole('link', { name: 'Send on WhatsApp' }));
    await hers.getByRole('button', { name: /^Welcome/ }).click();
    await expect(hers.getByText(APP_TOO, { exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    if (await page.getByTestId('form-close-yes').isVisible()) await page.getByTestId('form-close-yes').click();

    // No app, and an app that was not opened for 9 days: no line.
    for (const [id, name] of [['mem-ravi', 'Ravi Kumar'], ['mem-dev', 'Dev Mehta']]) {
      await go(page, `/members/${id}`);
      await see(main(page).getByRole('heading', { name, exact: true }), { timeout: 15_000 });
      await expect(main(page).getByText('Using the app', { exact: true })).toHaveCount(id === 'mem-dev' ? 1 : 0);
      await main(page).getByRole('button', { name: 'WhatsApp', exact: true }).click();
      const box = sheet(page, `WhatsApp ${name}`);
      await see(box.getByRole('link', { name: 'Send on WhatsApp' }));
      await expect(box.getByText(APP_TOO, { exact: true })).toHaveCount(0);
      await page.keyboard.press('Escape');
    }

    // "Remind them", one by one: only at her name.
    await go(page, '/messages/ending');
    const all = page.getByRole('button', { name: 'WhatsApp one by one (3)' });
    await see(all, { timeout: 15_000 });
    await all.click();
    const list = sheet(page, 'WhatsApp one by one');
    await see(list.getByRole('link', { name: 'Open WhatsApp for Asha Verma' }));
    await see(list.getByText(APP_TOO, { exact: true }));
    await shot(page, look, '3-one-by-one');
    await list.getByRole('button', { name: 'Skip Asha Verma', exact: true }).click();
    await see(list.getByRole('link', { name: 'Open WhatsApp for Dev Mehta' }));
    await expect(list.getByText(APP_TOO, { exact: true })).toHaveCount(0);

    // The owner switches the two reminders off: no line anywhere.
    server.autoReminders = { settings: { ...RULES, plan_ends_soon: { on: false, days: [3, 1] }, plan_ends_today: { on: false } }, updatedAt: NOW.toISOString(), updatedByName: 'Owner' };
    await fresh(page, look, '/');
    await see(main(page).getByRole('button', { name: 'Remind them' }), { timeout: 15_000 });
    await expect.poll(() => server.log.filter((c) => c.fn === 'owner_auto_reminders').length, { timeout: 15_000 }).toBeGreaterThan(1);
    await page.waitForTimeout(500);
    await expect(too).toHaveCount(0);
  });

  test(`R-1392 ${look.size}: a refused save is seen where it is wrong`, async ({ page }) => {
    const server = await gym(page);
    putMember(server, 'mem-asha', 'Asha Verma', '+919829011001', '2026-10-31');
    await fresh(page, look, '/members/mem-asha');

    // Collect: the words stand at the box, and the box is in view. The next letter takes them away.
    await main(page).getByRole('button', { name: 'Collect payment', exact: true }).click();
    const collect = page.getByRole('dialog').filter({ has: page.getByLabel('Amount received') });
    const amount = collect.getByLabel('Amount received');
    await see(amount);
    await amount.fill('5000');
    await collect.getByRole('button', { name: 'Save payment' }).click();
    const words = collect.getByText('That is more than the ₹1,000 due on this membership.', { exact: true });
    await see(words);
    await expect(words).toHaveCount(1);
    await expect(amount).toBeFocused();
    await inView(words);
    await shot(page, look, '4-collect-wrong-amount', words);
    await amount.fill('400');
    await expect(words).toHaveCount(0);
    await collect.getByRole('button', { name: 'Save payment' }).click();
    await expect.poll(() => server.rows('payment').length, { timeout: 15_000 }).toBe(1);

    // The pass company is missing: the chips come into view, with the words.
    await fresh(page, look, '/members/mem-asha');
    await main(page).getByRole('button', { name: 'Edit', exact: true }).click();
    const edit = sheet(page, 'Edit member');
    await edit.getByRole('checkbox', { name: 'Comes with a pass (FITPASS, cultpass and others)' }).check();
    await edit.getByRole('button', { name: 'Save changes', exact: true }).click();
    const chips = edit.getByTestId('pass-company-chips');
    await expect(chips).toHaveAttribute('aria-invalid', 'true');
    await inView(chips);
    await shot(page, look, '5-pass-company', edit.getByText('Pick or type the pass company.', { exact: true }));
    await page.keyboard.press('Escape');
    if (await page.getByTestId('form-close-yes').isVisible()) await page.getByTestId('form-close-yes').click();
    await expect(edit).toHaveCount(0);

    // The receipt: the box says how long the reason must be.
    await main(page).getByRole('button', { name: 'Cancel receipt', exact: true }).click();
    const cancel = sheet(page, 'Cancel this receipt?');
    await see(cancel.getByText('Write at least 3 letters. It is saved with the receipt, so it is clear months later.', { exact: true }));
    await shot(page, look, '6-cancel-receipt');
  });

  test(`R-1392 ${look.size}: a question goes along to Help and feedback, and the e-mail address stands there`, async ({ page }) => {
    const server = await gym(page);
    const base = server.answer.bind(server);
    server.answer = (fn, args) => (fn === 'owner_ai_wallet' ? { ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5, packs: [], recent: [] } : base(fn, args));
    let limit = false;
    let away = false;
    let asked = 0;
    const json = (status, body) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/assist', (route) => (asked += 1, route.fulfill(away ? json(503, { reason: 'busy', error: 'The words of the server.' }) : limit ? json(429, { reason: 'limit', error: "You have used today's free questions. Your credits are safe. Ask again tomorrow.", perDay: 40 }) : json(200, { actions: [{ tool: 'how_to', input: { question: 'How do I add a branch?' } }], note: '', left: 40, masked: 0 }))));
    // Today first: an address opened before the first answer about the credits goes back to Today.
    await fresh(page, look, '/');
    await go(page, '/assistant');
    await see(main(page).getByRole('heading', { level: 1, name: 'AI Assistant' }), { timeout: 15_000 });
    const ask = () => main(page).getByLabel('Ask or give a task', { exact: true });
    await see(ask(), { timeout: 15_000 });
    await ask().fill('How do I add a branch?');
    await main(page).getByRole('button', { name: 'Ask the AI Assistant' }).click();
    await main(page).getByTestId('assistant-ask-help').click();
    const box = main(page).getByLabel('Your message', { exact: true });
    await expect(box).toHaveValue('How do I add a branch?', { timeout: 15_000 });
    const mail = main(page).getByText('Need help? Email MettleUp at');
    await see(mail.first());
    await shot(page, look, '7-help-with-question', box);
    // Once only: the page opened again starts empty.
    await go(page, '/');
    await see(page.getByRole('heading', { level: 1, name: 'Today', exact: true }));
    await go(page, '/feedback');
    await expect(box).toHaveValue('', { timeout: 15_000 });

    // R-1418: a short fault on our side. It says "try again", his words stay in the box, and the assistant is still there.
    away = true;
    await go(page, '/assistant');
    await ask().fill('Who joined this week?');
    await main(page).getByRole('button', { name: 'Ask the AI Assistant' }).click();
    const fault = main(page).getByText('Something went wrong on our side. Please try again in a minute.', { exact: true });
    await see(fault.last(), { timeout: 15_000 });
    await expect(ask()).toHaveValue('Who joined this week?');
    await see(main(page).getByRole('heading', { level: 1, name: 'AI Assistant' }));
    await expect(main(page).getByRole('button', { name: 'Ask the AI Assistant' })).toBeEnabled();
    away = false;

    // The free questions of the day are used up: a whole line says so, the box is locked, and nobody is asked.
    limit = true;
    await ask().fill('Who are my members?');
    await main(page).getByRole('button', { name: 'Ask the AI Assistant' }).click();
    const full = main(page).getByTestId('assistant-full');
    await expect(full).toHaveText('No more free questions today. Ask again tomorrow.', { timeout: 15_000 });
    await inView(full);
    const before = asked;
    await expect(ask()).toBeDisabled();
    await expect(main(page).getByRole('button', { name: 'Ask the AI Assistant' })).toBeDisabled();
    await ask().evaluate((el) => { el.form.requestSubmit(); return new Promise((done) => { setTimeout(done, 500); }); });
    expect(asked).toBe(before);
    await shot(page, look, '8-no-more-questions', full);
  });

  test(`R-1392 ${look.size}: a request cannot be answered without internet, and "Saved." is true with nobody in the app`, async ({ page, context }) => {
    const server = await gym(page);
    putMember(server, 'mem-asha', 'Asha Verma', '+919829011001', '2026-10-31');
    let wod = { day: TODAY, name: 'Leg day', dayType: 'legs', exercises: [{ name: 'Squat', catalogKey: null, logType: 'weight_reps', sets: 3, repMin: 8, repMax: 10, primary: ['Quads'], restSec: null, note: null }], note: null, byName: null, updatedAt: NOW.getTime() };
    const pause = {
      id: 'req-1', kind: 'freeze', from: '2026-10-20', to: '2026-10-27', planId: null, planName: null, status: 'pending', createdAt: NOW.getTime() - 3_600_000,
      decidedAt: null, rosterId: 'mem-asha', memberName: 'Asha Verma', decidedBy: null, membershipId: null, startsOn: null, endsOn: null,
    };
    const base = server.answer.bind(server);
    const mine = { owner_gym_wods: () => ({ today: TODAY, wods: [wod] }), owner_save_gym_wod: (a) => (wod = { ...a.p_wod, byName: null, updatedAt: NOW.getTime() }), owner_plan_requests: () => [pause] };
    server.answer = (fn, args) => (mine[fn] ? mine[fn](args) : base(fn, args));

    await fresh(page, look, '/workouts');
    const savedWith = async (note) => {
      await main(page).getByRole('button', { name: 'Change the workout for Today', exact: true }).click();
      const form = sheet(page, 'Workout of the day');
      await form.getByLabel('Note for members (optional)').fill(note);
      await form.getByRole('button', { name: 'Save workout', exact: true }).click();
      await expect(form).toBeHidden();
    };
    await see(main(page).getByRole('button', { name: 'Change the workout for Today', exact: true }), { timeout: 15_000 });
    await expect.poll(() => server.log.some((c) => c.fn === 'owner_app_members'), { timeout: 15_000 }).toBe(true);
    await savedWith('Go slow');
    await see(page.getByText('Saved.', { exact: true }));
    server.appMembers = [inTheApp('app-1', 'Asha Verma', '+919829011001')];
    await fresh(page, look, '/workouts');
    server.log.length = 0;
    await expect.poll(async () => main(page).getByRole('button', { name: 'Change the workout for Today', exact: true }).count(), { timeout: 15_000 }).toBe(1);
    await page.waitForTimeout(800);
    await savedWith('Go slower');
    await see(page.getByText('Saved. Members see it now.', { exact: true }));

    await go(page, '/');
    const row = main(page).getByText(/Asha Verma/).first();
    await see(row, { timeout: 15_000 });
    const yes = main(page).getByRole('button', { name: /^Approve/ }).first();
    await see(yes, { timeout: 15_000 });
    await expect(yes).toBeEnabled();
    await context.setOffline(true);
    server.disconnect();
    await expect(yes).toBeDisabled({ timeout: 20_000 });
    await expect(main(page).getByRole('button', { name: /^Decline/ }).first()).toBeDisabled();
    await yes.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await shot(page, look, '9-request-no-internet');
    await context.setOffline(false);
    server.reconnect();
    await expect(yes).toBeEnabled({ timeout: 30_000 }); // still-open: nothing was tapped
  });

  test(`R-1392 ${look.size}: the demo's Help page has the e-mail address`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    await startDemo(page);
    await page.setViewportSize({ width: look.width, height: look.height });
    await go(page, '/feedback');
    await see(main(page).getByRole('link', { name: 'contact@mettleup.fit', exact: true }), { timeout: 15_000 });
    await shot(page, look, '10-demo-help');
  });
}

// ------------------------------------------------------------------ HQ: the sound follows the alerts switch
const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

// kind: 'default' = alerts not turned on; 'granted' = on; 'asleep' = on, but nobody has tapped the page yet
for (const [kind, words] of [
  ['default', 'not turned on: no sound'],
  ['granted', 'on: a sound and a pop-up'],
  ['asleep', 'on, no tap yet: the pop-up comes, and the first tap later does not play the old sound'],
]) {
  test(`R-1392 HQ, alerts ${words}`, async ({ page }) => {
    await fixClock(page, NOW);
    let leads = 0;
    await page.addInitScript((how) => {
      const allowed = how === 'default' ? 'default' : 'granted';
      window.__awake = how !== 'asleep';
      window.__held = [];
      window.__heard = 0;
      window.__shown = [];
      window.Notification = class {
        constructor(title) { window.__shown.push(title); }
        close() {}
        static get permission() { return allowed; }
      };
      const node = { connect: (n) => n, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, frequency: {} };
      window.AudioContext = class {
        constructor() { this.currentTime = 0; this.destination = node; }
        // As a browser: before the first tap the answer waits.
        resume() { return window.__awake ? Promise.resolve() : new Promise((ok) => window.__held.push(ok)); }
        async suspend() {}
        createGain() { return node; }
        createOscillator() { return { ...node, start: () => { window.__heard += 1; }, stop() {} }; }
      };
      Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: undefined });
    }, kind);
    await page.route(`${HQ}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname.startsWith('/api/')) {
        const answer = {
          '/api/me': { email: 'hq@test.example' },
          '/api/needs': { leadsNew: leads, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null },
          '/api/gyms': { gyms: [], groups: [] },
        }[pathname];
        await route.fulfill({ status: answer ? 200 : 404, contentType: 'application/json', body: JSON.stringify(answer ?? { error: 'NOT_FOUND' }) });
        return;
      }
      const file = pathname === '/' ? 'index.html' : pathname.slice(1);
      if (!/^[a-z0-9_-][a-z0-9/_-]*\.[a-z0-9]+$/i.test(file)) {
        await route.fulfill({ status: 404, body: '' });
        return;
      }
      try {
        await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
      } catch {
        await route.fulfill({ status: 404, body: '' });
      }
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${HQ}/#needs`);
    await see(page.getByRole('heading', { name: 'Alerts', exact: true }), { timeout: 15_000 });
    const comes = async (n) => {
      leads = n;
      await expect(async () => {
        await runClock(page, 61_000);
        await expect(page).toHaveTitle(new RegExp(`\\(${n}\\)`), { timeout: 2_000 });
      }).toPass({ timeout: 30_000 });
    };
    const got = () => page.evaluate(() => [window.__heard, window.__shown.length]);
    await comes(1);
    await expect.poll(got).toEqual({ default: [0, 0], granted: [1, 1], asleep: [0, 1] }[kind]);
    if (kind !== 'asleep') return;
    // 10 seconds later the person taps. The sound of before does not play; the next new thing rings as always.
    await runClock(page, 10_000);
    await page.evaluate(() => {
      window.__awake = true;
      for (const ok of window.__held.splice(0)) ok();
    });
    await page.getByRole('heading', { name: 'Alerts', exact: true }).click();
    await comes(2);
    await expect.poll(got).toEqual([1, 2]);
  });
}
