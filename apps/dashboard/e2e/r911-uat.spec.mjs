// R-911 UAT (owner, 5 Dec 2026: "Yes, build it" for the minimal gym link board https://claude.ai/artifact/PrceXXGstz6nuWrwqdGCqx,
// the gym code taken off; "Yes, all 3" and "Yes, both" for the follow-ups). Pictures for a person to read:
// e2e/.results/uat/r911-*.png (CI keeps them as dashboard-uat-pictures).
// R-917 (owner, 5 Dec 2026): the second language is Hinglish (Hindi in Latin letters), button "Hinglish" / "English",
// saved as 'hinglish'; an older saved 'hi' opens in Hinglish.
//  R911-1 the gym link /j/<CODE> on Android: one language at a time, the switch kept across a reload, Hinglish first on a Hindi
//         phone, no gym code until "Gym not showing in the app?" is tapped, Join's no-app way = Google Play with the gym,
//         the Google Play link 2 s after a tap that left the page in front, "Become a member" only for an open gym.
//  R911-2 the other states: iPhone ("iPhone app coming soon"), computer (QR + Google Play with the gym), wrong link, the gym
//         server not answering (Join still works), each in English and Hinglish, at 390 px and on a computer.
//  R911-3 the check-in poster page and the app page: one language, the switch, the check-in Play link carries the gym; an
//         iPhone sees how to get the app from TestFlight or the App Store (R-1239, F595).
//  R1334-1 the row "how to join" in Hindi (a YouTube video): each state with it and without it, pictures r1334-*.
//  R911-4 (F480, R-1220) a phone whose browser asks for computer pages, a scanner's own view, and who must keep the old page.
// The page words and links are pinned word for word in deploy/panel/linkPages.test.mjs.
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { expectFitsPhone, see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PUB = new URL('../public/', import.meta.url);

const PLAY = 'https://play.google.com/store/apps/details?id=com.mettleup.app';
const PLAY_QA = `${PLAY}&referrer=gym%3DQA0002`;
const LINK = 'https://app.mettleup.fit/j/QA0002';
const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  // F480: Android Chrome in computer mode, a scanner's own view, Instagram on Android, an iPhone in computer mode.
  computerMode: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
  scanner: 'Mozilla/5.0 (Linux; Android 13; RMX3630 Build/TP1A.220905.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.146 Mobile Safari/537.36',
  instagram: 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.102 Mobile Safari/537.36 Instagram 356.0.0.41.101 Android',
  oldChrome: 'Mozilla/5.0 (Linux; Android 9; Pixel 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/69.0.3497.100 Mobile Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
};
const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 900 };
const GYM = { gymName: 'Shakti Gym', joinCode: 'QA0002', brand: { accent: '#0E7C66' } };
const OPEN = { ...GYM, closed: false, plans: [{ id: 'p1', name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 0, totalP: 150000 }] };
const DEVANAGARI = /[ऀ-ॿ]/;

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r911-${name}.png`, fullPage: true });
}

/**
 * app.mettleup.fit as the Worker serves it. `gym`: written in as window.__GYM__ (null = a wrong code; undefined = not
 * written, the page asks the gym server, which answers `preview`). `selfJoin`: the self_join_preview answer.
 */
async function serve(context, opts) {
  const { device, selfJoin = OPEN, preview = 200, appStore = '', iphone = '', inApp, video } = opts;
  // `gym: undefined` must stay undefined (the page asks the gym server): a destructuring default would swap in GYM.
  const gym = 'gym' in opts ? opts.gym : GYM;
  const stores = [];
  await context.route('https://hdxzqbdiokjklnypfisq.supabase.co/rest/v1/rpc/self_join_preview', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(selfJoin) }),
  );
  await context.route('https://hdxzqbdiokjklnypfisq.supabase.co/rest/v1/rpc/gym_preview', (r) =>
    preview === 200 ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(GYM) }) : r.fulfill({ status: preview, body: 'down' }),
  );
  await context.route(/^https:\/\/(play\.google\.com|apps\.apple\.com|testflight\.apple\.com)\//, (r) => {
    stores.push(r.request().url());
    return r.fulfill({ status: 200, contentType: 'text/html', body: '<p>Store</p>' });
  });
  await context.route(/^https:\/\/app\.mettleup\.fit\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const html = (f) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(new URL(f, PUB)) });
    if (/^\/j\/[A-Za-z0-9]{6}$/.test(path)) return html('join.html');
    if (/^\/c\/[A-Za-z0-9]{6}$/.test(path)) {
      // Headless Chromium hangs on an app address, so the page's own jump to the older app is only written down (F480).
      const jump = 'location.replace(oldApp)';
      const text = readFileSync(new URL('checkin.html', PUB), 'utf8');
      if (text.split(jump).length !== 2) throw new Error(`checkin.html must hold ${jump} once`);
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: text.replace(jump, '(window.__jumped = oldApp)') });
    }
    if (path === '/app') return html('get-app.html');
    if (path === '/vendor/qrcode-generator-2.0.4.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(new URL('vendor/qrcode-generator-2.0.4.js', PUB)) });
    if (path === '/brand/mark.svg') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: readFileSync(new URL('brand/mark.svg', PUB)) });
    return route.fulfill({ status: 404, body: 'Not found' });
  });
  await context.addInitScript(
    ([g, app, writeGym, link]) => {
      if (writeGym) window.__GYM__ = g;
      if (link) window.__VIDEO__ = link; // R-1334: the Worker writes it only when the video is ready
      window.__APP__ = app;
    },
    [gym === undefined ? null : gym, { device, play: PLAY, appStore, iphone, inApp }, gym !== undefined, video],
  );
  return stores;
}

async function as(browser, ua, { viewport = PHONE, locale = 'en-IN', touch = true } = {}) {
  return browser.newContext({ userAgent: ua, viewport, isMobile: viewport.width < 800, hasTouch: touch, locale, deviceScaleFactor: 2 });
}

/** What a person reads on the page (the language button aside). */
const readText = (page) => page.evaluate(() => {
  const b = document.getElementById('lang');
  const was = b ? b.textContent : '';
  if (b) b.textContent = '';
  const t = document.body.innerText;
  if (b) b.textContent = was;
  return t;
});

// Hinglish words (Hindi in Latin letters) and English-only words that never appear in a Hinglish line.
const HINGLISH = /\b(karein|lein|nahi|aapka|aapke|apna|apne|mein|par|hai|hain|jald)\b/i;
const ENGLISH_ONLY = /\b(the|your|with|until|when|and|from|this|can)\b/i;

/**
 * One language on screen: English = no Devanagari, no Hinglish words; Hinglish = no Devanagari, Hinglish words and no
 * English sentence (brand and store names aside).
 */
async function expectOneLanguage(page, lang, where) {
  const text = await readText(page);
  expect(DEVANAGARI.test(text), `no Hindi script on the page ${where}:\n${text}`).toBe(false);
  if (lang === 'en') expect(/\b(karein|lein|nahi|aapka|aapke)\b/i.test(text), `no Hinglish on the English page ${where}:\n${text}`).toBe(false);
  else {
    const rest = text.replace(/GET IT ON|Download on the|Get it on Google Play/gi, '');
    expect(HINGLISH.test(rest), `Hinglish on the Hinglish page ${where}:\n${text}`).toBe(true);
    expect(ENGLISH_ONLY.test(rest), `no English sentence on the Hinglish page ${where}:\n${text}`).toBe(false);
  }
}

test('R911-1 the gym link on Android: one language, the switch, no gym code until asked, Google Play with the gym', async ({ browser }) => {
  const errors = [];
  const c = await as(browser, UA.android);
  const stores = await serve(c, { device: 'android' });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(LINK);
  await expect(p.locator('#title')).toHaveText('Join Shakti Gym on MettleUp');
  await expect(p.locator('#open')).toHaveText('Join in the app');
  await expect(p.locator('#lang')).toHaveText('Hinglish');
  await expectOneLanguage(p, 'en', 'Android');
  // No gym code anywhere until "Gym not showing in the app?" is tapped.
  expect(await readText(p)).not.toContain('QA0002');
  await expect(p.locator('#code')).toBeHidden();
  // Join: the app; without it, Google Play with the gym (no bounce back to this page).
  const href = await p.locator('#open').getAttribute('href');
  expect(href).toMatch(/^intent:\/\/j\/QA0002#Intent;scheme=mettleup;package=com\.mettleup\.app;/);
  expect(decodeURIComponent(/S\.browser_fallback_url=([^;]+);/.exec(href)?.[1] ?? '')).toBe(PLAY_QA);
  await see(p.locator('#become-wrap'));
  await expect(p.locator('#become')).toHaveAttribute('href', '/m/QA0002');
  await expectFitsPhone(p, 'gym link, Android');
  await shot(p, 'link-android-en');

  // The code help line, once tapped.
  await p.locator('#codehelp-toggle').tap();
  await see(p.locator('#code'));
  await expect(p.locator('#code')).toHaveText('QA0002');
  await expect(p.locator('#codehelp-panel')).toContainText('Open the MettleUp app and finish the first steps. Tap "Gym", tap "Type a gym code", type this code, and tap "Next":');
  await shot(p, 'link-android-en-code-help-open');

  // A tap that leaves the page in front (a browser that ignores the app link): Google Play with the gym after ~2 s.
  await expect(p.locator('#play-late')).toBeHidden();
  // Headless Chromium never finishes an intent:// navigation and then hangs every later tap. This step is about a
  // browser that ignores the app link, so the tap's navigation is held back; the page's own tap handler still runs.
  // (The intent link itself is checked above.)
  await p.locator('#open').evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await p.locator('#open').tap({ noWaitAfter: true });
  await see(p.locator('#play-late'));
  await expect(p.locator('#play-late')).toHaveAttribute('href', PLAY_QA);
  await shot(p, 'link-android-en-play-late');

  // Hinglish: one language, kept across a reload, the same key as the member site.
  await p.locator('#lang').tap();
  await expect(p.locator('#title')).toHaveText('MettleUp par Shakti Gym join karein');
  await expect(p.locator('#open')).toHaveText('App mein join karein');
  await expect(p.locator('#lang')).toHaveText('English');
  await expect(p.locator('html')).toHaveAttribute('lang', 'hi-Latn');
  await p.reload();
  await expect(p.locator('#title')).toHaveText('MettleUp par Shakti Gym join karein');
  expect(await p.evaluate(() => localStorage.getItem('mettleup.site.lang'))).toBe('hinglish');
  await expectOneLanguage(p, 'hinglish', 'Android');
  expect(await readText(p)).not.toContain('QA0002');
  await shot(p, 'link-android-hinglish');
  // Turn the phone and back: nothing off the screen.
  await p.setViewportSize({ width: 844, height: 390 });
  await expectFitsPhone(p, 'gym link, turned');
  await p.setViewportSize(PHONE);
  await expectFitsPhone(p, 'gym link, turned back');
  await p.locator('#lang').tap();
  await expect(p.locator('#title')).toHaveText('Join Shakti Gym on MettleUp');
  expect(stores.filter((s) => !s.startsWith(PLAY_QA))).toEqual([]);
  await c.close();

  // A phone set to Hindi, nothing chosen yet: Hinglish first.
  const hi = await as(browser, UA.android, { locale: 'hi-IN' });
  await serve(hi, { device: 'android', selfJoin: { ...GYM, closed: true } });
  const h = await hi.newPage();
  await h.goto(LINK);
  await expect(h.locator('#title')).toHaveText('MettleUp par Shakti Gym join karein');
  // A gym not taking members online: no "Become a member".
  await h.waitForTimeout(800);
  await expect(h.locator('#become-wrap')).toBeHidden();
  await shot(h, 'link-android-hinglish-phone-default-no-become');
  await hi.close();

  // R-917: a visitor who picked Hindi before (saved 'hi', Hindi script): the page opens in Hinglish, no Hindi script.
  const old = await as(browser, UA.android);
  await serve(old, { device: 'android' });
  await old.addInitScript(() => localStorage.setItem('mettleup.site.lang', 'hi'));
  const o = await old.newPage();
  await o.goto(LINK);
  await expect(o.locator('#title')).toHaveText('MettleUp par Shakti Gym join karein');
  await expect(o.locator('#lang')).toHaveText('English');
  await expectOneLanguage(o, 'hinglish', 'old saved Hindi');
  await old.close();
  expect(errors).toEqual([]);
});

test('R911-2 the gym link on an iPhone, a computer, a wrong link and a gym server that does not answer, English and Hinglish', async ({ browser }) => {
  for (const lang of ['en', 'hinglish']) {
    const pick = async (p) => {
      if (lang === 'hinglish') await p.locator('#lang').click();
    };
    // iPhone: "iPhone app coming soon", no Join button, no code; "Become a member" still there.
    const i = await as(browser, UA.iphone);
    const iStores = await serve(i, { device: 'ios' });
    const ip = await i.newPage();
    await ip.goto(LINK);
    await pick(ip);
    await see(ip.locator('#iphone'));
    await expect(ip.locator('#iphone')).toContainText(lang === 'en' ? 'iPhone app coming soon' : 'iPhone app jald aa raha hai');
    if (lang === 'en') await expect(ip.locator('#iphone')).toContainText("This link will open the app when it's ready. Until then, your gym's front desk can add you as a member.");
    await expect(ip.locator('#open')).toBeHidden();
    await see(ip.locator('#become-wrap'));
    expect(await readText(ip)).not.toContain('QA0002');
    await expectOneLanguage(ip, lang, 'iPhone');
    await expectFitsPhone(ip, 'iPhone');
    await shot(ip, `link-iphone-${lang}`);
    expect(iStores).toEqual([]);
    await i.close();

    // A computer: the QR code of this link, the line to scan it, Google Play with the gym.
    const pc = await as(browser, UA.windows, { viewport: COMPUTER, touch: false });
    await serve(pc, { device: 'other' });
    const cp = await pc.newPage();
    await cp.goto(LINK);
    await pick(cp);
    await see(cp.locator('#computer'));
    await see(cp.locator('#qr svg'));
    await expect(cp.locator('#qr')).toHaveAttribute('data-link', LINK);
    await expect(cp.locator('#play')).toHaveAttribute('href', PLAY_QA);
    await expect(cp.locator('#open')).toBeHidden();
    if (lang === 'en') await expect(cp.locator('#computer')).toContainText("Scan this QR code with your phone's camera to join your gym.");
    expect(await readText(cp)).not.toContain('QA0002');
    await shot(cp, `link-computer-${lang}`);
    await pc.close();

    // A wrong link.
    const w = await as(browser, UA.android);
    await serve(w, { device: 'android', gym: null });
    const wp = await w.newPage();
    await wp.goto('https://app.mettleup.fit/j/ZZZZ99');
    await pick(wp);
    await expect(wp.locator('#title')).toHaveText(lang === 'en' ? 'Link not found' : 'Yeh link sahi nahi hai');
    if (lang === 'en') await expect(wp.locator('#bad')).toHaveText('This link does not match a gym. Ask your gym for the right link.');
    await expect(wp.locator('#open')).toBeHidden();
    await shot(wp, `link-wrong-${lang}`);
    await w.close();

    // The gym server does not answer: the reason, "Try again", and Join still opens the app for the code in the link.
    const o = await as(browser, UA.android);
    await serve(o, { device: 'android', gym: undefined, preview: 503 });
    const op = await o.newPage();
    await op.goto(LINK);
    await pick(op);
    await see(op.locator('#offline'));
    if (lang === 'en') await expect(op.locator('#offline')).toContainText("Couldn't reach your gym right now.");
    await see(op.locator('#retry'));
    await see(op.locator('#open'));
    const href = await op.locator('#open').getAttribute('href');
    expect(decodeURIComponent(/S\.browser_fallback_url=([^;]+);/.exec(href)?.[1] ?? '')).toBe(PLAY_QA);
    await expectOneLanguage(op, lang, 'server down');
    await shot(op, `link-server-down-${lang}`);
    await o.close();
  }
});

test('R911-3 the check-in poster page and the app page: one language, the switch, Google Play with the gym', async ({ browser }) => {
  for (const lang of ['en', 'hinglish']) {
    const pick = async (p) => {
      if (lang === 'hinglish') await p.locator('#lang').click();
    };
    const a = await as(browser, UA.android);
    await serve(a, { device: 'android' });
    const ap = await a.newPage();
    await ap.goto('https://app.mettleup.fit/c/QA0002?noapp=1');
    await pick(ap);
    await see(ap.locator('#getapp'));
    await expect(ap.locator('#download')).toHaveAttribute('href', PLAY_QA);
    await expectOneLanguage(ap, lang, 'check-in, no app');
    await expectFitsPhone(ap, 'check-in, no app');
    await shot(ap, `checkin-android-no-app-${lang}`);
    await a.close();

    // iPhone: the front desk, once (never also "Check in without the app").
    const i = await as(browser, UA.iphone);
    await serve(i, { device: 'ios' });
    const ip = await i.newPage();
    await ip.goto('https://app.mettleup.fit/c/QA0002');
    await pick(ip);
    await see(ip.locator('#notandroid'));
    await expect(ip.locator('#noapp-card')).toBeHidden();
    await expectOneLanguage(ip, lang, 'check-in, iPhone');
    await shot(ip, `checkin-iphone-${lang}`);
    await i.close();

    // R-1239 (F595): with a way to get the iPhone app (TestFlight today, the App Store later): the steps, the button, then the desk.
    for (const [shop, iphone, button] of [['testflight', TF, lang === 'en' ? 'Get MettleUp with TestFlight' : 'TestFlight se MettleUp install karein'], ['appstore', 'https://apps.apple.com/app/id1', lang === 'en' ? 'Get MettleUp on the App Store' : 'App Store se MettleUp install karein']]) {
      const n = await as(browser, UA.iphone);
      const opened = await serve(n, { device: 'ios', iphone });
      const np = await n.newPage();
      await np.goto('https://app.mettleup.fit/c/QA0002');
      await pick(np);
      await see(np.getByRole('link', { name: button, exact: true }));
      await expect(np.locator('#download')).toHaveAttribute('href', iphone);
      await expect(np.locator('#step3')).toContainText('QA0002');
      await see(np.locator('#notandroid'));
      expect((await np.locator('#notandroid').boundingBox()).y, 'the desk stands under the steps').toBeGreaterThan((await np.locator('#download').boundingBox()).y);
      await see(np.locator('#have-app'));
      // R-1243: the app's own scanner always works; the Camera app can bring the same person back to this page.
      await expect(np.locator('#have-app')).toContainText(/"Gym", (then|phir) "My gym", (then|phir) "Check in"/);
      await expect(np.locator('#desk-line')).not.toContainText(/coming soon|jald aa raha/);
      await expect(np.locator('#open')).toBeHidden();
      await expect(np.locator('#noapp-card')).toBeHidden();
      await expect(np).toHaveURL('https://app.mettleup.fit/c/QA0002');
      expect(opened, 'nothing opens by itself').toEqual([]);
      await expectOneLanguage(np, lang, `check-in, iPhone, ${shop}`);
      await expectFitsPhone(np, `check-in, iPhone, ${shop}`);
      await shot(np, `checkin-iphone-${shop}-${lang}`);
      await n.close();
    }
    // A computer: only the desk, and no word about an iPhone app.
    const w = await as(browser, UA.windows, { viewport: COMPUTER, touch: false });
    await serve(w, { device: 'other', iphone: TF });
    const wp = await w.newPage();
    await wp.goto('https://app.mettleup.fit/c/QA0002');
    await pick(wp);
    await see(wp.locator('#notandroid'));
    await expect(wp.locator('#getapp')).toBeHidden();
    await expect(wp.locator('#desk-line')).not.toContainText('iPhone');
    await shot(wp, `checkin-computer-${lang}`);
    await w.close();

    // The app page on an iPhone and a computer.
    const gi = await as(browser, UA.iphone);
    await serve(gi, { device: 'ios' });
    const gp = await gi.newPage();
    await gp.goto('https://app.mettleup.fit/app');
    await pick(gp);
    await expect(gp.locator('#ios h1')).toHaveText(lang === 'en' ? 'iPhone app coming soon' : 'iPhone app jald aa raha hai');
    await expectOneLanguage(gp, lang, 'app page, iPhone');
    await shot(gp, `app-iphone-${lang}`);
    await gi.close();
    const gc = await as(browser, UA.windows, { viewport: COMPUTER, touch: false });
    await serve(gc, { device: 'other' });
    const cp = await gc.newPage();
    await cp.goto('https://app.mettleup.fit/app');
    await pick(cp);
    await see(cp.locator('#qr svg'));
    await expectOneLanguage(cp, lang, 'app page, computer');
    await shot(cp, `app-computer-${lang}`);
    await gc.close();
  }
});

// ---------------------------------------------------------------- F480 (R-1220): every phone gets the phone way

const TF = 'https://testflight.apple.com/join/g6kf32E3';
const PLAY_APP = 'intent://details?id=com.mettleup.app#Intent;scheme=market;package=com.android.vending;end';
const PLAY_APP_QA = 'intent://details?id=com.mettleup.app&referrer=gym%3DQA0002#Intent;scheme=market;package=com.android.vending;end';
const MARKET_QA = 'market://details?id=com.mettleup.app&referrer=gym%3DQA0002';
const LATE = {
  en: {
    opening: 'Opening...',
    join: 'Join in the app',
    byHand: 'Google Play did not open? Open the Google Play app on your phone, search for "MettleUp", and install it. Then open the app and join your gym with the gym code below.',
    byHandApp: 'Google Play did not open? Open the Google Play app on your phone, search for "MettleUp", and install it. Then ask the gym\'s front desk for the gym code, so you can join your gym in the app.',
    byHandCheckin: 'Google Play did not open? Open the Google Play app on your phone, search for "MettleUp", and install it. Then open the app and type your gym code QA0002 to join your gym.',
    oldPhone: 'If Google Play says the MettleUp app does not work on your phone, ask the gym\'s front desk to add you as a member.',
    yourCode: 'Your gym code',
    codeHow: 'Open the MettleUp app and finish the first steps. Tap "Gym", tap "Type a gym code", type this code, and tap "Next":',
  },
  hinglish: {
    opening: 'Khul raha hai...',
    join: 'App mein join karein',
    byHand: 'Google Play nahi khula? Apne phone mein Google Play app kholein, "MettleUp" search karein aur use install karein. Phir app kholein aur neeche diye gaye gym code se apna gym join karein.',
    byHandApp: 'Google Play nahi khula? Apne phone mein Google Play app kholein, "MettleUp" search karein aur use install karein. Phir gym ke front desk se gym code maangein aur app mein apna gym join karein.',
    byHandCheckin: 'Google Play nahi khula? Apne phone mein Google Play app kholein, "MettleUp" search karein aur use install karein. Phir app kholein aur apna gym join karne ke liye gym code QA0002 type karein.',
    oldPhone: 'Agar Google Play kahe ki MettleUp app aapke phone par nahi chalega, to gym ke front desk se kahein ki woh aapko member bana dein.',
    yourCode: 'Aapka gym code',
    codeHow: 'MettleUp app kholein aur shuru ke steps poore karein. "Gym" par tap karein, "Type a gym code" par tap karein, yeh code type karein, aur "Next" par tap karein:',
  },
};

/** What this phone's browser tells the page (F480): its chip, its touch points, and if window.chrome is there. */
async function tells(context, { platform, touch, chrome }) {
  await context.addInitScript(
    ([p, n, c]) => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => p });
      Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => n });
      window.chrome = c ? {} : undefined;
      // Headless Chromium hangs on app addresses: the app buttons' own way is held back, the hidden frame only writes down.
      // First __held keeps what the PAGE did: it must stop its own link in a scanner's view, and only there.
      document.addEventListener('click', (e) => {
        if (!e.target.closest('#open, #play, #download')) return;
        window.__held = e.defaultPrevented;
        e.preventDefault();
      });
      window.__frames = [];
      Object.defineProperty(HTMLIFrameElement.prototype, 'src', { set(a) { window.__frames.push(a); } });
    },
    [platform, touch, chrome],
  );
}
const ANDROID_CHROME = { platform: 'Linux armv81', touch: 5, chrome: true };
const ANDROID_VIEW = { platform: 'Linux armv81', touch: 5, chrome: false };

/** One phone on one address. `went`: the addresses the page itself has moved to (one = it never left). */
async function visit(browser, { ua, phone, url, lang = 'en', viewport = PHONE, touch = true, ...opts }) {
  const context = await as(browser, ua, { viewport, touch });
  const stores = await serve(context, opts);
  await tells(context, phone);
  await context.addInitScript((l) => localStorage.setItem('mettleup.site.lang', l), lang);
  const p = await context.newPage();
  const went = [];
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) went.push(f.url()); });
  await p.goto(url);
  return { context, p, stores, went };
}
/** Taps a button and reads it in the same moment, before any timer can change it. `held`: the page itself stopped its link. */
const tapNow = (p, id) => p.locator(id).evaluate((a) => {
  a.click();
  return { words: a.textContent, busy: a.getAttribute('aria-busy'), dim: a.classList.contains('busy'), held: window.__held };
});
/** Every link a person can see that leads to Google Play's https address, also inside an app address. */
const webPlay = (p) => p.evaluate(() => [...document.querySelectorAll('a[href]')].filter((a) => a.offsetParent).map((a) => decodeURIComponent(a.href)).filter((h) => h.includes('https://play.google.com')));
const frames = (p) => p.evaluate(() => window.__frames);
/** The person leaves the page (another app is in front) and comes back. */
const leaveAndBack = (p) => p.evaluate(() => {
  let now = 'hidden';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => now });
  document.dispatchEvent(new Event('visibilitychange'));
  now = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
});

// One test for each language: each waits out the help four times.
for (const lang of ['en', 'hinglish']) {
  test(`R911-4 (F480) a phone in computer mode (${lang}): the phone page, the help after a tap that opens nothing, and the return`, async ({ browser }) => {
    const W = LATE[lang];
    const mode = { ua: UA.computerMode, phone: ANDROID_CHROME, lang, device: 'other', inApp: false };
    // The gym link: one button, no QR code, no gym code before a tap.
    let v = await visit(browser, { ...mode, url: LINK });
    await see(v.p.locator('#open'));
    await expect(v.p.locator('#computer')).toBeHidden();
    expect(await readText(v.p)).not.toContain('QA0002');
    // The app; without it Google Play with the gym: the whole address, the referrer too.
    expect(await v.p.locator('#open').getAttribute('href')).toBe(`intent://j/QA0002#Intent;scheme=mettleup;package=com.mettleup.app;S.browser_fallback_url=${encodeURIComponent(PLAY_QA)};end`);
    await shot(v.p, `f480-link-computer-mode-${lang}`);
    expect(await tapNow(v.p, '#open')).toMatchObject({ words: W.opening, busy: 'true', held: false });
    await expect(v.p.locator('#play-late')).toBeHidden();
    // 2 seconds later, still here: what to do by hand, and the gym code.
    await see(v.p.locator('#play-late'));
    await expect(v.p.locator('#play-late')).toHaveAttribute('href', PLAY_QA);
    await expect(v.p.locator('#by-hand')).toHaveText(W.byHand);
    await expect(v.p.locator('#old-phone')).toHaveText(W.oldPhone);
    await expect(v.p.locator('#help'), 'no "opens by itself" beside an install by hand').toBeHidden();
    await expect(v.p.locator('#codehelp-toggle')).toHaveText(W.yourCode);
    await see(v.p.locator('#code'));
    await expect(v.p.locator('#code')).toHaveText('QA0002');
    await expect(v.p.locator('#codehelp-panel')).toContainText(W.codeHow);
    await expect(v.p.locator('#open')).toHaveText(W.join);
    expect(await v.p.locator('#open').getAttribute('aria-busy')).toBeNull();
    expect(await frames(v.p), 'a real browser gets no hidden frame').toEqual([]);
    await expectOneLanguage(v.p, lang, 'computer mode, tap failed');
    await expectFitsPhone(v.p, 'computer mode, tap failed');
    await shot(v.p, `f480-link-tap-failed-${lang}`);
    // Tap failed, leave (to install by hand), come back: the install steps are still there.
    await leaveAndBack(v.p);
    await see(v.p.locator('#by-hand'));
    await see(v.p.locator('#code'));
    await v.context.close();

    // Left after the tap and back: Google Play and the front desk; no "did not open", and the gym code stays closed.
    v = await visit(browser, { ...mode, url: LINK });
    await see(v.p.locator('#open'));
    await tapNow(v.p, '#open');
    await leaveAndBack(v.p);
    await see(v.p.locator('#old-phone'));
    await see(v.p.locator('#play-late'));
    await expect(v.p.locator('#open')).toHaveText(W.join);
    await v.p.waitForTimeout(2600);
    await expect(v.p.locator('#by-hand')).toBeHidden();
    await expect(v.p.locator('#code')).toBeHidden();
    expect(await readText(v.p)).not.toContain('QA0002');
    await expectOneLanguage(v.p, lang, 'computer mode, back');
    await shot(v.p, `f480-link-came-back-${lang}`);
    await v.context.close();

    // The gym server is down: the button works, and a failed tap shows the code of the address.
    v = await visit(browser, { ...mode, url: LINK, gym: undefined, preview: 503 });
    await see(v.p.locator('#offline'));
    await see(v.p.locator('#open'));
    await expect(v.p.locator('#codehelp')).toBeHidden();
    await tapNow(v.p, '#open');
    await see(v.p.locator('#code'));
    await expect(v.p.locator('#code')).toHaveText('QA0002');
    await see(v.p.locator('#by-hand'));
    await shot(v.p, `f480-link-server-down-${lang}`);
    await v.context.close();

    // The app link: one Google Play button that opens the Google Play app; after 2 seconds the web address and the help.
    v = await visit(browser, { ...mode, url: 'https://app.mettleup.fit/app' });
    await see(v.p.locator('#plain h1'));
    await expect(v.p.locator('#plain h1')).toHaveText(lang === 'en' ? 'Get the MettleUp app' : 'MettleUp app download karein');
    for (const id of ['#computer', '#appstore', '#appstore-soon', '#by-hand']) await expect(v.p.locator(id)).toBeHidden();
    await expect(v.p.locator('#play')).toHaveAttribute('href', PLAY_APP.replace(/;end$/, `;S.browser_fallback_url=${encodeURIComponent(PLAY)};end`));
    await expectOneLanguage(v.p, lang, 'app page, computer mode');
    await shot(v.p, `f480-app-computer-mode-${lang}`);
    expect(await tapNow(v.p, '#play')).toMatchObject({ busy: 'true', dim: true, held: false });
    await see(v.p.locator('#by-hand'));
    await expect(v.p.locator('#by-hand')).toHaveText(W.byHandApp);
    await expect(v.p.locator('#old-phone')).toHaveText(W.oldPhone);
    await expect(v.p.locator('#play')).toHaveAttribute('href', PLAY);
    expect(await v.p.locator('#play').getAttribute('aria-busy')).toBeNull();
    await expectFitsPhone(v.p, 'app page, tap failed');
    await shot(v.p, `f480-app-tap-failed-${lang}`);
    await v.context.close();

    // The check-in poster: the same as Android in normal mode, in each of its three steps.
    for (const query of ['', '?try=old', '?noapp=1']) {
      const url = `https://app.mettleup.fit/c/QA0002${query}`;
      const seen = [];
      for (const who of [{ ua: UA.android, device: 'android' }, { ua: UA.computerMode, device: 'other' }]) {
        v = await visit(browser, { ...mode, ...who, url });
        await see(v.p.locator('#open'));
        await expect(v.p.locator('#notandroid')).toBeHidden();
        seen.push([await readText(v.p), await v.p.locator('#open').getAttribute('href'), await v.p.evaluate(() => window.__jumped ?? null)]);
        if (who.device === 'other') await shot(v.p, `f480-checkin-computer-mode${query.replace(/\W/g, '-')}-${lang}`);
        await v.context.close();
      }
      expect(seen[1], `check-in ${query}`).toEqual(seen[0]);
      if (query === '?try=old') expect(seen[1][2], 'the older app is still tried').toMatch(/^intent:\/\/c\/QA0002#Intent;scheme=forgeai;/);
      else expect(seen[1][2]).toBeNull();
    }
  });
}

test("R911-4 (F480) a scanner's own view: a tap never replaces the page, and the Google Play app gets the gym", async ({ browser }) => {
  // Once as the Worker sees it, once as a scanner that calls itself a computer (only the page can see that one).
  for (const [name, who] of [
    ['view', { ua: UA.scanner, device: 'android', inApp: true }],
    ['view-computer-name', { ua: UA.computerMode, device: 'other' }],
  ]) {
    const lang = name === 'view' ? 'en' : 'hinglish';
    const W = LATE[lang];
    const mode = { ...who, phone: ANDROID_VIEW, lang };
    let v = await visit(browser, { ...mode, url: LINK });
    await see(v.p.locator('#open'));
    expect(await webPlay(v.p)).toEqual([]);
    expect(await tapNow(v.p, '#open')).toMatchObject({ words: W.opening, busy: 'true', held: true });
    expect((await frames(v.p))[0]).toBe('mettleup://j/QA0002');
    await see(v.p.locator('#by-hand'));
    expect(await frames(v.p)).toEqual(['mettleup://j/QA0002', PLAY_APP_QA, MARKET_QA]);
    await expect(v.p.locator('#code')).toHaveText('QA0002');
    await expect(v.p.locator('#open')).toHaveText(W.join);
    expect(v.went, 'the page never left').toEqual([LINK]);
    // Google Play on the web ends on an error page in some scanners: the help has no link to it.
    await expect(v.p.locator('#play-late')).toBeHidden();
    expect(await webPlay(v.p), 'the help open').toEqual([]);
    await expectOneLanguage(v.p, lang, name);
    await expectFitsPhone(v.p, name);
    await shot(v.p, `f480-link-${name}-${lang}`);
    await v.context.close();

    // The check-in poster, also on its second address: MettleUp only, then "Get the MettleUp app first".
    for (const query of ['', '?try=old']) {
      const url = `https://app.mettleup.fit/c/QA0002${query}`;
      v = await visit(browser, { ...mode, url });
      await see(v.p.locator('#open'));
      expect(await v.p.evaluate(() => window.__jumped ?? null)).toBeNull();
      await expect(v.p.locator('#getapp')).toBeHidden();
      expect(await tapNow(v.p, '#open')).toMatchObject({ held: true });
      await see(v.p.locator('#getapp'));
      expect(await readText(v.p), 'no gym code before Google Play failed').not.toContain('QA0002');
      expect(await frames(v.p)).toEqual(['mettleup://c/QA0002', 'intent://c/QA0002#Intent;scheme=mettleup;package=com.mettleup.app;end']);
      expect(v.went).toEqual([url]);
      await shot(v.p, `f480-checkin-${name}${query.replace(/\W/g, '-')}-${lang}`);
      expect(await webPlay(v.p)).toEqual([]);
      // Its Google Play button: the Google Play app with the gym, then how to install by hand; the page stays.
      if (!query) {
        expect(await tapNow(v.p, '#download')).toMatchObject({ held: true });
        await see(v.p.locator('#by-hand'));
        await expect(v.p.locator('#by-hand')).toHaveText(W.byHandCheckin);
        expect((await frames(v.p)).slice(2)).toEqual([PLAY_APP_QA, MARKET_QA]);
        expect(await webPlay(v.p)).toEqual([]);
        expect([v.stores, v.went]).toEqual([[], [url]]);
        await expectOneLanguage(v.p, lang, `check-in help, ${name}`);
        await expectFitsPhone(v.p, `check-in help, ${name}`);
        await shot(v.p, `f480-checkin-by-hand-${name}-${lang}`);
      }
      await v.context.close();
    }

    v = await visit(browser, { ...mode, url: 'https://app.mettleup.fit/app' });
    await see(v.p.locator('#play'));
    expect(await tapNow(v.p, '#play')).toMatchObject({ held: true });
    await see(v.p.locator('#by-hand'));
    expect(await frames(v.p)).toEqual([PLAY_APP, 'market://details?id=com.mettleup.app']);
    await expect(v.p.locator('#play')).toHaveAttribute('href', PLAY_APP);
    expect(await webPlay(v.p)).toEqual([]);
    expect(v.went).toEqual(['https://app.mettleup.fit/app']);
    expect(v.stores).toEqual([]);
    await shot(v.p, `f480-app-${name}-${lang}`);
    await v.context.close();
  }
});

test('R911-4 (F480) an old Chrome in normal mode: the page with one button, which opens the Google Play app after a tap', async ({ browser }) => {
  const old = { ua: UA.oldChrome, phone: ANDROID_CHROME, device: 'android', inApp: false };
  let v = await visit(browser, { ...old, url: LINK });
  await see(v.p.locator('#open'));
  await expect(v.p.locator('#computer')).toBeHidden();
  expect(await tapNow(v.p, '#open')).toMatchObject({ held: false });
  await see(v.p.locator('#play-late'));
  await expect(v.p.locator('#play-late')).toHaveAttribute('href', PLAY_QA);
  expect(await frames(v.p)).toEqual([]);
  expect(v.stores).toEqual([]);
  await shot(v.p, 'f480-link-old-chrome');
  await v.context.close();

  v = await visit(browser, { ...old, url: 'https://app.mettleup.fit/app' });
  await see(v.p.locator('#play'));
  await expect(v.p.locator('#computer')).toBeHidden();
  expect(await v.p.locator('#play').getAttribute('href')).toContain('package=com.android.vending;');
  await v.p.waitForTimeout(800);
  expect([v.went, v.stores], 'it waits for the tap').toEqual([['https://app.mettleup.fit/app'], []]);
  await shot(v.p, 'f480-app-old-chrome');
  await v.context.close();
});

// "Desktop site" on a real phone: the browser draws the page 980 px wide and shrinks it to the 412 px screen. The words and
// the button must be as big as on the phone, and the button must be on the screen.
for (const [name, url, button] of [['link', LINK, '#open'], ['app', 'https://app.mettleup.fit/app', '#play'], ['checkin', 'https://app.mettleup.fit/c/QA0002', '#open']]) {
  test(`R911-4 (F480) "Desktop site" is big enough to read: ${name}`, async ({ browser }) => {
    const wide = { width: 980, height: 1742 };
    const context = await browser.newContext({ userAgent: UA.computerMode, viewport: wide, screen: { width: 412, height: 915 }, hasTouch: true, locale: 'en-IN', deviceScaleFactor: 1 });
    await serve(context, { device: 'other', inApp: false });
    await tells(context, ANDROID_CHROME);
    const p = await context.newPage();
    await p.goto(url);
    await see(p.locator(button));
    const box = await p.locator(button).boundingBox();
    const shrink = 412 / 980;
    expect(box.height * shrink, 'the button on the phone, in px').toBeGreaterThanOrEqual(44);
    expect(box.width * shrink, 'the button is almost as wide as the phone').toBeGreaterThan(300);
    expect(box.y + box.height, 'the button is on the screen').toBeLessThanOrEqual(wide.height);
    await expectFitsPhone(p, `Desktop site, ${name}`);
    await shot(p, `f480-desktop-site-${name}`);
    await context.close();
  });
}

test('R911-4 (F480) who must not change: a touch laptop, a computer, Instagram; an iPhone in computer mode goes to TestFlight', async ({ browser }) => {
  // A laptop with a touch screen: the QR code, and never the TestFlight link.
  const laptop = { ua: UA.windows, phone: { platform: 'Win32', touch: 10, chrome: true }, viewport: COMPUTER, touch: false, device: 'other', iphone: TF, inApp: false };
  for (const url of [LINK, 'https://app.mettleup.fit/app']) {
    const v = await visit(browser, { ...laptop, url });
    await see(v.p.locator('#computer'));
    await see(v.p.locator('#qr svg'));
    await see(v.p.locator('#appstore-soon'));
    if (url === LINK) await expect(v.p.locator('#open')).toBeHidden();
    await expect(v.p.locator('a[href*="testflight"]')).toHaveCount(0);
    expect(v.stores).toEqual([]);
    await shot(v.p, `f480-touch-laptop-${url === LINK ? 'link' : 'app'}`);
    await v.context.close();
  }

  // An iPhone that calls itself a computer: where every iPhone goes, also when the gym server is down.
  const iphone = { ua: UA.mac, phone: { platform: 'MacIntel', touch: 5, chrome: false }, device: 'other', iphone: TF, inApp: false };
  for (const more of [{ url: LINK }, { url: 'https://app.mettleup.fit/app' }, { url: LINK, gym: undefined, preview: 503 }]) {
    const context = await as(browser, iphone.ua);
    const stores = await serve(context, { ...iphone, ...more });
    await tells(context, iphone.phone);
    const p = await context.newPage();
    // The page moves on while it loads, so goto itself may report that it was cut off.
    await p.goto(more.url, { waitUntil: 'commit' });
    await expect.poll(() => stores, { message: `${more.url} ${more.preview ?? ''}` }).toEqual([TF]);
    await context.close();
  }

  // A wrong gym link: the page that says so, for a phone in computer mode and for a computer; no button, no QR code.
  for (const [name, who] of [
    ['computer-mode', { ua: UA.computerMode, phone: ANDROID_CHROME }],
    ['computer', { ua: UA.windows, phone: { platform: 'Win32', touch: 0, chrome: true }, viewport: COMPUTER, touch: false }],
  ]) {
    const w = await visit(browser, { ...who, device: 'other', inApp: false, iphone: TF, gym: null, url: 'https://app.mettleup.fit/j/ZZZZ99' });
    await expect(w.p.locator('#title')).toHaveText('Link not found');
    await see(w.p.locator('#bad'));
    await expect(w.p.locator('#open')).toBeHidden();
    await expect(w.p.locator('#computer')).toBeHidden();
    expect(w.stores).toEqual([]);
    await shot(w.p, `f480-link-wrong-${name}`);
    await w.context.close();
  }

  // Instagram on Android keeps its button: the app link itself, no hidden frame.
  const v = await visit(browser, { ua: UA.instagram, phone: ANDROID_VIEW, device: 'android', inApp: false, url: LINK });
  await see(v.p.locator('#open'));
  expect(await v.p.locator('#open').getAttribute('href')).toMatch(/^intent:\/\/j\/QA0002#Intent;scheme=mettleup;/);
  expect(await tapNow(v.p, '#open')).toMatchObject({ held: false });
  await see(v.p.locator('#play-late'));
  expect(await frames(v.p)).toEqual([]);
  await expect(v.p.locator('#app-frame')).toHaveCount(0);
  await v.context.close();
});

test('R1334-1 the Hindi video row on the gym link: under the button, both page languages, a computer, no server, and no row without a link', async ({ browser }) => {
  const VIDEO = 'https://youtu.be/AbC_12-xyZ9';
  const HINDI = 'जिम कैसे जॉइन करें? वीडियो देखें';
  // India's most common phone size.
  const SMALL = { width: 360, height: 800 };
  const picture = async (page, name) => {
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/r1334-${name}.png`, fullPage: true });
  };
  const below = async (page, upper, lower) => {
    const a = await page.locator(upper).boundingBox();
    const b = await page.locator(lower).boundingBox();
    expect(b.y, `${lower} stands under ${upper}`).toBeGreaterThanOrEqual(a.y + a.height);
  };

  const c = await as(browser, UA.scanner, { viewport: SMALL });
  await serve(c, { device: 'android', inApp: true, video: VIDEO });
  const opened = [];
  await c.route(/^https:\/\/youtu\.be\//, (r) => {
    opened.push(r.request().url());
    return r.fulfill({ status: 200, contentType: 'text/html', body: '<p>YouTube</p>' });
  });
  const p = await c.newPage();
  await p.goto(LINK);
  const row = p.getByRole('link', { name: `${HINDI} Hindi video on YouTube` });
  await see(row);
  await below(p, '#open', '#video');
  await below(p, '#help', '#video');
  await below(p, '#video', '#codehelp');
  await expectFitsPhone(p, 'the video row');
  await picture(p, 'phone-en');
  await p.locator('#lang').click();
  await see(p.getByRole('link', { name: `${HINDI} Hindi video, YouTube par khulega` }));
  await expectFitsPhone(p, 'the video row, Hinglish');
  await picture(p, 'phone-hinglish');
  const tab = c.waitForEvent('page');
  await p.locator('#video').click();
  await (await tab).waitForLoadState();
  expect(opened).toEqual([VIDEO]);
  await see(p.locator('#open')); // the gym page is still there
  await c.close();

  // The gym server does not answer: Join and the video still stand on the page.
  const d = await as(browser, UA.android, { viewport: SMALL });
  await serve(d, { device: 'android', gym: undefined, preview: 503, video: VIDEO });
  const dp = await d.newPage();
  await dp.goto(LINK);
  await see(dp.locator('#offline'));
  await see(dp.locator('#video'));
  await below(dp, '#retry', '#video');
  await expectFitsPhone(dp, 'the video row, no server');
  await picture(dp, 'server-down');
  await d.close();

  // Join opened nothing: the steps and the gym code come first, then the row.
  const f = await as(browser, UA.android, { viewport: SMALL });
  await serve(f, { device: 'android', video: VIDEO });
  const fp = await f.newPage();
  await fp.goto(LINK);
  await fp.evaluate(() => { document.getElementById('open').href = '#'; }); // a browser that opens nothing
  await fp.locator('#open').click();
  await see(fp.locator('#by-hand'));
  await below(fp, '#by-hand', '#codehelp');
  await below(fp, '#codehelp', '#video');
  await expectFitsPhone(fp, 'the video row, Join opened nothing');
  await picture(fp, 'join-opened-nothing');
  await f.close();

  const pc = await as(browser, UA.windows, { viewport: COMPUTER, touch: false });
  await serve(pc, { device: 'other', video: VIDEO });
  const cp = await pc.newPage();
  await cp.goto(LINK);
  await see(cp.locator('#video'));
  await below(cp, '#play', '#video');
  // The row is as wide as the store buttons above it, and starts at the same line.
  const boxes = await cp.evaluate(() => ['#computer .stores', '#video'].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.width)]; }));
  expect(boxes[1]).toEqual(boxes[0]);
  await picture(cp, 'computer');
  // A tap opens the video in a new tab; the page of the gym link stays.
  await pc.route(/^https:\/\/youtu\.be\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>YouTube</p>' }));
  const [videoTab] = await Promise.all([pc.waitForEvent('page'), cp.locator('#video').click()]);
  await videoTab.waitForURL(VIDEO);
  expect(cp.url()).toBe(LINK);
  await pc.close();

  // No row: no link yet, a wrong gym code, an iPhone while its app is not out.
  for (const [who, ua, opts] of [
    ['no link', UA.android, { device: 'android' }],
    ['a wrong code', UA.android, { device: 'android', gym: null, video: VIDEO }],
    ['an iPhone', UA.iphone, { device: 'ios', video: VIDEO }],
  ]) {
    const n = await as(browser, ua);
    await serve(n, opts);
    const np = await n.newPage();
    await np.goto(LINK);
    await expect(np.locator('#title'), who).not.toHaveText('');
    await expect(np.locator('#video'), who).toBeHidden();
    await n.close();
  }
});
