// R-540 (owner, 14 Nov 2026): "ensure that the demo gym has enough data so all the functionalities can be shown in all
// its glory. So if I do go to a gym to give them a demo, I can show them how everything works."
// UAT of app.mettleup.fit/demo, the sales demo: the sample gym (src/crm/demo/showcase.ts) and its pretend gym server
// in the page (src/crm/demo/demoServer.ts). Every main screen is opened like a visitor would, on a phone (375 x 812)
// and on a computer (1280 x 800), as the owner and (/demo?as=desk) as the front desk. Pictures go to
// e2e/.results/uat (CI uploads them as "dashboard-uat-pictures"). For each screen:
//   - it shows the sample gym's rows, never "This works in your own gym" (except the pages that still need a real gym);
//   - R-1400: the bell has the gym's open jobs, one less for each job that is done, and no MettleUp news;
//   - the page throws nothing, fits the phone, and NOTHING goes to the gym server or the Worker's API.
// The demo uses the browser's real date: everything in it is made relative to the day it opens.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { expectFitsPhone, sheet } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage });
}

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

/** Every request that would leave the page for the gym server or the Worker's API. */
function watch(page) {
  const calls = [];
  const errors = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/^\/(sb|api)\//.test(u.pathname) || /supabase\.co$/.test(u.hostname)) calls.push(`${r.method()} ${r.url()}`);
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return { calls, errors };
}

/** R-1395: each WhatsApp address opens with the text only: no receiver, a text, and no phone number of a member in it. */
function onlyTexts(addresses) {
  for (const address of addresses) {
    const u = new URL(address);
    expect(`${u.protocol}//${u.host}${u.pathname}`, address).toBe('https://wa.me/');
    expect([...u.searchParams.keys()], address).toEqual(['text']);
    const text = u.searchParams.get('text') ?? '';
    expect(text.trim(), address).not.toBe('');
    // The gym's own number (98765 00000) may stand in a text; a member's may not.
    expect(text, address).not.toMatch(/98765 ?(?!00000)\d{5}/);
  }
}

/** The links of the page as it is now: WhatsApp ones have the text only, call and SMS ones open nothing. */
async function linksOpenNobody(page, where) {
  const links = await page.locator('a[href]').evaluateAll((all) => all.map((a) => a.getAttribute('href')));
  onlyTexts(links.filter((h) => /^whatsapp:|\/\/(wa\.me|(api|web)\.whatsapp\.com)(\/|$)/.test(h)));
  expect(links.filter((h) => /^(tel|sms):./.test(h)), `call links on ${where}`).toEqual([]);
}

// ---------------------------------------------------------------- R-1400: the bell
const bellOf = (page) => page.getByTestId('bell-button');
const panelOf = (page) => page.getByRole('dialog', { name: 'Notifications' });
const cardsOf = (page) => panelOf(page).getByTestId('bell-gym-alerts').locator('li');
const waiting = (page, n, timeout = 15_000) => expect(bellOf(page)).toHaveAttribute('aria-label', `Notifications, ${n} waiting for you`, { timeout });

/** The browser's alerts, as a device that has this answer; what the page asks and shows is counted. */
function fakeAlerts(page, permission) {
  return page.addInitScript((answer) => {
    window.Notification = class {
      static permission = answer;
      static requestPermission() {
        window.__asked = (window.__asked ?? 0) + 1;
        return Promise.resolve(answer);
      }
      constructor() {
        window.__popped = (window.__popped ?? 0) + 1;
      }
      close() {}
    };
  }, permission);
}

/** The open bell: its groups in their order, History, and nothing from MettleUp. */
async function onlyTheGym(page, cards) {
  const panel = panelOf(page);
  await expect(cardsOf(page)).toHaveCount(cards);
  for (const words of ['Do now', 'Do today', 'For your info']) await expect(panel.getByText(words, { exact: true }).first(), words).toBeVisible();
  expect(await panel.locator('[data-band]').evaluateAll((all) => all.map((x) => x.getAttribute('data-band')))).toEqual(['now', 'today', 'info']);
  await expect(panel.getByRole('button', { name: /^History/ })).toBeVisible();
  await expect(panel.getByText("What's new")).toHaveCount(0);
  await expect(panel.getByText('From MettleUp')).toHaveCount(0);
  await expect(panel.getByText('Turn on alerts')).toHaveCount(0);
}

/** The X on the first card, and Undo: the same card is back at its place. */
async function awayAndBack(page, cards) {
  const first = cardsOf(page).first();
  const id = await first.locator('[data-remove]').getAttribute('data-remove');
  await first.locator('[data-remove]').click();
  await expect(cardsOf(page)).toHaveCount(cards - 1);
  await page.getByRole('button', { name: /^Undo: put back / }).click();
  await expect(cardsOf(page)).toHaveCount(cards);
  await expect(cardsOf(page).first().locator('[data-remove]')).toHaveAttribute('data-remove', id);
}

/** The screens a gym visit walks through, in the order of docs/demo/DEMO-SCRIPT.md, and a word each must show. */
const SCREENS = [
  ['01-today', '/', /Today/],
  ['02-members', '/members', /Members/],
  ['03-members-ending-this-week', '/members/f/exp-4-7', /Members/],
  ['04-members-expired', '/members/f/expired', /Members/],
  ['05-enquiries', '/enquiries', /Enquiries/],
  ['06-money', '/money', /Money|Payments/],
  ['07-plans', '/plans', /Plans/],
  ['08-messages', '/messages', /Messages/],
  ['09-shop', '/shop', /Shop/],
  ['10-training-progress', '/trainer', /Training progress/],
  ['11-questions', '/questions', /questions/i],
  ['12-member-messages', '/member-messages', /Message/],
  ['13-diet-plans', '/diet', /Diet/],
  ['14-workout-plans', '/workouts', /Workout plans/],
  ['15-trainers', '/trainers', /Trainers/],
  ['16-challenges', '/challenges', /Challenges/],
  ['17-staff', '/settings/people', /Staff/],
  ['18-timings', '/settings/timings', /timings/i],
  ['19-visits', '/attendance', /Visits|Attendance/],
  ['20-expenses', '/expenses', /Expenses/],
  ['21-growth', '/growth', /growth/i],
  ['22-members-in-the-app', '/members/app', /app/i],
];

async function walk(page, prefix, { phone }) {
  const main = page.getByRole('main');
  for (const [name, path, word] of SCREENS) {
    await go(page, path);
    await expect(main.getByRole('heading').first(), `${path} opens`).toBeVisible({ timeout: 15_000 });
    await expect(main, `${path} shows its own page`).toContainText(word);
    await expect(main.getByText('This works in your own gym'), `${path} is not switched off`).toHaveCount(0);
    if (phone) await expectFitsPhone(page, `on the demo ${path}`);
    await shot(page, `r540-${prefix}-${name}`);
    await linksOpenNobody(page, path);
  }
}

test.describe('the sales demo, as the owner', () => {
  test('phone: every main screen has the sample gym in it, and nothing leaves the page', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 375, height: 812 });
    const seen = watch(page);
    // R-1395: what the page opens by itself is written down here; the demo's own step sits on top of it.
    await page.addInitScript(() => {
      window.__opened = [];
      window.open = (u) => {
        window.__opened.push(String(u));
        return null;
      };
    });
    await fakeAlerts(page, 'default');
    await page.goto('./demo');
    await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('head meta[name="format-detection"]')).toHaveAttribute('content', /telephone=no/);
    await expect(page.getByRole('region', { name: 'Demo gym' })).toContainText('Demo gym: made-up data. Nothing you do here is saved.');

    // R-1400: the news from members on Today, no question about alerts, and the bell.
    await waiting(page, 13);
    await expect(page.getByTestId('latest-alerts').locator('> li')).toHaveCount(5);
    await expect(page.getByRole('button', { name: 'Turn on alerts' })).toHaveCount(0);
    expect(await page.evaluate(() => window.__asked ?? null), 'the demo asks nothing about alerts').toBeNull();
    await shot(page, 'r1400-phone-today');
    await page.evaluate(() => window.scrollTo(0, 0));
    await bellOf(page).tap();
    await onlyTheGym(page, 13);
    await expectFitsPhone(page, 'with the bell open in the demo');
    await shot(page, 'r1400-phone-bell', false);
    await awayAndBack(page, 13);
    await cardsOf(page).last().scrollIntoViewIfNeeded();
    await shot(page, 'r1400-phone-bell-end', false);
    await bellOf(page).tap();
    await expect(panelOf(page)).toHaveCount(0);
    // The news line was seen, so only the jobs count.
    await waiting(page, 12);

    await walk(page, 'phone', { phone: true });

    // One member's training: the strongest story's chart and the member's own page (plans, payments, progress).
    await go(page, '/trainer');
    const main = page.getByRole('main');
    // Each card loads its trend tag only once it comes near the screen, so bring every card into view first.
    const rows = main.getByTestId('progress-row');
    await expect(rows.first()).toBeVisible({ timeout: 15_000 });
    for (let i = 0, n = await rows.count(); i < n; i++) await rows.nth(i).scrollIntoViewIfNeeded();
    await expect(rows.getByText('Getting stronger', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(rows.getByText('Dropping', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await main.locator('a[href^="#/trainer/"]').first().click();
    await expect(main.getByRole('heading').first()).toBeVisible();
    await shot(page, 'r540-phone-23-one-members-progress');
    await go(page, '/members');
    await main.locator('a[href^="#/members/"]').first().click();
    await expect(main.getByRole('heading').first()).toBeVisible();
    await shot(page, 'r540-phone-24-member-detail');
    await linksOpenNobody(page, 'the page of a member');

    // R-1395: the WhatsApp buttons that the page opens itself (the app link, the member card, a list) have the text only.
    await main.getByRole('button', { name: 'Share app link' }).tap();
    await main.getByRole('button', { name: 'Member card', exact: true }).tap();
    await sheet(page, 'Member card').getByRole('button', { name: 'Send on WhatsApp' }).tap();
    await go(page, '/messages');
    await main.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Write my own' }).tap();
    await main.getByLabel('Title', { exact: true }).fill('Water cooler fixed');
    await main.getByLabel('Group', { exact: true }).selectOption('active');
    await main.getByRole('button', { name: /^WhatsApp one by one \(\d+\)$/ }).tap();
    await sheet(page, 'WhatsApp one by one').getByRole('link', { name: /^Open WhatsApp for / }).tap();
    await expect.poll(() => page.evaluate(() => window.__opened.length)).toBe(3);
    onlyTexts(await page.evaluate(() => window.__opened));

    // R-1395: a call button opens nothing, and the demo bar says so.
    await go(page, '/enquiries');
    await main.getByRole('link', { name: /^Call / }).first().tap();
    await expect(page.getByRole('region', { name: 'Demo gym' })).toContainText('This is the demo gym, so this does nothing here. It works in your own gym.');
    await shot(page, 'r1395-phone-call', false);

    // A tap that works in memory: the shop's new order is marked ready.
    await go(page, '/shop');
    await main.getByRole('button', { name: /^Mark ready, order / }).first().tap();
    await waiting(page, 11, 10_000);
    await shot(page, 'r540-phone-25-shop-orders');
    // The finished order stands in the bell's History.
    await page.evaluate(() => window.scrollTo(0, 0));
    await bellOf(page).tap();
    await panelOf(page).getByRole('button', { name: /^History/ }).tap();
    await expect(panelOf(page).getByTestId('bell-history-list').locator('li').first()).toContainText(/Shop order #\d+ from \S+ is ready for pickup\./);
    await shot(page, 'r1400-phone-history', false);
    await bellOf(page).tap();
    await expect(panelOf(page)).toHaveCount(0);

    // A page that still needs a real gym says so.
    await go(page, '/settings/branding');
    await expect(main.getByText('This works in your own gym')).toBeVisible();

    expect(seen.errors, 'no screen may throw').toEqual([]);
    expect(seen.calls, 'the demo must never call the gym server').toEqual([]);
  });

  test('computer: the same screens at 1280 x 800', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    const seen = watch(page);
    // R-1400: this device allows alerts for a real gym; the demo must still show none.
    await fakeAlerts(page, 'granted');
    await page.goto('./demo');
    await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
    // One number per thing on every screen (coordinator, 14 Nov 2026): Today's active members are Your growth's
    // "so far", and the Set up your gym mark is the same before and after the pages that used to tick it.
    const main = page.getByRole('main');
    const mark = async () => (await page.locator('nav [data-setup-mark] > span[aria-hidden]').first().textContent())?.trim();
    const markOnToday = await mark();
    // Each tile on its own: the whole page's text runs one tile's last figure into the next one's number.
    const tileText = async (label) => ((await main.getByRole('button').filter({ hasText: label }).first().textContent()) ?? '').trim();
    const active = (await tileText('Active members')).match(/^([\d,]+)Active members/)?.[1];
    const monthMoney = (await tileText('collection')).match(/This month (₹[\d,]+)$/)?.[1];
    expect(monthMoney, "Today shows this month's money").toBeTruthy();
    expect(active, 'Today shows its active members').toBeTruthy();
    await walk(page, 'computer', { phone: false });
    expect(await mark(), 'Set up your gym says the same after every screen').toBe(markOnToday);
    // R-950: the sample gym's phone number ticks the new phone step.
    expect(markOnToday).toBe('6/8');
    await go(page, '/growth');
    await expect(main.getByText(/so far:/).first()).toBeVisible({ timeout: 15_000 });
    const growthText = (await main.textContent()) ?? '';
    expect(growthText.match(/Members with a running plan on the last day of the month[\s\S]*?so far: ([\d,]+)/)?.[1], 'Your growth counts the same active members as Today').toBe(active);
    expect(growthText, "Your growth has this month's money as Today does").toContain(`so far: ${monthMoney}`);

    // A filter with nobody in it says so, and one tap shows everyone again (R-540; it said "No members yet").
    await go(page, '/members');
    await main.getByRole('searchbox').or(main.getByLabel('Search name or mobile number')).first().fill('Nobody Byname');
    await expect(main.getByText('Nobody matches that', { exact: true })).toBeVisible();
    await main.getByRole('button', { name: 'Show all members' }).click();
    await expect(main.getByText('Nobody matches that', { exact: true })).toHaveCount(0);
    // The sample gym has nobody without a plan: that chip is empty, and must not say "No members yet".
    await main.getByRole('button', { name: /^No membership/ }).click();
    await expect(main.getByText('Nobody on the list fits this filter right now.')).toBeVisible();
    await expect(main.getByText('No members yet', { exact: true })).toHaveCount(0);
    await shot(page, 'r540-computer-23-members-empty-filter', false);
    await main.getByRole('button', { name: 'Show all members' }).click();
    await expect(main.getByText('Nobody on the list fits this filter right now.')).toHaveCount(0);

    // R-1400: the bell on a computer; a job done and a card put away and back make no pop-up on this device.
    await go(page, '/');
    await waiting(page, 13);
    await bellOf(page).click();
    await onlyTheGym(page, 13);
    await shot(page, 'r1400-computer-bell', false);
    await bellOf(page).click();
    await expect(panelOf(page)).toHaveCount(0);
    await go(page, '/shop');
    await main.getByRole('button', { name: /^Mark ready, order / }).first().click();
    await waiting(page, 11, 10_000);
    await bellOf(page).click();
    await awayAndBack(page, 12);
    await bellOf(page).click();
    await expect(panelOf(page)).toHaveCount(0);
    await waiting(page, 11);
    expect(await page.evaluate(() => window.__popped ?? null), 'the demo shows no pop-up').toBeNull();
    expect(seen.errors, 'no screen may throw').toEqual([]);
    expect(seen.calls, 'the demo must never call the gym server').toEqual([]);
  });
});

test('the sales demo, as the front desk (/demo?as=desk): the desk’s own menu, no staff list', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 375, height: 812 });
  const seen = watch(page);
  await page.goto('./demo?as=desk');
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
  await shot(page, 'r540-desk-01-today');
  // R-1400: the desk's own bell: no complaint and no workout question.
  await waiting(page, 10);
  await page.evaluate(() => window.scrollTo(0, 0));
  await bellOf(page).tap();
  await onlyTheGym(page, 10);
  await expect(panelOf(page).getByText(/complaint|workout question/)).toHaveCount(0);
  await shot(page, 'r1400-desk-bell', false);
  await bellOf(page).tap();
  await expect(panelOf(page)).toHaveCount(0);
  await waiting(page, 9);
  const main = page.getByRole('main');
  for (const [name, path] of [['02-members', '/members'], ['03-enquiries', '/enquiries'], ['04-shop', '/shop'], ['05-member-messages', '/member-messages'], ['06-more', '/more']]) {
    await go(page, path);
    await expect(main.getByRole('heading').first()).toBeVisible({ timeout: 15_000 });
    await expect(main.getByText('This works in your own gym')).toHaveCount(0);
    await expectFitsPhone(page, `on the desk's ${path}`);
    await shot(page, `r540-desk-${name}`);
  }
  expect(seen.errors, 'no screen may throw').toEqual([]);
  expect(seen.calls, 'the demo must never call the gym server').toEqual([]);
});
