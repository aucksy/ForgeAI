// R-866 G5/G6 (3 Dec 2026): the gym invite message ("what a new member is promised") on Settings -> Invite members.
// Owner decision 3 Dec 2026: "Keep the shop out" - the message names no shop.
// Pictures in e2e/.results/uat/r866-*.png (CI keeps them as dashboard-uat-pictures).
//
//  R866-1 small iPhone (iPhone SE size, 375 x 667, iPhone Safari's user agent, normal text): the Invite members screen,
//         the message card, and every control on it once: Send on WhatsApp (the exact message), Copy link, Copy message
//         (the exact text copied), Print poster, Download picture (its file name), Send join link on WhatsApp, Copy join
//         link, Download join poster, Back to Settings. (Make your web page: ONELINK-3 in onelink-uat.spec.mjs.)
//  R866-2 life events on the message card: turn the phone (landscape and back) and Home-and-back (the page hidden,
//         another tab in front, then shown again): the same message, nothing off the screen.
//  R866-3 a new person follows the invite link https://app.mettleup.fit/j/<CODE> (public/join.html, served the way the
//         Worker serves it): on an Android phone the button opens the app on "Join <gym>", and without the app falls
//         back to Google Play with the gym code in the install referrer; on an iPhone the page says what works today
//         and shows the gym code. The app side on a clean iPhone: apps/mobile/qa/ios-r866-new-person.yaml (ios.yml).
// The panel is drawn by Chromium at the iPhone's size: the cloud has no Safari for the panel. The real Safari on an
// iPhone simulator runs the phone app's flows (ios.yml, ios-r866-*.yaml).
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { addPlan, expectFitsPhone, openApp, see, startOnlineGym, TODAY } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PUB = new URL('../public/', import.meta.url);

const SE = { width: 375, height: 667 };
const SE_TURNED = { width: 667, height: 375 };
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36',
};
const LINK = 'https://app.mettleup.fit/j/QA0002';
const MESSAGE = [
  'Hi!',
  'Join Shakti Gym in the MettleUp app. The app is free: track your workouts, see your membership and send feedback to the gym.',
  '',
  'Tap to join:',
  LINK,
  '',
  'Gym code: QA0002',
];

async function shot(page, name, fullPage = false) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r866-${name}.png`, fullPage });
}

/** WhatsApp, the copy box and the print sheet are not opened: what they were given is kept. */
async function keepOutside(page) {
  await page.addInitScript(() => {
    window.__opened = [];
    window.__copied = [];
    window.__printed = 0;
    window.open = (u) => {
      window.__opened.push(String(u));
      return null;
    };
    window.print = () => {
      window.__printed += 1;
    };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (t) => {
          window.__copied.push(String(t));
        },
      },
    });
  });
}
const lastWhatsApp = async (page) => {
  const u = await page.evaluate(() => window.__opened.at(-1));
  return decodeURIComponent(new URL(u).searchParams.get('text') ?? '');
};
const lastCopied = (page) => page.evaluate(() => window.__copied.at(-1));

/** An online gym with one plan, "Become a member" ready (0077), gym web pages off (today's setting). */
async function gymReady(page) {
  await page.context().route('**/api/switches', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, joinPay: false, aiCharge: false }) }),
  );
  await keepOutside(page);
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
  await page.route(/\/rest\/v1\/rpc\/self_join_preview/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ gymName: 'Shakti Gym', joinCode: server.gym.joinCode, brand: {}, closed: false, today: TODAY, lastDay: '2026-11-16', plans: [{ id: 'm', name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 50000, totalP: 200000 }] }),
    }),
  );
  return server;
}

async function openInvite(page) {
  await page.goto('./#/settings/invite');
  await expect(page.getByRole('heading', { name: 'Invite members', level: 1 })).toBeVisible({ timeout: 15_000 });
}

const messageBox = (page) => page.getByRole('main').locator('pre');

test.describe('R866 Invite members on a small iPhone', () => {
  test.use({ viewport: SE, userAgent: UA.iphone, isMobile: true, hasTouch: true });

  test('R866-1 the message card and every control on Invite members, once', async ({ page }) => {
    test.setTimeout(150_000);
    await gymReady(page);
    await page.reload();
    await openInvite(page);
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { name: 'Your gym’s link' })).toBeVisible();
    await expect(main).toContainText(LINK);
    await expectFitsPhone(page, 'on Invite members, iPhone SE');
    await shot(page, 'iphone-se-1-top');

    // The message card: the exact words a member gets, no shop (owner, 3 Dec 2026).
    await expect(main.getByRole('heading', { name: 'The message members get' })).toBeVisible();
    await expect(messageBox(page)).toHaveText(MESSAGE.join('\n'));
    await expect(messageBox(page)).not.toContainText(/shop/i);
    await messageBox(page).scrollIntoViewIfNeeded();
    await shot(page, 'iphone-se-2-message-card');

    // Send on WhatsApp: WhatsApp opens with exactly the message on the card.
    await main.getByRole('button', { name: 'Send on WhatsApp', exact: true }).tap();
    expect((await lastWhatsApp(page)).split('\n')).toEqual(MESSAGE);

    // Copy link / Copy message: what lands on the clipboard, and the line that says so.
    await main.getByRole('button', { name: 'Copy link', exact: true }).tap();
    await expect(page.getByText('Link copied.')).toBeVisible();
    expect(await lastCopied(page)).toBe(LINK);
    await main.getByRole('button', { name: 'Copy message', exact: true }).tap();
    await expect(page.getByText('Message copied.')).toBeVisible();
    expect(await lastCopied(page)).toBe(MESSAGE.join('\n'));
    await shot(page, 'iphone-se-3-message-copied');

    // The front-desk poster: Print poster opens the print, Download picture saves invite-poster-<CODE>.png.
    const poster = main.getByTestId('poster-perks').first();
    await poster.scrollIntoViewIfNeeded();
    // R-1053 (owner pick 14 Dec 2026): the Ember poster's reasons to scan.
    await expect(poster).toContainText('Free workout tracking app');
    await expect(poster).toContainText('Manage your membership');
    await expect(poster).not.toContainText('Check in with your phone');
    // The whole sheet carries the gym's own join code.
    await expect(main.getByTestId('member-poster').first()).toContainText('QA0002');
    await page.waitForTimeout(300);
    await poster.screenshot({ path: `${DIR}/r866-iphone-se-4a-poster-perks.png` });
    await main.getByRole('button', { name: 'Print poster', exact: true }).tap();
    expect(await page.evaluate(() => window.__printed)).toBe(1);
    const pic = page.waitForEvent('download');
    const downloadBtn = main.getByTestId('member-poster-download');
    await expect(downloadBtn).toHaveText('Download picture');
    await downloadBtn.tap();
    expect((await pic).suggestedFilename()).toBe('invite-poster-QA0002.png');
    await expect(page.getByText('Poster saved as a picture.')).toBeVisible();
    await shot(page, 'iphone-se-4-poster');

    // The join link card (pages off): its WhatsApp message, Copy join link, Download join poster.
    await expect(main.getByRole('heading', { name: 'Your gym’s join link' })).toBeVisible({ timeout: 15_000 });
    await main.getByRole('button', { name: 'Send join link on WhatsApp', exact: true }).tap();
    expect((await lastWhatsApp(page)).split('\n')).toEqual(['Hi!', 'Become a member of Shakti Gym online. Pick a plan and send your details. You pay at the gym desk.', '', 'Open this link to join:', 'https://app.mettleup.fit/m/QA0002']);
    await main.getByRole('button', { name: 'Copy join link', exact: true }).tap();
    expect(await lastCopied(page)).toBe('https://app.mettleup.fit/m/QA0002');
    const joinPic = page.waitForEvent('download');
    await main.getByRole('button', { name: 'Download join poster', exact: true }).tap();
    expect((await joinPic).suggestedFilename()).toBe('join-online-poster-QA0002.png');
    await expectFitsPhone(page, 'on Invite members, join card, iPhone SE');
    await shot(page, 'iphone-se-5-join-card');

    // Back to Settings.
    await page.evaluate(() => window.scrollTo(0, 0));
    await main.getByRole('button', { name: 'Back to Settings', exact: true }).tap();
    await expect(page).toHaveURL(/#\/settings$/);
  });

  test('R866-2 life events on the message card: turn the phone, Home and back', async ({ page, context }) => {
    test.setTimeout(150_000);
    await gymReady(page);
    await page.reload();
    await openInvite(page);
    await messageBox(page).scrollIntoViewIfNeeded();
    await expect(messageBox(page)).toHaveText(MESSAGE.join('\n'));

    // Turn the phone sideways: the same message, nothing wider than the screen; then upright again.
    await page.setViewportSize(SE_TURNED);
    await messageBox(page).scrollIntoViewIfNeeded();
    await expect(messageBox(page)).toHaveText(MESSAGE.join('\n'));
    await expectFitsPhone(page, 'on Invite members, turned');
    await shot(page, 'life-1-turned');
    await page.setViewportSize(SE);
    await messageBox(page).scrollIntoViewIfNeeded();
    await expect(messageBox(page)).toHaveText(MESSAGE.join('\n'));
    await expectFitsPhone(page, 'on Invite members, upright again');
    await shot(page, 'life-2-upright-again');

    // Home and back: the page is hidden while another app (here another tab) is in front, then shown again.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const other = await context.newPage();
    await other.setContent('<p>Another app</p>');
    await other.bringToFront();
    await page.waitForTimeout(1500);
    await page.bringToFront();
    await other.close();
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByRole('heading', { name: 'Invite members', level: 1 })).toBeVisible();
    await expect(messageBox(page)).toHaveText(MESSAGE.join('\n'));
    // The card still works after coming back.
    await page.getByRole('main').getByRole('button', { name: 'Copy message', exact: true }).tap();
    expect(await lastCopied(page)).toBe(MESSAGE.join('\n'));
    await shot(page, 'life-3-home-and-back');
  });
});

// ---------------------------------------------------------------- R-1013 the hint under the gym's link

test.describe('R-1013 the hint under the gym’s link on a small iPhone', () => {
  test.use({ viewport: SE, userAgent: UA.iphone, isMobile: true, hasTouch: true });

  test('R-1013 the hint says where Android goes without the app, in English and Hinglish', async ({ page }) => {
    test.setTimeout(120_000);
    await gymReady(page);
    await page.reload();
    await openInvite(page);
    const main = page.getByRole('main');
    const HINT_EN = 'A member taps it on their phone. The MettleUp app opens on “Join Shakti Gym”. One more tap and they are in. No app yet: on Android the link gets it from Google Play, and your gym opens by itself after install. On an iPhone the link opens TestFlight, Apple’s free app for apps that are not in the App Store yet. They install MettleUp there, then tap your link again. Gym not showing in their app? Give them code QA0002.';
    const hint = main.locator('p', { hasText: HINT_EN.split('. ')[0] });
    await expect(hint).toHaveText(HINT_EN);
    await expect(main).not.toContainText('the link shows how to get it');
    await hint.scrollIntoViewIfNeeded();
    await expectFitsPhone(page, 'on Invite members, the hint');
    await shot(page, 'r1013-hint-english');

    await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'hinglish'));
    await page.reload();
    await see(page.getByRole('heading', { name: 'Members ko bulao', level: 1 }), { timeout: 15_000 });
    const HINT_HI = 'Member apne phone par ise tap kare. MettleUp app “Join Shakti Gym” par khulegi. Ek aur tap aur woh jud jayenge. App nahi hai: Android par link Google Play se app dilata hai, aur install ke baad aapka gym apne aap khulta hai. iPhone par link TestFlight kholta hai. Yeh Apple ki free app hai, un apps ke liye jo abhi App Store mein nahi hain. Member wahan MettleUp install kare, phir aapke link par dobara tap kare. App mein gym nahi dikh raha? Unhe code QA0002 dein.';
    // The finder and the check read one string, so new words can never leave the finder on the old ones
    // (CI run 48949559252: the finder kept the old first sentence and found nothing).
    const hintHi = main.locator('p', { hasText: HINT_HI.split('. ')[0] });
    await expect(hintHi).toHaveText(HINT_HI);
    await hintHi.scrollIntoViewIfNeeded();
    await expectFitsPhone(page, 'on Invite members, the hint, Hinglish');
    await shot(page, 'r1013-hint-hinglish');
  });
});

// ---------------------------------------------------------------- R866-3 the new person and the link

const JOIN_GYM = { gymName: 'Shakti Gym', joinCode: 'QA0002', brand: { accent: '#0E7C66' } };
const PLAY_FOR_GYM = 'https://play.google.com/store/apps/details?id=com.mettleup.app&referrer=gym%3DQA0002';

/** app.mettleup.fit/j/<CODE> as the Worker serves it (public/join.html with window.__GYM__ and window.__APP__). */
async function serveLink(context, device) {
  const stores = [];
  await context.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await context.route('https://hdxzqbdiokjklnypfisq.supabase.co/rest/v1/rpc/self_join_preview', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...JOIN_GYM, closed: false, plans: [] }) }),
  );
  await context.route(/^https:\/\/(play\.google\.com|apps\.apple\.com)\//, (r) => {
    stores.push(r.request().url());
    return r.fulfill({ status: 200, contentType: 'text/html', body: '<p>Store</p>' });
  });
  await context.route(/^https:\/\/app\.mettleup\.fit\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const html = (f) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(new URL(f, PUB)) });
    if (/^\/j\/[A-Za-z0-9]{6}$/.test(path)) return html('join.html');
    if (path === '/vendor/qrcode-generator-2.0.4.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(new URL('vendor/qrcode-generator-2.0.4.js', PUB)) });
    if (path === '/brand/mark.svg') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: readFileSync(new URL('brand/mark.svg', PUB)) });
    return route.fulfill({ status: 404, body: 'Not found' });
  });
  await context.addInitScript(
    ([gym, app]) => {
      window.__GYM__ = gym;
      window.__APP__ = app;
    },
    [JOIN_GYM, { device, play: 'https://play.google.com/store/apps/details?id=com.mettleup.app', appStore: '' }],
  );
  return stores;
}

test('R866-3 a new person taps the invite link: Android without the app goes to Play with the gym code; iPhone sees no code', async ({ browser }) => {
  const errors = [];
  // Android, no app yet: the button opens the app on "Join Shakti Gym"; without the app, Play with gym=QA0002.
  const android = await browser.newContext({ userAgent: UA.android, viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true, locale: 'en-IN', deviceScaleFactor: 2 });
  const aStores = await serveLink(android, 'android');
  const a = await android.newPage();
  a.on('pageerror', (e) => errors.push(e.message));
  await a.goto(LINK);
  await expect(a.locator('#title')).toHaveText('Join Shakti Gym on MettleUp');
  const open = a.locator('#open');
  await expect(open).toBeVisible();
  const href = await open.getAttribute('href');
  expect(href).toMatch(/^intent:\/\/j\/QA0002#Intent;scheme=mettleup;package=com\.mettleup\.app;/);
  // R-911: without the app Chrome goes straight to Google Play with the gym code (no old-app try, no extra page).
  expect(decodeURIComponent(/S\.browser_fallback_url=([^;]+);/.exec(href)?.[1] ?? '')).toBe(PLAY_FOR_GYM);
  await expect(a.locator('body')).not.toContainText('QA0002');
  await expectFitsPhone(a, 'on the invite link page, Android');
  await a.waitForTimeout(300);
  await a.screenshot({ path: `${DIR}/r866-new-1-link-android.png`, fullPage: true });
  // A Join tap that leaves the page in front (no app, a browser that ignores the app link): ~2 seconds later the
  // Google Play link shows, with the gym code in the install referrer. Hidden before the tap.
  await expect(a.locator('#play-late')).toBeHidden();
  // Headless Chromium never finishes an intent:// navigation and then hangs every later tap. This step is about a
  // browser that ignores the app link, so the tap's navigation is held back; the page's own tap handler still runs.
  // (The intent link itself is checked above.)
  await open.evaluate((el) => el.addEventListener('click', (e) => e.preventDefault()));
  await open.tap({ noWaitAfter: true });
  await expect(a.locator('#play-late')).toBeVisible({ timeout: 5000 });
  await expect(a.locator('#play-late')).toHaveAttribute('href', PLAY_FOR_GYM);
  await a.waitForTimeout(300);
  await a.screenshot({ path: `${DIR}/r866-new-2-no-app-android.png`, fullPage: true });
  await a.locator('#play-late').tap();
  await expect.poll(() => aStores.length).toBe(1);
  expect(aStores[0]).toBe(PLAY_FOR_GYM);
  await android.close();

  // iPhone (small): what works today, no gym code, nothing sent to a store by itself.
  const iphone = await browser.newContext({ userAgent: UA.iphone, viewport: SE, isMobile: true, hasTouch: true, locale: 'en-IN', deviceScaleFactor: 2 });
  const iStores = await serveLink(iphone, 'ios');
  const i = await iphone.newPage();
  i.on('pageerror', (e) => errors.push(e.message));
  await i.goto(LINK);
  await expect(i.locator('#iphone')).toBeVisible();
  await expect(i.locator('body')).not.toContainText('QA0002');
  await expectFitsPhone(i, 'on the invite link page, iPhone SE');
  await i.waitForTimeout(300);
  await i.screenshot({ path: `${DIR}/r866-new-3-link-iphone-se.png`, fullPage: true });
  expect(iStores).toEqual([]);
  await iphone.close();
  expect(errors).toEqual([]);
});
