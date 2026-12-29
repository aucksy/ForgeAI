// R-1393 (owner, 28 Dec 2026, openspec folded-news): "keep the what's new section collapsed by default. And whenever
// there's something new, let there be just a dot". The bell's "What's new" is one closed line; the dot goes when the
// line, or the What's new page, opens. The gym's server is the fake one (support.mjs). Nothing real is reached.
// Pictures go to e2e/.results/uat/r1393-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { ADMIN_NEWS, newsDay } from '../src/crm/logic/whatsNew.ts';
import { DESK, PHONE, addDeskPerson, expectFitsPhone, installAlertInbox, installQuestions, installTalk, openApp, see, signIn, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });

const MIN = 60_000;
const NEWEST = ADMIN_NEWS[0];
const bellOf = (page) => page.getByRole('button', { name: /^Notifications/ });
const panelOf = (page) => page.getByRole('dialog', { name: 'Notifications' });
const bellDot = (page) => page.locator('[data-bell-news-dot]');
const fold = (page) => panelOf(page).getByTestId('bell-news-fold');
const foldDot = (page) => fold(page).locator('[data-new-dot]');
const says = (page, name) => expect(bellOf(page)).toHaveAttribute('aria-label', name, { timeout: 15_000 });
const NEWS = 'Notifications, news from MettleUp';

async function shot(page, name) {
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1393-${name}.png`, animations: 'disabled' });
}

/** This browser saw an old update only, so the newest one is new; the page loads again in this theme and language. */
async function withNews(page, { theme = 'dark', lang } = {}) {
  await page.evaluate(
    ([mode, words]) => {
      localStorage.setItem('forgeai.adminNews.seen.v1', '2026-10-01');
      localStorage.setItem('forgeai.theme.v1', mode);
      if (words) localStorage.setItem('forgeai.lang.v1', words);
      window.location.hash = '/';
    },
    [theme, lang],
  );
  await page.reload();
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

/** The gym's list of jobs from the server (0098), empty at first. */
function inbox(server) {
  const qs = installQuestions(server);
  const talk = installTalk(server);
  const box = installAlertInbox(server);
  qs.on = true;
  talk.on = true;
  box.on = true;
  return { qs, talk, box };
}

test('R-1393 phone, owner: one closed line with a dot; the bell alone keeps it, the line clears it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const server = await openApp(page);
  const { box } = inbox(server);
  await startOnlineGym(page);
  // Nothing is new in a fresh browser: a closed line and no dot.
  await says(page, 'Notifications');
  await bellOf(page).tap();
  await see(fold(page));
  await expect(fold(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(foldDot(page)).toHaveCount(0);
  await expect(panelOf(page)).not.toContainText('Update of');

  await withNews(page);
  await says(page, NEWS);
  await expect(bellDot(page)).toHaveCount(1);
  await bellOf(page).tap();
  await see(fold(page));
  await expect(fold(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(fold(page)).toHaveAccessibleName(/^What's new\s*New$/);
  await expect(foldDot(page)).toHaveCount(1);
  await expect(panelOf(page)).not.toContainText('Update of');
  expect((await fold(page).boundingBox()).height, 'one line, and high enough for a finger').toBeGreaterThanOrEqual(44);
  expect((await fold(page).boundingBox()).height).toBeLessThanOrEqual(56);
  await shot(page, 'phone-closed');

  // Opened and closed without a tap on the line: the dot stays, also after a reload.
  await bellOf(page).tap();
  await expect(panelOf(page)).toHaveCount(0);
  await expect(bellDot(page)).toHaveCount(1);
  await page.reload();
  await says(page, NEWS);

  // The line opens: the short news, in view; both dots go.
  await bellOf(page).tap();
  await fold(page).tap();
  const news = panelOf(page).getByTestId('bell-news');
  await expect(news).toContainText(`Update of ${newsDay(NEWEST.id)}`);
  await expect(news).toContainText(NEWEST.lines[0].text);
  // The true number, also when it is more than 3.
  const since = ADMIN_NEWS.filter((e) => e.id > '2026-10-01' && e.lines.length > 0).length;
  expect(since).toBeGreaterThan(3);
  await expect(news).toContainText(`${since} updates since you last looked`);
  await expect(news.getByText('New', { exact: true })).toHaveCount(1);
  await expect(news.getByRole('button', { name: "See what's new ›" })).toBeInViewport(); // in-view
  await expect(foldDot(page)).toHaveCount(0);
  await expect(bellDot(page)).toHaveCount(0);
  await says(page, 'Notifications');
  await shot(page, 'phone-open');

  // Closed again at the next opening, and quiet after a reload.
  await bellOf(page).tap();
  await bellOf(page).tap();
  await expect(fold(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(foldDot(page)).toHaveCount(0);
  await page.reload();
  await says(page, 'Notifications');
  await expect(bellDot(page)).toHaveCount(0);

  // A full list above it: what opens at the end of the panel is moved into view.
  const t = await page.evaluate(() => Date.now());
  for (let i = 0; i < 15; i += 1) box.list.push({ id: `j${i}`, kind: 'member_joined', line: `Member ${i} joined your gym in the MettleUp app.`, route: '/members/app', at: t - (i + 1) * MIN });
  await withNews(page);
  await says(page, 'Notifications, 15 waiting for you');
  await bellOf(page).tap();
  await see(fold(page));
  await fold(page).tap();
  await expect(news.getByRole('button', { name: "See what's new ›" })).toBeInViewport(); // in-view
  await shot(page, 'phone-many-jobs');
  box.list.length = 0;

  // Hinglish: the same line in its words.
  await withNews(page, { lang: 'hinglish' });
  await says(page, NEWS);
  await bellOf(page).tap();
  await expect(fold(page)).toContainText('Naya kya hai');
  await expect(foldDot(page)).toHaveCount(1);
  await shot(page, 'phone-hinglish');
});

test('R-1393 computer, owner: two jobs give the number and the line has the dot; the page clears it too', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  const { box } = inbox(server);
  await startOnlineGym(page);
  const t = await page.evaluate(() => Date.now());
  box.list.push(
    { id: 'pl1', kind: 'phone_link', line: 'Ravi typed his number at the check-in poster. Confirm it on Today.', route: '/', at: t - 5 * MIN, urgent: true },
    { id: 'pr1', kind: 'plan_request', line: 'Sunil asked to pause his plan for 10 days. Approve it on Today.', route: '/', at: t - 6 * MIN },
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await withNews(page, { theme: 'light' });
  await says(page, 'Notifications, 2 waiting for you');
  await expect(bellDot(page)).toHaveCount(0);
  await bellOf(page).click();
  await expect(panelOf(page).getByTestId('bell-gym-alerts').locator('li')).toHaveCount(2);
  await see(fold(page));
  await expect(foldDot(page)).toHaveCount(1);
  await shot(page, 'computer-closed');
  // The keyboard opens it too.
  await fold(page).press('Enter');
  await expect(fold(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(foldDot(page)).toHaveCount(0);
  await shot(page, 'computer-open');
  await says(page, 'Notifications, 2 waiting for you');

  // New again: the What's new page from the side menu clears the dot, without the bell.
  await withNews(page, { theme: 'light' });
  await page.getByRole('link', { name: /What's new/ }).first().click();
  await see(page.getByRole('heading', { name: "What's new", level: 1 }));
  await bellOf(page).click();
  await see(fold(page));
  await expect(foldDot(page)).toHaveCount(0);
});

test('R-1393 front desk and trainer: the same closed line, and each clears their own dot', async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  const { qs, talk } = inbox(server);
  await startOnlineGym(page);
  const TRAINER = { name: 'Tara Singh', phone: '98290 77777' };
  qs.trainers.add(TRAINER.name);
  talk.trainers.add(TRAINER.name);
  await addDeskPerson(page);
  await addDeskPerson(page, TRAINER);
  for (const [who, person] of [['desk', DESK], ['trainer', TRAINER]]) {
    const context = await browser.newContext({ ...PHONE, viewport: { width: 360, height: 800 }, baseURL: test.info().project.use.baseURL });
    const mine = await context.newPage();
    await openApp(mine, { server });
    await signIn(mine, person.phone);
    await see(bellOf(mine), { timeout: 15_000 });
    await withNews(mine);
    await says(mine, NEWS);
    await bellOf(mine).tap();
    await see(fold(mine));
    await expect(fold(mine)).toHaveAttribute('aria-expanded', 'false');
    await expect(foldDot(mine)).toHaveCount(1);
    await shot(mine, `${who}-closed`);
    await fold(mine).tap();
    await expect(panelOf(mine)).toContainText(`Update of ${newsDay(NEWEST.id)}`);
    await expect(foldDot(mine)).toHaveCount(0);
    await says(mine, 'Notifications');
    await context.close();
  }
});
