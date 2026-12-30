// R-687 (F232, owner find 18 Nov 2026): "the history cards under Notifications cannot be tapped any more" - they used
// to open. A History card must always open something the person can see:
//  1. Phone 390: a finished online join opens Enquiries and a finished check-in number opens Members (Today lists only
//     what still waits, so Today would show nothing); a payment and an app join older than 7 days open their pages.
//     G5 feel review + code review 2 (30 Nov): the card's PERSON must be what the page shows first, fully on screen,
//     with nothing over them, and without this test scrolling to them. The alert has no member id, so the page opens
//     with the card's name in its own search box (Enquiries on All, Members, Money on the period that holds the day
//     the money came); Joined in the app has no search box, so it scrolls to the person and marks them.
//  2. Phone 390: the same card opened again (the page already open, searched for someone else, scrolled down) finds
//     the person again, and the page is not rebuilt (an Undo bar or an open sheet would be lost).
//  3. Phone 390: an enquiry that was deleted: the search says plainly the person is no longer in Enquiries.
//  4. Phone 390 with the AI Assistant on: its button is gone while the bell is open (it lay over the panel's lower
//     right and took the tap), and back once the bell closes.
//  5. A computer: the same History taps (the receipt row was half under the four totals there).
// G5 round 4 (feel review, 30 Nov 2026): each History line shows WHEN IT HAPPENED (not when it left the list), a tag
// that says what happened (never an age), a finished request in the past tense; the receipt a payment card opens is
// the online payment it names; Vikram joined the day his card says; every landing rings the person's row; on a phone
// the page behind the open bell is dimmed and takes no tap; a second tap lands like the first (page at its top); and a
// deleted enquiry offers Members, where the person most often went.
// Code review 4 (30 Nov 2026): the History line and the page it opens tell one story: Kiran's enquiry was linked to a
// member but no membership was sold, so it never says "They became a member."; Meena's number was turned down at the
// desk, so it never reads as accepted; a deleted enquiry says "The enquiry was deleted." on both. Each line says which
// time it shows ("Done 2 h ago", "Came in 8 days ago"), sorted by it. On a phone the bottom tab bar is dimmed too and
// takes no tap, and the panel ends above it. A page rings only the exact person: "Kiran" never rings Ravi Kiran.
// The server's answers follow supabase/migrations/0098_alerts_done_and_read.sql (support.mjs installAlertInbox).
// Pictures go to e2e/.results/uat (CI: "dashboard-uat-pictures"), named bell-history-*.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NoSuchFunction, addMember, addPlan, installAlertInbox, openApp, sell, startOnlineGym } from './support.mjs';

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
const searchOf = (page) => page.getByRole('main').locator('input[type="search"]').first();
/** The gym's day (the browser runs in India time) of a moment, as YYYY-MM-DD. */
const dayOf = (page, ms) =>
  page.evaluate((m) => {
    const d = new Date(m);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, ms);

/** Everything here is in History: two finished requests whose page was Today, and two older-than-7-days news lines. */
function historyItems(t) {
  return [
    { id: 'j1', kind: 'online_join', ref: 'e1', line: 'Kiran asked to join your gym online (Monthly, from 30 Nov). Make them a member on Today.', route: '/', at: t - 3 * 60 * MIN, handledAt: t - 2 * 60 * MIN, handledHow: 'joined', handledBy: 'Owner' },
    { id: 'p1', kind: 'phone_link', ref: 'l1', line: 'Meena typed their number at the check-in poster. Confirm it on Today.', route: '/', at: t - 5 * 60 * MIN, handledAt: t - 4 * 60 * MIN, handledHow: 'decided', handledBy: 'Owner' },
    { id: 'm1', kind: 'paid_online', line: 'Neha paid online for Monthly. See it on Money.', route: '/money', at: t - 8 * DAY },
    { id: 'v1', kind: 'member_joined', line: 'Vikram joined your gym in the MettleUp app. See them in Members using the app.', route: '/members/app', at: t - 9 * DAY },
  ];
}

/** The people the cards are about (full names: a card says the first name only). */
const PEOPLE = { Kiran: 'Kiran Patel', Meena: 'Meena Joshi', Neha: 'Neha Gupta', Vikram: 'Vikram Rao' };

async function gymWithHistory(page) {
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  // Vikram joined in the MettleUp app (owner_app_members).
  // (His join day is set below, once the test knows "now": the day his card names.)
  server.appMembers = [{ member_id: 'app-vikram', name: PEOPLE.Vikram, phone: null, joined_at: '2026-10-10T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 }];
  await startOnlineGym(page);
  // Neha bought Monthly (Money lists her payment). Meena is a member (her check-in number was confirmed).
  // The shared steps use the phone's bottom bar, so a computer adds them at phone size first.
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: PEOPLE.Neha, phone: '98290 72222' });
  await sell(page, { received: '1500' });
  await addMember(page, { name: PEOPLE.Meena, phone: '98290 71111' });
  // Code review 4: Kiran was made a member from his online join, and Sell membership was closed without a sale.
  await addMember(page, { name: PEOPLE.Kiran, phone: '98290 73333' });
  await expect
    .poll(() => server.rows('member').map((m) => m.fullName).sort().join(), { message: 'the members reached the server', timeout: 15_000 })
    .toBe([PEOPLE.Kiran, PEOPLE.Meena, PEOPLE.Neha].join());
  await expect.poll(() => server.rows('payment').length, { message: "Neha's receipt reached the server", timeout: 15_000 }).toBe(1);
  if (size) await page.setViewportSize(size);
  const t = await page.evaluate(() => Date.now());
  // Neha paid online 8 days ago, so her receipt is dated that day (the day the card names), and it is the receipt an
  // online payment makes (pay/PaidOnline.tsx): UPI, the payment company's reference, "Paid online". Round 4: it was a
  // cash receipt, so the card said "paid online" and the receipt said "Cash".
  const nehaDay = await dayOf(page, t - 8 * DAY);
  for (const r of server.records.values()) {
    if (r.k !== 'payment' || r.x) continue;
    server.version += 1;
    r.d = { ...r.d, paidOn: nehaDay, method: 'upi', reference: 'Razorpay pay_R687demo', note: 'Paid online', requestId: 'pay-R687demo' };
    r.ver = server.version;
  }
  // Vikram joined in the app 9 days ago: the day his card says (round 4: his page said a different day).
  server.appMembers[0].joined_at = new Date(t - 9 * DAY).toISOString();
  server.appMembers[0].last_seen = new Date(t - 1 * DAY).toISOString();
  // Kiran's online join request: made a member, so the enquiry is closed as Joined and linked to him (0077; 0098
  // doneHow 'joined'). No membership was sold.
  const kiranId = server.rows('member').find((m) => m.fullName === PEOPLE.Kiran).id;
  const meenaId = server.rows('member').find((m) => m.fullName === PEOPLE.Meena).id;
  server.version += 1;
  server.records.set('enquiry:join-kiran', {
    k: 'enquiry',
    id: 'join-kiran',
    x: false,
    ver: server.version,
    d: {
      id: 'join-kiran', gymId: server.gym.gymId, name: PEOPLE.Kiran, phone: '+919829073333', interest: 'Monthly',
      followUpOn: null, status: 'joined', memberId: kiranId, createdAt: t - 3 * 60 * MIN, updatedAt: t - 2 * 60 * MIN,
    },
  });
  box.list.push(...historyItems(t));
  // Code review 4: the desk said No to the number Meena typed (owner_phone_links, 0048: the last 14 days).
  const links = [
    { id: 'l1', rosterId: meenaId, phone: '+919829071111', status: 'declined', memberName: PEOPLE.Meena, appName: 'Meena', createdAt: t - 5 * 60 * MIN, decidedAt: t - 4 * 60 * MIN, decidedBy: 'Owner' },
  ];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn !== 'owner_phone_links') return base(fn, args);
    server.calls.push(fn);
    server.log.push({ fn, args });
    server.checkKey(args.p_key);
    return links;
  };
  await page.reload();
  return { server, box, nehaDay, t };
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

/** Where the row the page found sits: 'ok' when it is all on screen and nothing (a header, a bar) lies over it. */
function fullyOnScreen(row) {
  return row.evaluate((el) => {
    const r = el.getBoundingClientRect();
    if (r.height === 0) return 'no height';
    if (r.top < 0 || r.bottom > window.innerHeight) return `outside the screen: ${Math.round(r.top)} to ${Math.round(r.bottom)} of ${window.innerHeight}`;
    const x = r.left + Math.min(r.width / 2, 120);
    for (const y of [r.top + 3, r.top + r.height / 2, r.bottom - 3]) {
      const hit = document.elementFromPoint(x, y);
      if (!hit || !el.contains(hit)) return `covered at ${Math.round(y)} by ${hit ? `${hit.tagName} ${hit.textContent?.slice(0, 40)}` : 'nothing'}`;
    }
    return 'ok';
  });
}

/** The page opened at the person: it marks the one row it found, with their name, fully on screen (the test never scrolls). */
async function expectLandedOn(page, fullName) {
  const row = page.locator('[data-found-row]');
  await expect(row, `the page marks the row it found for ${fullName}`).toHaveCount(1, { timeout: 15_000 });
  await expect(row).toContainText(fullName);
  await expect.poll(() => fullyOnScreen(row), { message: `${fullName}'s row is fully on screen, with nothing over it`, timeout: 5_000 }).toBe('ok');
  // Round 4: every page rings the person (only Joined in the app did), and the ring stays until the person moves.
  await expect(row, `${fullName}'s row is ringed`).toHaveAttribute('data-found-ring', '');
  expect(await row.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
}

/** Round 4: each History line, as the owner reads it before tapping. */
async function expectHistoryWords(cards) {
  const want = [
    // [who, which time it shows, the tag, the line, what happened (null: news), words it must not have]
    ['Kiran', 'Done 2 h ago', 'Done by Owner', 'Kiran asked to join your gym online (Monthly, from 30 Nov).', 'They were added to Members. No membership has been sold yet.', 'Make them a member'],
    ['Meena', 'Done 4 h ago', 'Done by Owner', 'Meena typed their number at the check-in poster.', 'The desk said it is not their number.', 'Confirm it'],
    ['Neha', 'Came in 8 days ago', 'Not opened', 'Neha paid online for Monthly.', null, 'Older than'],
    ['Vikram', 'Came in 9 days ago', 'Not opened', 'Vikram joined your gym in the MettleUp app.', null, 'Older than'],
  ];
  // Sorted by the time each line shows, newest first.
  await expect(cards.locator('[data-history-time]')).toHaveText(want.map((w) => w[1]));
  for (const [who, when, tag, has, outcome, hasNot] of want) {
    const card = cards.filter({ hasText: who });
    await expect(card.locator('[data-history-time]'), `${who}: the line says which time it shows`).toHaveText(when);
    await expect(card.locator('[data-history-tag]'), `${who}: the tag says what happened`).toHaveText(tag);
    await expect(card.locator('[data-history-line]')).toContainText(has);
    await expect(card.locator('[data-history-line]')).not.toContainText(hasNot);
    if (outcome) await expect(card.locator('[data-history-outcome]'), `${who}: what happened`).toHaveText(outcome);
    else await expect(card.locator('[data-history-outcome]')).toHaveCount(0);
    // Code review 4: never the story the page it opens would contradict.
    await expect(card).not.toContainText('They became a member.');
    await expect(card).not.toContainText('checked at the desk');
  }
}

async function everyCardOpens(page, press, size, nehaDay) {
  const cases = [
    // [first name on the card, address it opens, does the page have a search box]
    ['Kiran', '#/enquiries/find/Kiran', true],
    ['Meena', '#/members/find/Meena', true],
    ['Neha', `#/money/paid/${nehaDay}/Neha`, true],
    ['Vikram', '#/members/app/find/Vikram', false],
  ];
  for (const [who, where, searched] of cases) {
    await go(page, '/');
    await expect.poll(() => hash(page)).toBe('#/');
    const cards = await openHistory(page, press);
    const card = cards.filter({ hasText: who });
    await expect(card).toHaveCount(1);
    if (who === 'Kiran') {
      await expectHistoryWords(cards);
      await shot(page, `bell-history-1-${size}-open`);
    }
    await press(card.getByRole('button'));
    await expect.poll(() => hash(page), { message: `${who}'s History card opens ${where}` }).toBe(where);
    await expect(panelOf(page)).toHaveCount(0);
    // The page says whom it was opened for, in its own search box (no banner).
    if (searched) await expect(searchOf(page), `the search box holds ${who}`).toHaveValue(who, { timeout: 15_000 });
    await expectLandedOn(page, PEOPLE[who]);
    await shot(page, `bell-history-2-${size}-opened-${who.toLowerCase()}`);
  }
}

test('Phone: every History card opens a page that shows its person first', async ({ page }) => {
  const { nehaDay } = await gymWithHistory(page);
  await expect(bellOf(page)).toBeVisible({ timeout: 15_000 });
  // Round 4: the page behind the open bell is dimmed and takes no tap: just below the panel, and where Today's
  // "Send link on WhatsApp" sits, the finger meets the dim cover; a tap there closes the bell and presses nothing.
  await go(page, '/');
  await openHistory(page, tap);
  const below = await panelOf(page).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + 24), y: Math.round(r.bottom + 16) };
  });
  const hitAt = (x, y) =>
    page.evaluate(([px, py]) => {
      const hit = document.elementFromPoint(px, py);
      if (hit?.closest('[data-bell-scrim]')) return 'dim cover';
      // Code review 4: the panel now reaches down to the tab bar, so a spot can sit under the panel itself.
      if (hit?.closest('[data-bell-layer]')) return 'bell panel';
      return hit?.tagName ?? 'nothing';
    }, [x, y]);
  expect(await hitAt(below.x, below.y), 'just below the panel').toBe('dim cover');
  // Code review 4: the bottom tab bar is dimmed too and takes no tap, and the panel ends above it (its last History
  // line sat behind the bar).
  const nav = await page.locator('nav[aria-label="Main"]').boundingBox();
  expect(nav, 'the phone has its bottom tab bar').not.toBeNull();
  expect(await hitAt(nav.x + nav.width / 2, nav.y + nav.height / 2), 'the bottom tab bar').toBe('dim cover');
  expect(await hitAt(nav.x + 20, nav.y + nav.height / 2), "the bottom tab bar's first tab").toBe('dim cover');
  const panelBottom = await panelOf(page).evaluate((el) => el.getBoundingClientRect().bottom);
  expect(panelBottom, 'the panel ends above the tab bar').toBeLessThanOrEqual(nav.y + 1);
  const last = panelOf(page).getByTestId('bell-history-list').locator('li').last().getByRole('button');
  await last.scrollIntoViewIfNeeded();
  const lb = await last.boundingBox();
  const lastHit = await page.evaluate(([x, y]) => (document.elementFromPoint(x, y)?.closest('[data-history-card]') ? 'card' : 'covered'), [lb.x + lb.width / 2, lb.y + lb.height / 2]);
  expect(lastHit, 'the last History line can be tapped').toBe('card');
  await shot(page, 'bell-history-0-phone-tab-bar-dimmed');
  const send = page.getByRole('main').getByRole('button', { name: /Send link on WhatsApp/ });
  if ((await send.count()) > 0) {
    const b = await send.first().boundingBox();
    if (b) expect(['dim cover', 'bell panel'], 'where Send link on WhatsApp sits: covered, never pressed').toContain(await hitAt(b.x + b.width / 2, b.y + b.height / 2));
  }
  await page.touchscreen.tap(below.x, below.y);
  await expect(panelOf(page)).toHaveCount(0);
  await expect.poll(() => hash(page), { message: 'the tap only closed the bell' }).toBe('#/');
  await everyCardOpens(page, tap, 'phone', nehaDay);
});

test('Phone: the same card opened again finds the person again, without rebuilding the page', async ({ page }) => {
  await gymWithHistory(page);
  // Round 4: the phone's own height (this picture was 520 tall, so it could not be set beside the others).
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page, '/');
  await expect.poll(() => hash(page)).toBe('#/');
  let cards = await openHistory(page, tap);
  await cards.filter({ hasText: 'Kiran' }).getByRole('button').tap();
  await expect.poll(() => hash(page)).toBe('#/enquiries/find/Kiran');
  await expect(searchOf(page)).toHaveValue('Kiran', { timeout: 15_000 });
  // The owner looks for someone else, on a long page scrolled well down.
  await searchOf(page).fill('zzz');
  await expect(page.locator('[data-found-row]')).toHaveCount(0);
  await page.evaluate(() => {
    document.querySelector('main input[type="search"]')?.setAttribute('data-test-same', '');
    const pad = document.createElement('div');
    pad.setAttribute('data-test-pad', '');
    pad.style.height = '3000px';
    document.querySelector('main')?.append(pad);
    window.scrollTo(0, 1200);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(600);
  cards = await openHistory(page, tap);
  await cards.filter({ hasText: 'Kiran' }).getByRole('button').tap();
  await expect(panelOf(page)).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe('#/enquiries/find/Kiran');
  await expect(searchOf(page), 'the search box holds Kiran again').toHaveValue('Kiran');
  await expectLandedOn(page, PEOPLE.Kiran);
  // Round 4: it lands as the first tap did, the page at its top (its title, chips and search box on screen).
  await expect.poll(() => page.evaluate(() => window.scrollY), { message: 'the page is at its top again' }).toBe(0);
  // Not rebuilt: the very same search box is still there (a rebuilt page drops an Undo bar or an open sheet).
  await expect(page.locator('main input[type="search"][data-test-same]'), 'the page was not rebuilt').toHaveCount(1);
  await shot(page, 'bell-history-4-phone-opened-again');
  await page.evaluate(() => document.querySelector('[data-test-pad]')?.remove());
});

test('Phone: a card for an enquiry that was deleted says so plainly, and offers Members', async ({ page }) => {
  const { server, box, t } = await gymWithHistory(page);
  // Kiran (a member already, see gymWithHistory): his enquiry was deleted, so the server says 'gone' (0098).
  const r = server.records.get('enquiry:join-kiran');
  server.version += 1;
  server.records.set('enquiry:join-kiran', { ...r, x: true, ver: server.version });
  box.list.find((a) => a.id === 'j1').handledHow = 'gone';
  // Code review 4: someone else whose name holds "Kiran" is still in Enquiries; the page must not ring him.
  server.version += 1;
  server.records.set('enquiry:ravi-kiran', {
    k: 'enquiry',
    id: 'ravi-kiran',
    x: false,
    ver: server.version,
    d: {
      id: 'ravi-kiran', gymId: server.gym.gymId, name: 'Ravi Kiran', phone: '+919829074444', interest: 'Monthly',
      followUpOn: null, status: 'open', memberId: null, createdAt: t - 6 * 60 * MIN, updatedAt: t - 6 * 60 * MIN,
    },
  });
  await page.reload();
  await go(page, '/');
  await expect(bellOf(page)).toBeVisible({ timeout: 15_000 });
  const cards = await openHistory(page, tap);
  const kiran = cards.filter({ hasText: 'Kiran asked' });
  // The bell and the page it opens say the same thing.
  await expect(kiran.locator('[data-history-outcome]')).toHaveText('The enquiry was deleted.');
  await kiran.getByRole('button').tap();
  await expect.poll(() => hash(page)).toBe('#/enquiries/find/Kiran');
  await expect(searchOf(page)).toHaveValue('Kiran', { timeout: 15_000 });
  await expect(page.getByRole('main').getByText("Kiran's enquiry is no longer in Enquiries: it was deleted, or the name on it was changed. To see whether Kiran is a member, look in Members.")).toBeVisible();
  await expect(page.getByRole('main').getByText('Ravi Kiran').first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('[data-found-row]'), 'Ravi Kiran is not ringed as if he were Kiran').toHaveCount(0);
  await expect(page.locator('[data-found-ring]')).toHaveCount(0);
  await shot(page, 'bell-history-5-phone-enquiry-gone');
  // Round 4: one tap to where Kiran most likely is.
  await page.getByRole('main').getByRole('button', { name: 'Look for Kiran in Members' }).tap();
  await expect.poll(() => hash(page)).toBe('#/members/find/Kiran');
  await expect(searchOf(page)).toHaveValue('Kiran', { timeout: 15_000 });
  await expectLandedOn(page, PEOPLE.Kiran);
  await shot(page, 'bell-history-6-phone-gone-to-members');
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
  await go(page, '/members'); // F658: on a phone, Today has a row in place of the corner button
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

test('A computer: every History card opens a page that shows its person first', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, hasTouch: true, isMobile: false, deviceScaleFactor: 1, locale: 'en-IN', timezoneId: 'Asia/Kolkata', baseURL: test.info().project.use.baseURL });
  const page = await context.newPage();
  const { nehaDay } = await gymWithHistory(page);
  await expect(bellOf(page)).toBeVisible({ timeout: 15_000 });
  await everyCardOpens(page, click, 'computer', nehaDay);
  await context.close();
});
