// R-687 (F232, owner find 18 Nov 2026): "the history cards under Notifications cannot be tapped any more" - they used
// to open. A History card must always open something the person can see:
//  1. Phone 390: a finished online join opens Enquiries and a finished check-in number opens Members (Today lists only
//     what still waits, so Today would show nothing); a payment and an app join older than 7 days open their pages.
//  2. Phone 390: a card whose page is already open closes the panel and brings that page back to its top (navigate()
//     alone does nothing when the address is already that page).
//  3. Phone 390 with the AI Assistant on: its button is gone while the bell is open (it lay over the panel's lower
//     right and took the tap), and back once the bell closes.
//  4. A computer: the same History taps.
// The server's answers follow supabase/migrations/0098_alerts_done_and_read.sql (support.mjs installAlertInbox).
// Pictures go to e2e/.results/uat (CI: "dashboard-uat-pictures"), named bell-history-*.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NoSuchFunction, installAlertInbox, openApp, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${name}.png` });
}

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);
const hash = (page) => page.evaluate(() => window.location.hash);
const bellOf = (page) => page.getByRole('button', { name: /^Notifications/ });
const panelOf = (page) => page.getByRole('dialog', { name: 'Notifications' });
const historyOf = (page) => panelOf(page).getByRole('button', { name: /^History/ });
const fabOf = (page) => page.locator('[data-assistant-fab]');

/** Everything here is in History: two finished requests whose page was Today, and two older-than-7-days news lines. */
function historyItems(t) {
  return [
    { id: 'j1', kind: 'online_join', ref: 'e1', line: 'Kiran asked to join your gym online (Monthly, from 30 Nov). Make them a member on Today.', route: '/', at: t - 3 * 60 * MIN, handledAt: t - 2 * 60 * MIN, handledBy: 'Owner' },
    { id: 'p1', kind: 'phone_link', ref: 'l1', line: 'Meena typed their number at the check-in poster. Confirm it on Today.', route: '/', at: t - 5 * 60 * MIN, handledAt: t - 4 * 60 * MIN, handledBy: 'Owner' },
    { id: 'm1', kind: 'paid_online', line: 'Neha paid online for Monthly. See it on Money.', route: '/money', at: t - 8 * DAY },
    { id: 'v1', kind: 'member_joined', line: 'Vikram joined your gym in the MettleUp app. See them in Members using the app.', route: '/members/app', at: t - 9 * DAY },
  ];
}

async function gymWithHistory(page) {
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  await startOnlineGym(page);
  const t = await page.evaluate(() => Date.now());
  box.list.push(...historyItems(t));
  await page.reload();
  return { server, box };
}

/** Open the bell and unfold History; returns its cards. `press`: tap on a phone, click on a computer. */
async function openHistory(page, press) {
  await press(bellOf(page));
  await expect(panelOf(page)).toBeVisible();
  await press(historyOf(page));
  await expect(historyOf(page)).toHaveAttribute('aria-expanded', 'true');
  const cards = panelOf(page).getByTestId('bell-history-list').locator('li');
  await expect(cards).toHaveCount(4, { timeout: 15_000 });
  return cards;
}

const tap = (l) => l.tap();
const click = (l) => l.click();

async function everyCardOpens(page, press, size) {
  const cases = [
    ['Kiran', '#/enquiries'],
    ['Meena', '#/members'],
    ['Neha', '#/money'],
    ['Vikram', '#/members/app'],
  ];
  for (const [who, where] of cases) {
    await go(page, '/');
    await expect.poll(() => hash(page)).toBe('#/');
    const cards = await openHistory(page, press);
    const card = cards.filter({ hasText: who });
    await expect(card).toHaveCount(1);
    if (who === 'Kiran') await shot(page, `bell-history-1-${size}-open`);
    await press(card.getByRole('button'));
    await expect.poll(() => hash(page), { message: `${who}'s History card opens ${where}` }).toBe(where);
    await expect(panelOf(page)).toHaveCount(0);
  }
  await shot(page, `bell-history-2-${size}-opened`);
}

test('Phone: every History card opens a page that shows it', async ({ page }) => {
  await gymWithHistory(page);
  await expect(bellOf(page)).toBeVisible({ timeout: 15_000 });
  await everyCardOpens(page, tap, 'phone');
});

test('Phone: a History card for the page already open brings that page back to its top', async ({ page }) => {
  await gymWithHistory(page);
  await page.setViewportSize({ width: 390, height: 520 });
  await go(page, '/money');
  await expect.poll(() => hash(page)).toBe('#/money');
  // A long page, scrolled well down (the bell stays in the header).
  await page.evaluate(() => {
    const pad = document.createElement('div');
    pad.setAttribute('data-test-pad', '');
    pad.style.height = '3000px';
    document.querySelector('main')?.append(pad);
    window.scrollTo(0, 1200);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(600);
  const cards = await openHistory(page, tap);
  await cards.filter({ hasText: 'Neha' }).getByRole('button').tap();
  await expect(panelOf(page)).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe('#/money');
  await expect.poll(() => page.evaluate(() => window.scrollY), { message: 'the page goes back to its top' }).toBeLessThan(5);
  await page.evaluate(() => document.querySelector('[data-test-pad]')?.remove());
});

// The AI Assistant (0071) on the pretend server: only what its button needs.
const AI_FNS = ['owner_ai_wallet', 'owner_ai_task_save', 'owner_ai_spend', 'owner_ai_refund', 'owner_ai_tasks', 'owner_ai_status'];
function installAi(server) {
  const ai = { on: false };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!AI_FNS.includes(fn)) return base(fn, args);
    server.calls.push(fn);
    server.log.push({ fn, args });
    if (!ai.on) throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    server.anyone(args.p_key);
    if (fn === 'owner_ai_wallet') {
      return {
        ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5,
        packs: [{ credits: 50, inr: 149 }, { credits: 150, inr: 399, popular: true }, { credits: 500, inr: 999 }], recent: [],
      };
    }
    if (fn === 'owner_ai_tasks') return { ok: true, tasks: [] };
    return { ok: true, paid: true, trial: false };
  };
  return ai;
}

test('Phone with the AI Assistant on: its button never lies over the open bell', async ({ page }) => {
  const server = await openApp(page);
  const box = installAlertInbox(server);
  const ai = installAi(server);
  box.on = true;
  ai.on = true;
  await startOnlineGym(page);
  const t = await page.evaluate(() => Date.now());
  box.list.push(...historyItems(t));
  await page.reload();
  await go(page, '/');
  const fab = fabOf(page);
  await expect(fab).toBeVisible({ timeout: 15_000 });
  await openHistory(page, tap);
  await expect(fab, 'the Assistant button is gone while the bell is open').toHaveCount(0);
  await shot(page, 'bell-history-3-phone-assistant-on');
  // Every History card can be reached and tapped: none lies under anything else.
  const cards = panelOf(page).getByTestId('bell-history-list').locator('li');
  for (let i = 0; i < 4; i += 1) {
    const btn = cards.nth(i).getByRole('button');
    await btn.scrollIntoViewIfNeeded();
    const b = await btn.boundingBox();
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-history-card]')?.getAttribute('data-history-card') ?? null, [b.x + b.width - 24, b.y + b.height / 2]);
    expect(hit, `History card ${i + 1}'s right side is the card itself`).not.toBeNull();
  }
  // Closed: the button is back.
  await bellOf(page).tap();
  await expect(panelOf(page)).toHaveCount(0);
  await expect(fab).toBeVisible();
});

test('A computer: every History card opens a page that shows it', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, hasTouch: true, isMobile: false, deviceScaleFactor: 1, locale: 'en-IN', timezoneId: 'Asia/Kolkata', baseURL: test.info().project.use.baseURL });
  const page = await context.newPage();
  await gymWithHistory(page);
  await expect(bellOf(page)).toBeVisible({ timeout: 15_000 });
  await everyCardOpens(page, click, 'computer');
  await context.close();
});
