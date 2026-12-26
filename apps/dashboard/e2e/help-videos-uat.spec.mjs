// R-1212 (panel part of R-1334, openspec help-videos-in-panel): the Hindi help videos on "Help and feedback", on the real page
// against the pretend gym server. /api/videos is answered here; the real one is tested in deploy/panel.
// Pictures go to e2e/.results/uat/help-videos-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, addDeskPerson, expectFitsPhone, installQuestions, open, openApp, secondPhone, see, signIn, startDemo, startOnlineGym, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 120_000 });
test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });

const JOIN = 'https://youtu.be/AbCdEfGhIjK';
const WORKOUT = 'https://www.youtube.com/watch?v=LmNoPqRsTuV';
const BOTH = { join: JOIN, workout: WORKOUT };
const card = (page) => page.getByTestId('help-videos');

/** What /api/videos answers; `web.answer` can be changed while the page is open. 'none' = no internet. */
async function videos(page, answer) {
  const web = { answer, asked: 0 };
  await page.route('**/api/videos', (route) => {
    web.asked += 1;
    const a = web.answer;
    if (a === 'none') return route.abort('internetdisconnected');
    if (typeof a === 'number') return route.fulfill({ status: a, contentType: 'application/json', body: '{"error":"no"}' });
    if (typeof a === 'string') return route.fulfill({ status: 200, contentType: 'text/html', body: a });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(a) });
  });
  return web;
}

async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/help-videos-${name}.png`, fullPage: true, animations: 'disabled' });
}

/** Help and feedback, loaded new in this size, these colours and this language. */
async function helpPage(page, { width = 360, theme = 'dark', lang = 'en' } = {}) {
  await page.setViewportSize({ width, height: 800 });
  await page.evaluate(
    ([mode, words]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      localStorage.setItem('forgeai.lang.v1', words);
      window.location.hash = '/feedback';
    },
    [theme, lang],
  );
  await page.reload();
  await see(page.getByRole('main').locator('textarea').first());
}

/** The message of a "Send to a member on WhatsApp" link. */
async function whatsAppText(link) {
  const href = new URL(await link.getAttribute('href'));
  expect(href.origin + href.pathname).toBe('https://wa.me/');
  return href.searchParams.get('text');
}

test('R-1212 both videos: two rows, the right links, the typed message stays; phone and computer', async ({ page }) => {
  await videos(page, BOTH);
  await openApp(page);
  await startOnlineGym(page);
  for (const look of [{ size: 'phone', width: 360, theme: 'dark' }, { size: 'computer', width: 1280, theme: 'light' }]) {
    await helpPage(page, look);
    const box = card(page);
    await see(box);
    await expect(box.getByRole('heading', { level: 2 })).toHaveText('Hindi videos for new members');
    await expect(box.getByRole('heading', { level: 3 })).toHaveText(['ऐप में जिम कैसे जॉइन करें', 'ऐप में पहला वर्कआउट कैसे शुरू करें']);
    await expect(box).toContainText('How to join the gym in the app');
    await expect(box).toContainText('How to start the first workout');

    const watchJoin = page.getByTestId('help-video-watch-join');
    const watchWorkout = page.getByTestId('help-video-watch-workout');
    const sendJoin = page.getByTestId('help-video-send-join');
    const sendWorkout = page.getByTestId('help-video-send-workout');
    await expect(watchJoin).toHaveAttribute('href', JOIN);
    await expect(watchWorkout).toHaveAttribute('href', WORKOUT);
    expect(await whatsAppText(sendJoin)).toBe(`MettleUp ऐप में अपना जिम कैसे जॉइन करें? इस हिंदी वीडियो में देखें:\n${JOIN}`);
    expect(await whatsAppText(sendWorkout)).toBe(`MettleUp ऐप में पहला वर्कआउट कैसे शुरू करें? इस हिंदी वीडियो में देखें:\n${WORKOUT}`);
    await see(box.getByRole('link', { name: 'Watch on YouTube: How to join the gym in the app' }));
    await see(box.getByRole('link', { name: 'Send to a member on WhatsApp: How to start the first workout' }));
    for (const link of [watchJoin, watchWorkout, sendJoin, sendWorkout]) {
      await expect(link).toHaveAttribute('target', '_blank');
      expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }

    // The card stands under the button "Send" and above "Your questions".
    const at = async (l) => (await l.boundingBox()).y;
    expect(await at(box)).toBeGreaterThan(await at(page.getByRole('button', { name: 'Send', exact: true })));
    expect(await at(box)).toBeLessThan(await at(page.getByRole('heading', { name: 'Your questions' })));
    if (look.size === 'phone') await expectFitsPhone(page, '(help videos)');
    await shot(page, look.size);

    // "Watch on YouTube" opens a new tab; the panel stays with the typed message.
    await page.context().route('https://youtu.be/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>video</title>' }));
    await page.getByLabel('Your message').fill('How do I add a member?');
    const [tab] = await Promise.all([page.context().waitForEvent('page'), watchJoin.click()]);
    await expect(tab).toHaveURL(JOIN);
    await tab.close();
    await expect(page.getByLabel('Your message')).toHaveValue('How do I add a member?');

    // "Send to a member on WhatsApp": WhatsApp opens in a new tab with the message and nobody picked; the panel stays.
    await page.context().route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>chat</title>' }));
    const [chat] = await Promise.all([page.context().waitForEvent('page'), sendWorkout.click()]);
    await expect(chat).toHaveURL(/^https:\/\/wa\.me\/\?text=/);
    expect(new URL(chat.url()).searchParams.get('text')).toBe(`MettleUp ऐप में पहला वर्कआउट कैसे शुरू करें? इस हिंदी वीडियो में देखें:\n${WORKOUT}`);
    await chat.close();
    await expect(page.getByLabel('Your message')).toHaveValue('How do I add a member?');
  }
});

test('R-1212 one video: one row; no video, an error, a page or another site: no card', async ({ page }) => {
  const web = await videos(page, { join: JOIN, workout: '' });
  await openApp(page);
  await startOnlineGym(page);
  await helpPage(page);
  await see(page.getByTestId('help-video-watch-join'));
  await expect(page.getByTestId('help-video-watch-workout')).toHaveCount(0);
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('Hindi video for new members');
  await expect(card(page)).toContainText('Watch the video yourself, or send it to a member who needs help.');
  await shot(page, 'one');

  for (const answer of [{ join: '', workout: '' }, 404, 500, '<!doctype html><title>MettleUp</title>', { join: 'https://example.com/video', workout: 'http://youtu.be/AbCdEfGhIjK' }]) {
    web.answer = answer;
    const answered = page.waitForResponse('**/api/videos');
    await helpPage(page);
    await (await answered).finished();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await see(page.getByRole('heading', { name: 'Your questions' }));
    await expect(card(page)).toHaveCount(0);
    // Nothing tells the desk of an error: the page is as it was before the videos.
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('main')).not.toContainText(/video/i);
    if (answer === 500) await shot(page, 'server-error');
  }
  await shot(page, 'none');
});

test('R-1212 a gym kept in one browser: no internet, no card; it comes with the internet, and stays when it drops', async ({ page }) => {
  const web = await videos(page, 'none');
  await openApp(page);
  await startDemo(page);
  const failed = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/api/videos'));
  await open(page, 'Help and feedback');
  await failed;
  await expect(card(page)).toHaveCount(0);

  // The route answers also while the browser is offline, so it changes between the two switches.
  await page.context().setOffline(true);
  web.answer = BOTH;
  await page.context().setOffline(false);
  await see(card(page));

  web.answer = 'none';
  await page.context().setOffline(true);
  await wait(page, 16_000);
  await see(card(page));
  await page.context().setOffline(false);
});

test('R-1212 an online gym: without internet the page goes, as before; the page and the card come back', async ({ page }) => {
  await videos(page, BOTH);
  const server = await openApp(page);
  await startOnlineGym(page);
  await open(page, 'Help and feedback');
  await see(card(page));

  await page.context().setOffline(true);
  server.disconnect();
  await wait(page, 16_000); // the panel's own look every 15 seconds finds no internet
  await see(page.getByText('Help and feedback needs the internet'), { timeout: 20_000 });
  await expect(card(page)).toHaveCount(0);

  server.reconnect();
  await page.context().setOffline(false);
  await wait(page, 16_000);
  await see(card(page), { timeout: 20_000 });
  await see(page.getByLabel('Your message'));
});

test('R-1212 Hinglish: the words change, the big lines stay in Hindi letters', async ({ page }) => {
  await videos(page, BOTH);
  await openApp(page);
  await startOnlineGym(page);
  await helpPage(page, { lang: 'hinglish' });
  const box = card(page);
  await see(box);
  await expect(box.getByRole('heading', { level: 2 })).toHaveText('Naye members ke liye Hindi videos');
  await expect(box.getByRole('heading', { level: 3 })).toHaveText(['ऐप में जिम कैसे जॉइन करें', 'ऐप में पहला वर्कआउट कैसे शुरू करें']);
  await expect(box).toContainText('App mein gym kaise join karein');
  await expect(page.getByTestId('help-video-send-join')).toHaveText('Member ko WhatsApp par bhejo');
  await expectFitsPhone(page, '(help videos, Hinglish)');
  await shot(page, 'hinglish');
});

test('R-1212 the front desk sees the card too', async ({ page, browser }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await videos(desk, BOTH);
  await signIn(desk, DESK.phone);
  await open(desk, 'Help and feedback');
  await see(card(desk));
  await expect(desk.getByTestId('help-video-send-workout')).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/);
  await shot(desk, 'desk');
});

test('R-1212 a trainer sees the card too', async ({ page, browser }) => {
  const server = await openApp(page);
  const qs = installQuestions(server);
  qs.on = true;
  await startOnlineGym(page);
  await addDeskPerson(page);
  qs.trainers.add(DESK.name);
  const trainer = await secondPhone(browser, server);
  await videos(trainer, BOTH);
  await signIn(trainer, DESK.phone);
  // A front-desk person without the tick reads "Only trainers and the owner see this" here.
  await trainer.evaluate(() => { window.location.hash = '/trainer'; });
  await see(trainer.getByText('The owner gives you members on each member’s page. They show here once they use the MettleUp app.', { exact: true }), { timeout: 15_000 });
  await open(trainer, 'Help and feedback');
  await see(card(trainer));
  await expect(trainer.getByTestId('help-video-watch-join')).toHaveAttribute('href', JOIN);
  await expect(trainer.getByTestId('help-video-send-workout')).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/);
  await shot(trainer, 'trainer');
});

test('R-1212 the demo gym sees the card', async ({ page }) => {
  await videos(page, BOTH);
  await openApp(page);
  await startDemo(page);
  await open(page, 'Help and feedback');
  await see(card(page));
});

test('R-1212 the sales demo: the page stays closed, and there is no card', async ({ page }) => {
  await videos(page, BOTH);
  await openApp(page);
  await page.goto('./demo#/feedback');
  await see(page.getByText('This works in your own gym'));
  await expect(card(page)).toHaveCount(0);
});
