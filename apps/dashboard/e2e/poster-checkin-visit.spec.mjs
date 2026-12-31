// R-687 round 5 (item 19f, 30 Nov 2026): does a check-in at the gym's poster count as a visit? A member who types
// their number at the poster is told "go to the front desk" (member_check_in, 0048: a request, no visit), and the
// desk answers it on Today's "Numbers to confirm". Before: the desk's Yes only stored the number, so that first trip
// was never a visit (her page said "Last visit: never") unless she tapped Check in again. Now the Yes also checks her
// in for today, the desk's own check-in (one per member per day; source "app", as the poster's own check-in). A No
// records nothing.
//  1. Yes for Meena: today's visit reaches the server once, her page says "Last visit: today", the row is gone.
//  2. No for Asha: no visit; her page still says "never".
//  3. Yes for a member already checked in today at the desk: still one visit, not two.
// The server's answers follow supabase/migrations/0048_security_fixes.sql (owner_phone_links,
// owner_decide_phone_link). Pictures go to e2e/.results/uat (CI: "dashboard-uat-pictures"), named poster-checkin-*.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { addMember, expectFitsPhone, open, openRequests, openApp, openMember, see, startOnlineGym, tile } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${name}.png` });
}

const PEOPLE = { Meena: 'Meena Joshi', Asha: 'Asha Verma' };
/** The gym's day (the browser runs in India time) of a moment, as YYYY-MM-DD. */
const dayOf = (page, ms) =>
  page.evaluate((m) => {
    const d = new Date(m);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, ms);

/** A gym online with Meena and Asha, each with a number typed at the poster and waiting for the desk. */
async function gymWithPosterNumbers(page) {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addMember(page, { name: PEOPLE.Meena, phone: '98290 71111' });
  await addMember(page, { name: PEOPLE.Asha, phone: '98290 72222' });
  await expect
    .poll(() => server.rows('member').map((m) => m.fullName).sort().join(), { message: 'the members reached the server', timeout: 15_000 })
    .toBe([PEOPLE.Asha, PEOPLE.Meena].join());
  // Typed seconds ago: the desk's Yes counts a visit only for a number typed today (linkVisitor).
  const t = await page.evaluate(() => Date.now());
  const idOf = (name) => server.rows('member').find((m) => m.fullName === name).id;
  const links = [
    { id: 'l1', rosterId: idOf(PEOPLE.Meena), phone: '+919829071111', status: 'pending', memberName: PEOPLE.Meena, appName: 'Meena', createdAt: t - 3_000, decidedAt: null, decidedBy: null },
    { id: 'l2', rosterId: idOf(PEOPLE.Asha), phone: '+919829072222', status: 'pending', memberName: PEOPLE.Asha, appName: 'Asha', createdAt: t - 2_000, decidedAt: null, decidedBy: null },
  ];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn !== 'owner_phone_links' && fn !== 'owner_decide_phone_link') return base(fn, args);
    server.calls.push(fn);
    server.log.push({ fn, args });
    server.checkKey(args.p_key);
    if (fn === 'owner_phone_links') return links;
    // 0048: the link is answered once; the visit is not the server's job here.
    const l = links.find((x) => x.id === args.p_link);
    if (!l || l.status !== 'pending') throw Object.assign(new Error('ALREADY_DECIDED'), { message: 'ALREADY_DECIDED' });
    Object.assign(l, { status: args.p_decision, decidedAt: t, decidedBy: 'Owner' });
    return { ok: true };
  };
  // The reload keeps the page addMember left open (Asha's own page); Today is opened from the bottom bar after it.
  await page.reload();
  await expect(page.getByRole('heading', { name: PEOPLE.Asha, exact: true })).toBeVisible({ timeout: 15_000 });
  await open(page, 'Today');
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
  await openRequests(page, 'phone-link');
  const today = await dayOf(page, t);
  const visitsOf = (name) => server.rows('visit').filter((v) => v.memberId === idOf(name) && v.visitedOn === today);
  return { server, links, today, visitsOf };
}

const card = (page) => page.getByRole('region', { name: 'Numbers to confirm' });
const yesFor = (page, name) => card(page).getByRole('button', { name: new RegExp(`^Yes, it’s theirs: ${name} · `) });
const noFor = (page, name) => card(page).getByRole('button', { name: new RegExp(`^No: ${name} · `) });

test('R-687 r5 (1): the desk’s Yes on a poster number counts today’s visit, once', async ({ page }) => {
  const { visitsOf, server } = await gymWithPosterNumbers(page);
  await expect(card(page)).toBeVisible();
  await card(page).scrollIntoViewIfNeeded();
  await shot(page, 'poster-checkin-1-before');
  expect(visitsOf(PEOPLE.Meena)).toHaveLength(0);
  await yesFor(page, PEOPLE.Meena).tap();
  await expect(yesFor(page, PEOPLE.Meena)).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => visitsOf(PEOPLE.Meena).length, { message: "Meena's visit for today reached the server", timeout: 15_000 }).toBe(1);
  expect(visitsOf(PEOPLE.Meena)[0].source).toBe('app');
  expect(server.log.filter((c) => c.fn === 'owner_decide_phone_link').map((c) => c.args.p_decision)).toEqual(['approved']);
  await shot(page, 'poster-checkin-2-after-yes');
  await openMember(page, PEOPLE.Meena);
  await expect(tile(page, 'Last visit')).toContainText('today');
  await shot(page, 'poster-checkin-3-member-page');
  await open(page, 'Visits');
  await shot(page, 'poster-checkin-4-visits');
});

test('R-687 r5 (2): the desk’s No records no visit', async ({ page }) => {
  const { visitsOf, server } = await gymWithPosterNumbers(page);
  await expect(card(page)).toBeVisible();
  await noFor(page, PEOPLE.Asha).tap();
  await expect(noFor(page, PEOPLE.Asha)).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => server.log.filter((c) => c.fn === 'owner_decide_phone_link').length, { timeout: 15_000 }).toBe(1);
  await page.waitForTimeout(1500);
  expect(visitsOf(PEOPLE.Asha)).toHaveLength(0);
  await openMember(page, PEOPLE.Asha);
  await expect(tile(page, 'Last visit')).toContainText('never');
  await shot(page, 'poster-checkin-5-no');
});

test('R-687 r5 (3): a Yes for a member the desk already checked in today keeps one visit', async ({ page }) => {
  const { visitsOf } = await gymWithPosterNumbers(page);
  // The desk checks Meena in first, from her own page.
  await openMember(page, PEOPLE.Meena);
  await page.getByRole('main').getByRole('button', { name: 'Check in', exact: true }).tap();
  await expect.poll(() => visitsOf(PEOPLE.Meena).length, { timeout: 15_000 }).toBe(1);
  await open(page, 'Today');
  await openRequests(page, 'phone-link');
  await yesFor(page, PEOPLE.Meena).tap();
  await expect(yesFor(page, PEOPLE.Meena)).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(1500);
  // One visit, the desk's own (the Yes finds it and adds none).
  expect(visitsOf(PEOPLE.Meena)).toHaveLength(1);
  expect(visitsOf(PEOPLE.Meena)[0].source).toBe('desk');
});

test('R-1259: Yes on a request with the line about another name is saved, and counts one visit', async ({ page }) => {
  const { server, links, visitsOf } = await gymWithPosterNumbers(page);
  links[1].appName = 'Bharat';
  await page.reload();
  await openRequests(page, 'phone-link');
  await see(card(page).getByTestId('link-other-name'), { timeout: 15_000 });
  await yesFor(page, PEOPLE.Asha).tap();
  await expect(yesFor(page, PEOPLE.Asha)).toHaveCount(0, { timeout: 15_000 });
  await expect(card(page).getByTestId('link-other-name')).toHaveCount(0);
  await expect.poll(() => visitsOf(PEOPLE.Asha).length, { message: "Asha's visit for today reached the server", timeout: 15_000 }).toBe(1);
  expect(server.log.filter((c) => c.fn === 'owner_decide_phone_link').map((c) => [c.args.p_link, c.args.p_decision])).toEqual([['l2', 'approved']]);
  await page.waitForTimeout(1500); // the time that saving a second visit would need
  expect(visitsOf(PEOPLE.Asha)).toHaveLength(1);
  expect(visitsOf(PEOPLE.Meena)).toHaveLength(0);
});

test('R-1259: another first name in the app gets one line on the card; the same name gets none', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const { server, links, visitsOf } = await gymWithPosterNumbers(page);
  const line = card(page).getByTestId('link-other-name');
  await see(yesFor(page, PEOPLE.Asha), { timeout: 15_000 }); // the card is there, so an absent line is a real answer
  await expect(line).toHaveCount(0); // Meena is Meena, Asha is Asha
  links[1].appName = 'Bharat';
  await page.reload();
  await openRequests(page, 'phone-link');
  await expect(line).toHaveCount(1, { timeout: 15_000 });
  await expect(line).toHaveText('The names are different. Before you tap “Yes, it’s theirs”, ask this person for their full name and their mobile number. If they are not the member on this line, tap “No”.');
  await expectFitsPhone(page, 'with the line about another name');
  await see(line);
  await shot(page, 'poster-checkin-r1259-another-name');
  // The desk still decides: No is saved, and nobody is checked in.
  await noFor(page, PEOPLE.Asha).tap();
  await expect(line).toHaveCount(0);
  await expect.poll(() => server.log.some((c) => c.fn === 'owner_decide_phone_link' && c.args.p_link === 'l2' && c.args.p_decision === 'declined')).toBe(true);
  await page.waitForTimeout(1500); // the time that saving a visit would need
  expect(visitsOf(PEOPLE.Asha)).toHaveLength(0);
});
