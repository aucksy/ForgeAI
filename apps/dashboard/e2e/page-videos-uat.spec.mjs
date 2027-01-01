// F685 (R-1212, openspec panel-page-videos): the play button beside a page title, its list of Hindi videos, and the card of all
// videos on "Help and feedback", on the real page against the pretend gym server. The links here are made up; the real list and
// its address are tested in deploy/panel/panelVideos.test.mjs, the rules in test/crm/pageVideos.test.ts.
// Pictures go to e2e/.results/uat/page-videos-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { PANEL_VIDEOS } from '../../../deploy/panel/panelVideos.js';
import { DESK, addDeskPerson, addMember, expectFitsPhone, openApp, openMember, secondPhone, see, signIn, startDemo, startOnlineGym, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 120_000 });
test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });

const V = (key, pages, line, hinglish, secs, owner = false) => ({ key, pages, owner, hindi: `${key} का हिंदी वीडियो`, line, hinglish, secs, url: `https://youtu.be/MadeUp_${key}` });
const TODAY = V('today', ['/'], 'What to look at first in the morning', 'Subah sabse pehle kya dekhein', 113);
const ADD = V('add', ['/members'], 'Add a member, give a discount, or take only some of the money now', 'Naya member jodo, discount do, ya abhi thode paise lo', 153);
const DUES = V('dues', ['/members', '/members/:id', '/money'], 'Collect dues and renew a plan', 'Baaki fees lo aur plan renew karo', 123);
const FIX = V('fix', ['/members/:id', '/members'], 'Freeze a plan, or cancel a wrong receipt or plan', 'Plan freeze karo, ya galat receipt ya plan cancel karo', 122, true);
const REMIND = V('remind', ['/messages/reminders'], 'Automatic reminders for plans, dues and birthdays', 'Plan, baaki paise aur birthday ke automatic reminders', 80, true);
const SETTINGS = V('settings', ['/settings'], 'Change your gym’s name', 'Gym ka naam badlo', 75);
const HELP = V('help', ['/feedback'], 'Ask for help when you are stuck', 'Kahin atak jao to madad maango', 59);
const ALL = [TODAY, ADD, DUES, FIX, REMIND, SETTINGS, HELP];

const button = (page) => page.getByTestId('page-videos');
const list = (page) => page.getByTestId('page-videos-list');
const card = (page) => page.getByTestId('all-videos');
const rows = (scope) => scope.locator('a[data-testid^="page-video-"]');
const title = (page) => page.getByRole('main').getByRole('heading', { level: 1 });

/** What /api/panel-videos answers; `web.answer` can be changed while the page is open. 'none' = no internet. */
async function videos(page, answer) {
  const web = { answer, asked: 0, hold: null };
  await page.route('**/api/panel-videos', async (route) => {
    web.asked += 1;
    if (web.hold) await web.hold;
    const a = web.answer;
    if (a === 'none') return route.abort('internetdisconnected');
    if (typeof a === 'number') return route.fulfill({ status: a, contentType: 'application/json', body: '{"error":"no"}' });
    if (typeof a === 'string') return route.fulfill({ status: 200, contentType: 'text/html', body: a });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ videos: a }) });
  });
  return web;
}

async function shot(page, name, fullPage = false) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/page-videos-${name}.png`, fullPage, animations: 'disabled' });
}

/** Another page, the way the menu opens it: no reload. */
const go = (page, path) => page.evaluate((p) => { window.location.hash = p; }, path);

/** A page loaded new, in this size, these colours and this language. */
async function load(page, path, { width = 360, theme = 'dark', lang = 'en' } = {}) {
  await page.setViewportSize({ width, height: 800 });
  await page.evaluate(
    ([mode, words, p]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      localStorage.setItem('forgeai.lang.v1', words);
      window.location.hash = p;
    },
    [theme, lang, path],
  );
  await page.reload();
  await see(title(page), { timeout: 15_000 });
}

/** The height of the title bar, and where the part under it starts. The letters of the page are loaded first: they are higher. */
const titleBar = (page) =>
  page.getByRole('main').evaluate(async (m) => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => done()));
    const h = m.querySelector('header');
    const next = h.nextElementSibling?.getBoundingClientRect().top ?? 0;
    return [h.getBoundingClientRect().height, next].map((n) => Math.round(n * 10) / 10);
  });

/** The answer of the next ask is in the page, and the page is drawn again. */
async function answered(page, act) {
  const response = page.waitForResponse('**/api/panel-videos');
  await act();
  const got = await response;
  // The panel does not read the text of an error, so its end is never told.
  if (got.ok()) await got.finished();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

test('F685 owner: the button, the list and YouTube in a new tab; phone and computer', async ({ page }) => {
  await videos(page, ALL);
  await openApp(page);
  await startOnlineGym(page);
  await page.context().route('https://youtu.be/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>video</title>' }));
  for (const look of [{ size: 'phone', width: 360, theme: 'dark' }, { size: 'computer', width: 1280, theme: 'light' }]) {
    await load(page, '/members', look);
    await see(button(page));
    await expect(button(page)).toHaveAccessibleName('Help videos');
    await expect(button(page)).toHaveText(look.size === 'phone' ? '' : 'Help videos');
    await expect(title(page)).toHaveAccessibleName('Members');
    const box = await button(page).boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);

    await button(page).click();
    await see(page.getByRole('dialog', { name: 'Help videos for this page' }));
    await expect(rows(list(page))).toHaveCount(3);
    await expect(list(page)).toContainText('The videos are in Hindi and open on YouTube.');
    await expect(list(page)).toContainText('Video not opening? Your Wi-Fi may block YouTube. Try mobile data.');
    const first = page.getByTestId('page-video-add');
    await expect(first).toHaveAttribute('href', ADD.url);
    await expect(first).toHaveAttribute('target', '_blank');
    await expect(first).toHaveAccessibleName(`Watch on YouTube: ${ADD.line}`);
    for (const words of [ADD.hindi, ADD.line, '2:33']) await expect(first).toContainText(words);
    if (look.size === 'phone') await expectFitsPhone(page, '(list of videos)');
    await shot(page, `${look.size}-list`);

    const [tab] = await Promise.all([page.context().waitForEvent('page'), first.click()]);
    await expect(tab).toHaveURL(ADD.url);
    await tab.close();
    await see(first); // the list is still open, on the same page

    await page.keyboard.press('Escape');
    await expect(list(page)).toHaveCount(0);
    await expect(button(page)).toBeFocused();
  }

  // The cross closes it too, and "See all help videos" opens the card with all of them, on the screen.
  await button(page).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(list(page)).toHaveCount(0);
  await expect(button(page)).toBeFocused();
  for (const width of [1280, 360]) {
    await load(page, '/members', { width });
    await button(page).click();
    await page.getByTestId('page-videos-all').click();
    await expect(title(page)).toHaveText('Help and feedback');
    await expect(list(page)).toHaveCount(0);
    await expect(rows(card(page))).toHaveCount(ALL.length);
    await expect(page.getByTestId('all-videos-show')).toHaveText('Hide the videos');
    await expect(card(page).getByRole('heading', { level: 2 })).toBeInViewport({ ratio: 1 }); // in-view: the page opens at the card
    await expect(rows(card(page)).first()).toBeInViewport({ ratio: 1 }); // in-view: the first video too
    await shot(page, `see-all-${width}`);
  }
  await page.getByTestId('all-videos-show').click();
  await expect(rows(card(page))).toHaveCount(0);
  // Under this address the button has no way to where you already are.
  await button(page).click();
  await see(list(page));
  await expect(page.getByTestId('page-videos-all')).toHaveCount(0);
});

test('F685 one video, no video, other addresses of a page, and another page while the list is open', async ({ page }) => {
  await videos(page, ALL);
  await openApp(page);
  await startOnlineGym(page);
  await load(page, '/money', { lang: 'hinglish' });
  await button(page).click();
  await see(page.getByRole('dialog', { name: 'Is page ka help video' }));
  await expect(list(page)).toContainText('Video Hindi mein hai aur YouTube par khulta hai.');
  await load(page, '/money', { width: 1280 });
  await expect(button(page)).toHaveText('Help video');
  await load(page, '/money');
  await expect(button(page)).toHaveAccessibleName('Help video');
  await button(page).click();
  await see(page.getByRole('dialog', { name: 'Help video for this page' }));
  await expect(list(page)).toContainText('The video is in Hindi and opens on YouTube.');
  await expect(rows(list(page))).toHaveCount(1);

  // Another page closes the list; a page with no video has no button.
  await go(page, '/plans');
  await expect(title(page)).toHaveText('Plans');
  await expect(list(page)).toHaveCount(0);
  await expect(button(page)).toHaveCount(0);
  await go(page, '/money');
  await see(button(page));
  await expect(list(page)).toHaveCount(0);

  for (const address of ['/money/dues', '/members/f/expired', '/settings/app', '/settings/data']) {
    await go(page, address);
    await see(button(page));
  }
  // On Help and feedback itself there is no way to where you already are.
  await go(page, '/feedback');
  await expect(title(page)).toHaveText('Help and feedback');
  await button(page).click();
  await expect(rows(list(page))).toHaveCount(1);
  await expect(page.getByTestId('page-videos-all')).toHaveCount(0);
});

test('F685 nothing moves when the answer comes late; a page with no video is the same as before', async ({ page }) => {
  const web = await videos(page, ALL);
  await openApp(page);
  await startOnlineGym(page);
  for (const width of [320, 360, 1000, 1180, 1280]) {
    for (const path of ['/', '/members']) {
      let free;
      web.hold = new Promise((done) => { free = done; });
      await load(page, path, { width });
      await expect(button(page)).toHaveCount(0);
      const before = await titleBar(page);
      web.hold = null;
      free();
      await see(button(page));
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(await titleBar(page), `${path} at ${width}`).toEqual(before);
      // The button stands on the line of the title, also at 320 px.
      const [a, b] = [await title(page).boundingBox(), await button(page).boundingBox()];
      expect(Math.abs(a.y + a.height / 2 - b.y - b.height / 2), `${path} at ${width}`).toBeLessThan(8);
      if (width < 400) await expectFitsPhone(page, `(${path} with the button)`);
      if (width === 320) await shot(page, `narrow-${path === '/' ? 'today' : 'members'}`);
    }
  }
  await load(page, '/plans');
  const withList = await titleBar(page);
  web.answer = [];
  await answered(page, () => load(page, '/plans'));
  expect(await titleBar(page)).toEqual(withList);
});

test('F685 one member with a long name: the button stays on the screen', async ({ page }) => {
  const web = await videos(page, ALL);
  await openApp(page);
  await startOnlineGym(page);
  const name = 'Venkatanarasimha Rajagopal'; // 26 letters
  await addMember(page, { name, phone: '98290 11223' });
  await openMember(page, name);
  const path = await page.evaluate(() => window.location.hash.slice(1));
  for (const width of [320, 360, 1000, 1180, 1280]) {
    let free;
    web.hold = new Promise((done) => { free = done; });
    await load(page, path, { width });
    const before = await titleBar(page);
    web.hold = null;
    free();
    await see(button(page));
    // On a phone a long name may take a second line, once (design D2). On a computer nothing moves.
    if (width >= 1000) expect(await titleBar(page), `at ${width}`).toEqual(before);
    const box = await button(page).boundingBox();
    expect(box.x + box.width, `at ${width}`).toBeLessThanOrEqual(width);
    if (width < 400) await expectFitsPhone(page, `(one member at ${width})`);
    await shot(page, `member-${width}`);
  }
  await button(page).click();
  await expect(rows(list(page))).toHaveCount(2);
});

test('F685 the front desk: only videos of its own work', async ({ page, browser }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await videos(desk, [...ALL, V('expenses', ['/expenses'], 'Write down what the gym spends', 'Gym ka kharcha likho', 70)]);
  await signIn(desk, DESK.phone);
  await go(desk, '/members');
  await button(desk).click();
  await expect(rows(list(desk))).toHaveCount(2);
  await expect(desk.getByTestId('page-video-fix')).toHaveCount(0);
  // Automatic reminders: the desk may look, but its only video is about the owner's work. Expenses: not its page at all.
  for (const path of ['/messages/reminders', '/expenses']) {
    await go(desk, path);
    await expect(list(desk)).toHaveCount(0);
    await expect(button(desk)).toHaveCount(0);
  }
  await go(desk, '/feedback');
  await expect(desk.getByTestId('all-videos-show')).toHaveText('Show all 5 videos');
});

test('F685 the demo gym: no button, and our server is not asked', async ({ page }) => {
  const web = await videos(page, ALL);
  const refused = [];
  page.on('console', (m) => { if (m.text().includes('[demo] a request was refused') && m.text().includes('panel-videos')) refused.push(m.text()); });
  await openApp(page);
  await page.goto('./demo#/members');
  await see(page.getByRole('main').getByRole('heading', { name: 'Members', level: 1 }), { timeout: 20_000 });
  await go(page, '/money');
  await see(page.getByRole('main').getByRole('heading', { name: 'Money', level: 1 }));
  await expect(button(page)).toHaveCount(0);
  expect({ refused, asked: web.asked }).toEqual({ refused: [], asked: 0 });
});

test('F685 no answer: no button and no error; the next page asks again', async ({ page }) => {
  const web = await videos(page, 500);
  await openApp(page);
  await startOnlineGym(page);
  for (const answer of [500, 404, '<!doctype html><title>MettleUp</title>', 'none']) {
    web.answer = answer;
    const end = answer === 'none' ? page.waitForEvent('requestfailed', (r) => r.url().endsWith('/api/panel-videos')) : null;
    if (end) {
      await load(page, '/members');
      await end;
    } else await answered(page, () => load(page, '/members'));
    await expect(button(page)).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  }
  web.answer = ALL;
  await go(page, '/money');
  await see(button(page));
});

test('F685 no internet at the start, then it comes; internet lost later; a new video after one hour', async ({ page }) => {
  const web = await videos(page, 'none');
  await openApp(page);
  await startDemo(page);
  await go(page, '/members');
  await expect(title(page)).toHaveText('Members');
  await expect(button(page)).toHaveCount(0);

  // The route answers also while the browser is offline, so it changes between the two switches.
  await page.context().setOffline(true);
  web.answer = ALL;
  await page.context().setOffline(false);
  await see(button(page));

  await page.context().setOffline(true);
  await button(page).click();
  await see(list(page));
  await expect(list(page)).toContainText('You are offline. Connect to the internet to watch a video.');
  await shot(page, 'offline');
  await page.keyboard.press('Escape');
  await page.context().setOffline(false);

  // A new video for Plans: not asked again within the hour, and shown at the first page change after it.
  const asked = web.asked;
  web.answer = [...ALL, V('plans', ['/plans'], 'Make a plan and change its price', 'Plan banao aur uska daam badlo', 79)];
  await go(page, '/plans');
  await expect(title(page)).toHaveText('Plans');
  await expect(button(page)).toHaveCount(0);
  expect(web.asked).toBe(asked);
  await wait(page, 61 * 60_000);
  expect(web.asked, 'a panel that nobody uses asks nothing').toBe(asked);
  await go(page, '/money');
  await expect(title(page)).toHaveText('Money');
  await go(page, '/plans');
  await see(button(page));
  expect(web.asked).toBe(asked + 1);
});

test('F685 Hinglish: every line changes, the titles stay in Hindi letters', async ({ page }) => {
  await videos(page, ALL);
  await openApp(page);
  await startOnlineGym(page);
  await load(page, '/members', { lang: 'hinglish' });
  await button(page).click();
  await see(page.getByRole('dialog', { name: 'Is page ke help videos' }));
  for (const words of ['Videos Hindi mein hain aur YouTube par khulte hain.', 'Video nahi khul raha? Ho sakta hai aapka Wi-Fi YouTube block karta hai. Mobile data try karo.', 'Saare help videos dekho', ADD.hinglish, ADD.hindi])
    await expect(list(page)).toContainText(words);
  await expect(list(page)).not.toContainText(ADD.line);
  await expectFitsPhone(page, '(list of videos, Hinglish)');
  await shot(page, 'hinglish');

  await load(page, '/feedback', { lang: 'hinglish' });
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('Admin app ke help videos');
  await page.getByTestId('all-videos-show').click();
  await expect(card(page).getByRole('heading', { level: 3 })).toHaveText(['Aaj', 'Members', 'Ek member ka page', 'Automatic reminders', 'Settings', 'Help aur feedback']);
  await expect(page.getByTestId('all-videos-show')).toHaveText('Videos hide karo');
});

test('F685 Help and feedback: all videos, each once; three or fewer stand open; none: no card', async ({ page }) => {
  const web = await videos(page, ALL);
  await openApp(page);
  await startOnlineGym(page);
  await load(page, '/feedback');
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('Help videos for the admin app');
  await expect(rows(card(page))).toHaveCount(0);
  await expect(page.getByTestId('all-videos-show')).toHaveText('Show all 7 videos');
  await shot(page, 'all-closed', true);
  await page.getByTestId('all-videos-show').click();
  await expect(rows(card(page))).toHaveCount(7);
  await expect(card(page).getByRole('heading', { level: 3 })).toHaveText(['Today', 'Members', 'One member’s page', 'Automatic reminders', 'Settings', 'Help and feedback']);
  await expectFitsPhone(page, '(all videos)');
  await shot(page, 'all-open', true);
  await page.getByTestId('all-videos-show').click();
  await expect(rows(card(page))).toHaveCount(0);

  web.answer = [TODAY, ADD, FIX];
  await load(page, '/feedback');
  await expect(rows(card(page))).toHaveCount(3);
  await expect(page.getByTestId('all-videos-show')).toHaveCount(0);

  web.answer = [];
  await answered(page, () => load(page, '/feedback'));
  await see(page.getByLabel('Your message'));
  await expect(card(page)).toHaveCount(0);
});

test('F685 the real list with every film: the words fit on a small phone, English and Hinglish', async ({ page }) => {
  // As if every film were on YouTube. The links of this test are made up.
  await videos(page, PANEL_VIDEOS.map((v, i) => ({ ...v, url: `https://youtu.be/MadeUp_${String(i).padStart(4, '0')}` })));
  await openApp(page);
  await startOnlineGym(page);
  for (const [lang, width] of [['en', 360], ['hinglish', 320]]) {
    await load(page, '/members', { lang, width });
    await button(page).click();
    await expect(rows(list(page))).toHaveCount(PANEL_VIDEOS.filter((v) => v.pages.includes('/members')).length);
    await expectFitsPhone(page, `(the films of Members, ${lang})`);
    await shot(page, `real-members-${lang}`);
    await load(page, '/feedback', { lang, width });
    await page.getByTestId('all-videos-show').click();
    await expect(rows(card(page))).toHaveCount(PANEL_VIDEOS.length);
    await expectFitsPhone(page, `(all films, ${lang})`);
    await shot(page, `real-all-${lang}`, true);
  }
});

test('F685 the AI Assistant draws its own title: the button stands there too', async ({ page }) => {
  await videos(page, [...ALL, V('assistant', ['/assistant'], 'Ask the AI Assistant a question, or give it a job', 'AI Assistant se sawaal poochho, ya usse kaam karao', 68, true)]);
  const server = await openApp(page);
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_ai_wallet') return { ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5, packs: [], recent: [] };
    if (fn === 'owner_ai_tasks') return { ok: true, tasks: [] };
    return base(fn, args);
  };
  await startOnlineGym(page);
  for (const width of [360, 1280]) {
    await load(page, '/assistant', { width });
    await see(button(page));
    await expect(title(page)).toHaveAccessibleName('AI Assistant');
    const [a, b] = [await title(page).boundingBox(), await button(page).boundingBox()];
    expect(Math.abs(a.y + a.height / 2 - b.y - b.height / 2), `at ${width}`).toBeLessThan(8);
    if (width === 360) await expectFitsPhone(page, '(the AI Assistant with the button)');
    await shot(page, `assistant-${width}`);
  }
  await button(page).click();
  await expect(rows(list(page))).toHaveCount(1);
});

test('F685 a page with a new feature and a video: the dot first, then the button', async ({ page }) => {
  await videos(page, ALL);
  // 6 Nov 2026: members with a pass are a new feature of Members (e2e/newdots-uat.spec.mjs).
  await openApp(page, { time: new Date('2026-11-06T22:00:00+05:30') });
  await startOnlineGym(page);
  await go(page, '/members');
  await expect(title(page)).toHaveText('Members');
  await see(button(page));
  const dot = page.getByRole('main').locator('header').locator('[data-new-dot]');
  await expect(dot).toHaveCount(1);
  const [t, d, b] = [await title(page).boundingBox(), await dot.boundingBox(), await button(page).boundingBox()];
  expect(t.x + t.width).toBeLessThanOrEqual(d.x + 1);
  expect(d.x + d.width).toBeLessThanOrEqual(b.x + 6 + 1); // the button's touch area reaches 6 px to the left
  await shot(page, 'dot');
});
