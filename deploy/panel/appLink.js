// R-579 (15 Nov 2026): ONE smart app link. The owner: "configuring a link that basically redirects the user to the correct
// Play Store. If you know they are on Android, it goes to the Android Play Store. If the user is on iPhone, when the iPhone
// app is built, it goes to the iPhone." Two forms, the same device rules (worker.js):
//   /app          no gym known (a gym's WhatsApp message, the check-in page, posters without a gym): straight to the store.
//   /get-app      R-1408 (F651): the member website, ads and reels. The same page for EVERY device; nobody is sent on without
//                 a tap. A link from a gym never leads here, so a member never meets one page more.
//   /j/<CODE>     a gym known: the gym's invite link, already out in the world. It stays the link with a gym because Android
//                 opens it straight in an installed MettleUp app (an App Link: assetlinks.json + the app's intent filter);
//                 a redirect from another address would not.
// The device rules (deviceOf, from the User-Agent only; no cookie, nothing kept, nothing personal in the address):
//   bot (WhatsApp, Facebook, Telegram... link previews)  a page with a proper preview (title, picture), never a redirect.
//   android      /app: straight to Google Play (one 302, no page). /j/<CODE> with the app installed: Android opens the app
//                itself (App Link) and this Worker is never asked. /j/<CODE> without it, R-1013 (owner, 6 Dec 2026, "Yes to
//                all", member onboarding prototype v2.2 point 1, "the QR and the WhatsApp link skip the web page"): straight
//                to Google Play with the gym in the install referrer (playForGym), no page; the app reads it once after
//                install (apps/mobile/src/shop/installReferrer.ts, 0.81.0 on) and opens the gym. Behind the Worker var
//                JOIN_LINK_PLAY ("on"), off until app 0.83.0+ (the in-app Become a member, R-950) is in production; while
//                off, and for a wrong code, the gym page (R-911) as before.
//   android in-app browser (Instagram, Facebook, the Google app, any app's WebView)  the gym page, always: a WebView may
//                load Play's web page, which can lose the gym code, so the page's own button is the safer way (prototype
//                scenario O). F480: an app's OWN VIEW (ownView: a scanner that shows the page itself, all of these but
//                Instagram, Facebook and the Google app) also gets the page on /app, and is told so (inApp): there a tap
//                never replaces the page (openInApp in the page's PHONE block).
//   ios (iPhone, iPad, iPod)  R-1080 F398 (owner decision, 17 Dec 2026): one 302 to iphoneTarget(env), Safari and in-app
//                browsers alike, before any gym lookup (a wrong code goes there too; the app's own gym search handles it):
//                the App Store once APP_STORE_URL is set, else the TestFlight public link in IPHONE_TEST_URL (set only by
//                task 4.3, after Apple's beta review approves a build). Both empty (today): a "coming soon" page, with the
//                gym when the code is known. An iPhone or iPad that asks for the computer site says "Macintosh"; the page
//                itself spots it by touch and goes to the same address (`iphone` in window.__APP__).
//   other (a computer, anything else)  a page with a QR code to open on the phone, and both stores (App Store "coming soon"
//                until APP_STORE_URL is set).
// F480 (R-1220, 23 Dec 2026; openspec/changes/phone-in-computer-mode, D1 to D10): a phone whose browser asks for computer
// pages ("Desktop site") sends a computer's name, so the Worker answers "other". The Worker cannot see touch; the PAGE asks the
// phone itself (phoneKind in the PHONE block of join.html, get-app.html and checkin.html) and shows the phone way: on Android
// one button that opens the app or the Google Play app, never the QR code. Every kind of visitor and its answer for every gym
// link: phoneVisitors.mjs (appLink.test.mjs crosses the whole list with the links). An Android Chrome under SKIP_FROM_CHROME
// gets the page with the button too (D13): our 302 opens Google Play as a web page inside it, a tap opens the Play app.

export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.mettleup.app';

/**
 * R-782/R-911: Google Play with the gym's code in the install referrer ("gym=QA0002"). Straight to play.google.com, never
 * through /app: that redirect drops the referrer. join.html and checkin.html build the same address in their LINKS block
 * (deploy/panel/linkPages.test.mjs checks the two agree). PURE.
 */
export function playForGym(code) {
  return `${PLAY_URL}&referrer=${encodeURIComponent(`gym=${code}`)}`;
}

/** R-1408: the campaign fields that Google Play's own report reads. */
const CAMPAIGN = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

/**
 * R-1408: the campaign code of an address (from an ad or a reel) as an install referrer: "&referrer=<encoded>", or ''. Only
 * the five utm fields with plain values; nothing else of the address goes on. The app looks for "gym=" there and finds none
 * (apps/mobile/src/shop/installReferrer.ts). PURE.
 */
export function campaignRef(search) {
  const q = new URLSearchParams(search ?? '');
  const parts = CAMPAIGN.filter((k) => /^[\w.-]{1,60}$/.test(q.get(k) ?? '')).map((k) => `${k}=${q.get(k)}`);
  return parts.length ? `&referrer=${encodeURIComponent(parts.join('&'))}` : '';
}

/** R-1408: true only when the iPhone has its own 200 places (F652). Until then no page says that they exist. */
export const PLUS_ON_IPHONE = false;
const HQ_PLUS = 'https://hq.mettleup.fit/plus-life/status';
const PLUS_WAIT_MS = 1_500;
/** The label "New Year offer" goes away by itself on 1 February 2027 (India). */
const NEW_YEAR_ENDS = Date.UTC(2027, 0, 31, 18, 30);

/**
 * R-1408: may /get-app show the card "MettleUp Plus, free for life"? HQ says it (deploy/hq/plusLifeStatus.js: the switch in
 * HQ, and 10 or more places left; HQ keeps its answer 10 minutes). No answer in 1.5 seconds = no card. Never throws.
 */
export async function plusCards(env, now = Date.now()) {
  let android = false;
  try {
    const res = await env.HQ_PUSH.fetch(HQ_PLUS, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(PLUS_WAIT_MS) });
    android = res.ok && (await res.json()).open === true;
  } catch { /* quiet: no binding, an older HQ or a slow one: the page without the card */ }
  return { android, iphone: PLUS_ON_IPHONE, newYear: now < NEW_YEAR_ENDS };
}

/** R-911: the gym link's Join button: the MettleUp app's "Join <gym>" screen; without the app, `fallback`. PURE. */
export function joinIntent(code, fallback) {
  return `intent://j/${code}#Intent;scheme=mettleup;package=com.mettleup.app;S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
}

/** Link-preview fetchers and search crawlers, by name. Checked before the phone kinds (Googlebot says "Android"). */
const BOT =
  /facebookexternalhit|facebookcatalog|facebot|meta-externalagent|^whatsapp\/|adsbot-google|mediapartners-google|twitterbot|slackbot|telegrambot|linkedinbot|discordbot|skypeuripreview|pinterestbot|redditbot|applebot|googlebot|google-inspectiontool|googleother|bingbot|duckduckbot|yandexbot|baiduspider|embedly|iframely|vkshare|petalbot|(^|[^a-z])(bot|crawler|spider|preview)([^a-z]|$)/i;

/** Which kind of visitor: 'bot' | 'android' | 'ios' | 'other'. PURE. */
export function deviceOf(userAgent) {
  const ua = String(userAgent ?? '');
  if (BOT.test(ua)) return 'bot';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  return 'other';
}

/**
 * R-1013: an Android app's own browser (a WebView) rather than a real browser: "; wv)" is Android's WebView mark (Instagram,
 * Facebook, the Google app, Line...); the named apps are caught even when they leave it out. PURE.
 */
export function inAppBrowser(userAgent) {
  const ua = String(userAgent ?? '');
  return /;\s*wv\)|FB_IAB|FBAN\/|FBAV\/|Instagram|Snapchat|\bLine\/|musical_ly|BytedanceWebview|TikTok|LinkedInApp/i.test(ua);
}

/**
 * F480: an Android app's own view of our page (a phone maker's scanner, any app's WebView), where a tap must never replace
 * the page. Not Instagram, Facebook and the Google app: their link handling works today, so they keep today's way. PURE.
 */
export function ownView(userAgent) {
  return inAppBrowser(userAgent) && !/Instagram|FB_IAB|FBAN\/|FBAV\/|\bGSA\//i.test(String(userAgent ?? ''));
}

/**
 * F480 D13: from this Chrome version on, a phone's browser hands our 302 to the Google Play app. An older one opens Google
 * Play as a web page inside itself, where nobody can install; after a TAP it does open the app, so it gets the page with the
 * button. Cloud phones, plain scans (runs 51337929530 and 51344012423): 69 and 74 never open the app, 83 did 8 of 8, 91 did 7 of
 * 8, and 109, 113, 120 and 133 always. So the line is 100: above the one miss and below every version that always worked.
 */
export const SKIP_FROM_CHROME = 100;

/** F480: an Android browser too old for the 302, by the "Chrome/<n>" in its name (Samsung Internet, Edge... carry one). PURE. */
export function oldChrome(userAgent) {
  const m = /\bChrome\/(\d+)/.exec(String(userAgent ?? ''));
  return !!m && Number(m[1]) < SKIP_FROM_CHROME;
}

/**
 * R-1013: does /j/<CODE> skip the gym page for this visitor? Only an Android phone's real browser, not too old for it
 * (oldChrome), and only while the Worker var JOIN_LINK_PLAY is exactly "on". PURE.
 */
export function joinSkipsPage(env, userAgent) {
  return env?.JOIN_LINK_PLAY === 'on' && deviceOf(userAgent) === 'android' && !inAppBrowser(userAgent) && !oldChrome(userAgent);
}

/**
 * R-1013: where an Android browser goes from /j/<CODE> once the gym lookup has answered: a gym (or no answer from the gym
 * server: undefined) -> Google Play with the code in the install referrer (the app checks the code itself); no such gym
 * (null) -> null, the page that says the link does not work. PURE.
 */
export function joinPlayTarget(code, gym) {
  return gym === null ? null : playForGym(code);
}

/**
 * The App Store address from the Worker var APP_STORE_URL, or '' (not out yet). Only an apps.apple.com address counts, so a
 * typo can never send people somewhere else. PURE.
 */
export function appStoreUrl(env) {
  const raw = String(env?.APP_STORE_URL ?? '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && u.hostname === 'apps.apple.com' && /\/app\//.test(u.pathname) ? u.href : '';
  } catch {
    return '';
  }
}

/**
 * R-1080 F398: the TestFlight public link from the Worker var IPHONE_TEST_URL, or '' (not set). Only
 * https://testflight.apple.com/join/<letters and digits> counts, so a typo can never send people somewhere else. PURE.
 */
export function iphoneTestUrl(env) {
  const raw = String(env?.IPHONE_TEST_URL ?? '').trim();
  return /^https:\/\/testflight\.apple\.com\/join\/[A-Za-z0-9]+$/.test(raw) ? raw : '';
}

/** R-1080 F398: where an iPhone goes: the App Store once it is set (it wins), else the TestFlight link, else '' (the page). PURE. */
export function iphoneTarget(env) {
  return appStoreUrl(env) || iphoneTestUrl(env);
}

/**
 * What the pages get written into them (window.__APP__): the visitor's kind as the Worker saw it, and the stores. F480:
 * `iphone` = where every iPhone goes (for an iPhone that calls itself a computer; `appStore` never holds the TestFlight
 * link, so a computer never shows it as "App Store"); `inApp` = an app's own view (ownView). `more` = other values. PURE.
 */
export function appBoot(env, device, inApp = false, more = {}) {
  const json = JSON.stringify({ device, play: PLAY_URL, appStore: appStoreUrl(env), iphone: iphoneTarget(env), inApp, ...more }).replace(/</g, '\\u003c');
  return `<script>window.__APP__=${json};</script>`;
}

const SAME_EVERYWHERE = { 'Cache-Control': 'no-store', Vary: 'User-Agent' };

/** A 302 that no cache keeps for another kind of phone. */
export function goTo(to) {
  return new Response(null, { status: 302, headers: { Location: to, ...SAME_EVERYWHERE } });
}

/**
 * /j/<CODE> before the gym page is drawn: an iPhone or iPad goes straight to iphoneTarget (the App Store once APP_STORE_URL
 * is set, else the TestFlight link in IPHONE_TEST_URL). null = draw the gym page (every other case). PURE.
 */
export function joinRedirect(env, userAgent) {
  const to = iphoneTarget(env);
  return to && deviceOf(userAgent) === 'ios' ? to : null;
}

/**
 * GET /app (and /app/): the smart link without a gym. Android: Google Play. iPhone: iphoneTarget once one is set (App
 * Store, else TestFlight). Everyone else (an Android app's own view, an old Chrome (F480 D13), a computer, a link preview): public/get-app.html with
 * window.__APP__ written in.
 */
export async function handleAppLink(request, env) {
  const userAgent = request.headers.get('User-Agent');
  const device = deviceOf(userAgent);
  const inApp = ownView(userAgent);
  const needsTap = oldChrome(userAgent) && !inAppBrowser(userAgent);
  const play = PLAY_URL + campaignRef(new URL(request.url).search);
  if (device === 'android' && !inApp && !needsTap) return goTo(play);
  const iphone = iphoneTarget(env);
  if (device === 'ios' && iphone) return goTo(iphone);
  return appPage(request, env, appBoot(env, device, inApp, { play }), play);
}

/**
 * GET /get-app (R-1408): the page for everyone. `everyone` tells the page to send nobody on by itself. `iphone` stays empty:
 * this page never names TestFlight.
 */
export async function handleGetApp(request, env) {
  const userAgent = request.headers.get('User-Agent');
  const play = PLAY_URL + campaignRef(new URL(request.url).search);
  return appPage(request, env, appBoot(env, deviceOf(userAgent), ownView(userAgent), { play, iphone: '', everyone: true, plus: await plusCards(env) }), play);
}

/** public/get-app.html with `boot` written in; when the page is missing, Google Play. */
async function appPage(request, env, boot, play) {
  // html_handling serves /get-app.html at /get-app. Never a "not modified": the page differs by phone.
  const ask = new Request(new URL('/get-app', request.url), { headers: { Accept: 'text/html' } });
  const page = await env.ASSETS.fetch(ask);
  if (!page.ok) return goTo(play);
  const html = (await page.text()).replace('</head>', () => `${boot}</head>`);
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      ...SAME_EVERYWHERE,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  });
}
