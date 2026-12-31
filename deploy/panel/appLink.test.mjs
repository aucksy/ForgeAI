// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). R-579 (15 Nov 2026): the one smart app link.
// Every kind of visitor, with and without a gym code, with APP_STORE_URL empty (today) and set (the iPhone app is out).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { PLAY_URL, appBoot, plusCards, appStoreUrl, deviceOf, inAppBrowser, iphoneTarget, iphoneTestUrl, joinPlayTarget, joinRedirect, joinSkipsPage, ownView, playForGym } from './appLink.js';
import { LINKS, VISITORS } from './phoneVisitors.mjs';
import worker from './worker.js';

const UA = {
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  oppo: 'Mozilla/5.0 (Linux; Android 15; CPH2629 Build/UKQ1.231108.001) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36',
  // A phone brand with "bot" inside its name is still a phone.
  cubot: 'Mozilla/5.0 (Linux; Android 12; CUBOT X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  facebookInApp: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0;]',
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  whatsappAndroid: 'WhatsApp/2.24.22.79 A',
  whatsappIphone: 'WhatsApp/2.24.22.79 i',
  facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  // iMessage's link preview names two bots at once.
  imessage: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0',
  telegram: 'TelegramBot (like TwitterBot)',
  googlebotPhone: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  // R-1013: Google's ad crawlers: "bot" comes after letters, so the plain word rule misses them.
  adsbotPhone: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 (compatible; AdsBot-Google-Mobile; +http://www.google.com/mobile/adsbot.html)',
  mediapartners: 'Mediapartners-Google',
  // R-1013: in-app browsers on Android (they cannot be trusted to hand Google Play the gym code).
  instagram: 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.102 Mobile Safari/537.36 Instagram 356.0.0.41.101 Android (34/14; 450dpi; 1080x2340; samsung; SM-A546E; a54x; s5e8835; en_IN; 655000000)',
  googleApp: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 GSA/15.40.36.29.arm64',
  anyWebView: 'Mozilla/5.0 (Linux; Android 13; RMX3630 Build/TP1A.220905.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.146 Mobile Safari/537.36',
  facebookOld: 'Mozilla/5.0 (Linux; Android 12; M2101K6P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 [FBAN/EMA;FBLC/en_US;FBAV/400.0.0.10.100;]',
  snapchat: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 Snapchat/13.10.0.44 (like Safari/604.1)',
  line: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 Line/14.19.1',
  tiktok: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 musical_ly_2023709030 BytedanceWebview/d8a21c6',
};
const STORE = 'https://apps.apple.com/in/app/mettleup/id6700000000';

test('deviceOf: each kind of visitor', () => {
  for (const k of ['androidChrome', 'samsung', 'oppo', 'cubot', 'facebookInApp']) assert.equal(deviceOf(UA[k]), 'android', k);
  for (const k of ['iphoneSafari', 'iphoneChrome', 'ipad']) assert.equal(deviceOf(UA[k]), 'ios', k);
  for (const k of ['windows', 'mac']) assert.equal(deviceOf(UA[k]), 'other', k);
  for (const k of ['whatsappAndroid', 'whatsappIphone', 'facebook', 'imessage', 'telegram', 'googlebotPhone', 'adsbotPhone', 'mediapartners']) assert.equal(deviceOf(UA[k]), 'bot', k);
  assert.equal(deviceOf(''), 'other');
  assert.equal(deviceOf(null), 'other');
});

test('APP_STORE_URL: empty today; only an apps.apple.com app address counts', () => {
  const wr = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  const vars = JSON.parse(/"vars": (\{[^}]*\})/.exec(wr)[1]);
  assert.equal(vars.APP_STORE_URL, '', 'the iPhone app is not out: the var stays empty until it is');
  assert.equal(appStoreUrl(vars), '');
  assert.equal(appStoreUrl({}), '');
  assert.equal(appStoreUrl(undefined), '');
  assert.equal(appStoreUrl({ APP_STORE_URL: ` ${STORE} ` }), STORE);
  for (const bad of ['http://apps.apple.com/in/app/x/id1', 'https://apps.apple.com.evil.example/app/x', 'https://example.com/app/x', 'apps.apple.com/app/x', 'https://apps.apple.com/in/developer/x', 'yes']) {
    assert.equal(appStoreUrl({ APP_STORE_URL: bad }), '', bad);
  }
  assert.equal(joinRedirect({}, UA.iphoneSafari), null);
  assert.equal(joinRedirect({ APP_STORE_URL: STORE }, UA.iphoneSafari), STORE);
  assert.equal(joinRedirect({ APP_STORE_URL: STORE }, UA.androidChrome), null);
  assert.equal(joinRedirect({ APP_STORE_URL: STORE }, UA.windows), null);
  assert.equal(joinRedirect({ APP_STORE_URL: STORE }, UA.whatsappIphone), null, 'a link preview always gets the page');
});

test('appBoot: what the pages are told, and a store address can never close the script tag', () => {
  assert.equal(appBoot({}, 'ios'), `<script>window.__APP__={"device":"ios","play":"${PLAY_URL}","appStore":"","iphone":"","inApp":false};</script>`);
  assert.equal(appBoot({}, 'android', true), `<script>window.__APP__={"device":"android","play":"${PLAY_URL}","appStore":"","iphone":"","inApp":true};</script>`);
  assert.match(appBoot({ APP_STORE_URL: STORE }, 'other'), new RegExp(`"appStore":"${STORE.replace(/[./]/g, '\\$&')}"`));
  assert.doesNotMatch(appBoot({ APP_STORE_URL: 'https://apps.apple.com/app/</script>' }, 'other').slice(8, -9), /<\//);
});

// ---------------------------------------------------------------- the Worker, /app

const PAGE = readFileSync(new URL('../../apps/dashboard/public/get-app.html', import.meta.url), 'utf8');
function fakeEnv(vars = {}) {
  const seen = [];
  return {
    seen,
    env: {
      LANDING: 'live',
      MOVE: 'on',
      ...vars,
      ASSETS: {
        fetch: async (req) => {
          const path = new URL(req.url).pathname;
          seen.push(path);
          return path === '/get-app' ? new Response(PAGE, { headers: { 'Content-Type': 'text/html' } }) : new Response(`asset ${path}`, { headers: { 'Content-Type': 'text/html' } });
        },
      },
    },
  };
}
const ctx = { waitUntil() {} };
const ask = (env, path, ua) => worker.fetch(new Request(`https://app.mettleup.fit${path}`, { headers: ua ? { 'User-Agent': ua } : {} }), env, ctx);

test('/app on Android (Chrome, Samsung Internet, an OPPO, a Facebook in-app browser): one 302 to Google Play, no page', async () => {
  for (const vars of [{}, { APP_STORE_URL: STORE }]) {
    const { env, seen } = fakeEnv(vars);
    for (const k of ['androidChrome', 'samsung', 'oppo', 'cubot', 'facebookInApp']) {
      for (const p of ['/app', '/app/']) {
        const res = await ask(env, p, UA[k]);
        assert.equal(res.status, 302, `${k} ${p}`);
        assert.equal(res.headers.get('Location'), PLAY_URL, k);
        assert.equal(res.headers.get('Cache-Control'), 'no-store');
        assert.equal(res.headers.get('Vary'), 'User-Agent', 'no cache may hand another phone this answer');
        assert.equal(res.headers.get('Set-Cookie'), null, 'no cookie');
      }
    }
    assert.deepEqual(seen, [], 'Android never waits for a page');
    // F480: a scanner's own view gets the page with one button; Instagram and the Google app keep Google Play.
    const own = await ask(env, '/app', UA.anyWebView);
    assert.equal(own.status, 200);
    assert.match(await own.text(), /"device":"android",[^<]*"inApp":true\};/);
    for (const k of ['instagram', 'googleApp']) assert.equal((await ask(env, '/app', UA[k])).headers.get('Location'), PLAY_URL, k);
  }
});

test('/app on an iPhone or iPad: "coming soon" while APP_STORE_URL is empty; straight to the App Store once it is set', async () => {
  const today = fakeEnv();
  for (const k of ['iphoneSafari', 'iphoneChrome', 'ipad']) {
    const res = await ask(today.env, '/app', UA[k]);
    assert.equal(res.status, 200, k);
    assert.equal(res.headers.get('Vary'), 'User-Agent');
    assert.match(res.headers.get('Content-Type'), /^text\/html/);
    const html = await res.text();
    assert.match(html, /window\.__APP__=\{"device":"ios","play":"[^"]+","appStore":"","iphone":"","inApp":false\};<\/script><\/head>/, k);
    assert.match(html, /iPhone app coming soon/);
  }
  const out = fakeEnv({ APP_STORE_URL: STORE });
  for (const k of ['iphoneSafari', 'iphoneChrome', 'ipad']) {
    const res = await ask(out.env, '/app', UA[k]);
    assert.equal(res.status, 302, k);
    assert.equal(res.headers.get('Location'), STORE, k);
    assert.equal(res.headers.get('Vary'), 'User-Agent');
  }
  assert.deepEqual(out.seen, []);
});

test('/app on a computer (Windows, Mac, no User-Agent): the QR page with both stores', async () => {
  for (const [vars, store] of [[{}, ''], [{ APP_STORE_URL: STORE }, STORE]]) {
    const { env } = fakeEnv(vars);
    for (const ua of [UA.windows, UA.mac, undefined]) {
      const res = await ask(env, '/app', ua);
      assert.equal(res.status, 200, String(ua));
      const html = await res.text();
      assert.ok(html.includes(`window.__APP__=${JSON.stringify({ device: 'other', play: PLAY_URL, appStore: store, iphone: store, inApp: false })}`), String(ua));
      assert.match(html, /id="computer"/);
      assert.match(html, /id="qr"/);
      assert.match(html, /Google Play/);
      assert.match(html, /App Store/);
    }
  }
});

test('/app for a link preview (WhatsApp, Facebook, iMessage, Telegram): a proper preview, never a redirect', async () => {
  for (const vars of [{}, { APP_STORE_URL: STORE }]) {
    const { env } = fakeEnv(vars);
    for (const k of ['whatsappAndroid', 'whatsappIphone', 'facebook', 'imessage', 'telegram', 'googlebotPhone']) {
      const res = await ask(env, '/app', UA[k]);
      assert.equal(res.status, 200, k);
      const html = await res.text();
      assert.match(html, /<meta property="og:title" content="Get the MettleUp app">/, k);
      assert.match(html, /<meta property="og:image" content="https:\/\/mettleup\.fit\/brand\/og-1200x630\.png">/);
      assert.match(html, /<meta property="og:description" content="[^"]{40,}">/);
      assert.match(html, /"device":"bot"/);
    }
  }
});

test('/app: a missing page falls back to Google Play, and the old address and mettleup.fit reach the same link', async () => {
  const env = { ASSETS: { fetch: async () => new Response('Not found', { status: 404 }) } };
  const res = await ask(env, '/app', UA.windows);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('Location'), PLAY_URL);
  const { env: e2 } = fakeEnv();
  const old = await worker.fetch(new Request('https://forgeai.aakashpahuja.in/app', { headers: { 'User-Agent': UA.androidChrome } }), e2, ctx);
  assert.equal(old.headers.get('Location'), PLAY_URL);
  const site = await worker.fetch(new Request('https://mettleup.fit/app', { headers: { 'User-Agent': UA.iphoneSafari } }), e2, ctx);
  assert.equal(site.status, 301);
  assert.equal(site.headers.get('Location'), 'https://app.mettleup.fit/app');
});

// ---------------------------------------------------------------- R-1408: /get-app, the page for everyone, and campaign codes

const TEST_LINK = 'https://testflight.apple.com/join/g6kf32E3';

test('R-1408 /get-app: every device gets the page, nobody is sent on, and the page is never told the TestFlight link', async () => {
  for (const vars of [{ IPHONE_TEST_URL: TEST_LINK }, { APP_STORE_URL: STORE, IPHONE_TEST_URL: TEST_LINK }]) {
    const { env } = fakeEnv(vars);
    for (const [k, device] of [['androidChrome', 'android'], ['samsung', 'android'], ['facebookInApp', 'android'], ['instagram', 'android'], ['iphoneSafari', 'ios'], ['ipad', 'ios'], ['windows', 'other'], ['mac', 'other'], ['whatsappAndroid', 'bot']]) {
      for (const p of ['/get-app', '/get-app/']) {
        const res = await ask(env, p, UA[k]);
        assert.equal(res.status, 200, `${k} ${p}`);
        assert.equal(res.headers.get('Cache-Control'), 'no-store');
        assert.equal(res.headers.get('Vary'), 'User-Agent');
        const html = await res.text();
        const app = JSON.parse(/window\.__APP__=(\{.*?\});<\/script><\/head>/.exec(html)[1]);
        assert.equal(typeof app.plus.newYear, 'boolean');
        delete app.plus.newYear;
        assert.deepEqual(app, { device, play: PLAY_URL, appStore: vars.APP_STORE_URL ?? '', iphone: '', inApp: false, everyone: true, plus: { android: false, iphone: false } }, k);
        assert.ok(!html.includes(TEST_LINK), `${k}: no TestFlight link`);
      }
    }
  }
});

test('R-1408 the card about MettleUp Plus follows the switch in HQ; no answer, a slow or an older HQ = no card', async () => {
  const hq = (reply) => ({ HQ_PUSH: { fetch: async (url, init) => { assert.equal(url, 'https://hq.mettleup.fit/plus-life/status'); return reply(init); } } });
  const json = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });
  const JAN = Date.UTC(2027, 0, 10);
  assert.deepEqual(await plusCards(hq(json({ open: true })), JAN), { android: true, iphone: false, newYear: true });
  assert.equal((await plusCards(hq(json({ open: true })), Date.UTC(2027, 1, 1))).newYear, false, 'the label "New Year offer" ends');
  // R-1409: the iPhone has its own places.
  assert.deepEqual(await plusCards(hq(json({ open: false, iphone: true })), JAN), { android: false, iphone: true, newYear: true });
  assert.deepEqual(await plusCards(hq(json({ open: true, iphone: true })), JAN), { android: true, iphone: true, newYear: true });
  assert.equal((await plusCards(hq(json({ open: true, iphone: 'true' })), JAN)).iphone, false);
  assert.equal((await plusCards(hq(json(null)), JAN)).android, false);
  const slow = (init) => new Promise((_, no) => init.signal.addEventListener('abort', () => no(new Error('slow'))));
  const alive = setInterval(() => {}, 100); // AbortSignal.timeout alone does not keep node running
  for (const env of [{}, hq(json({ open: false })), hq(json({ open: 'true' })), hq(json({ open: true }, 500)), hq(async () => new Response('<html>')), hq(async () => new Response(null, { status: 302 })), hq(slow)]) {
    assert.equal((await plusCards(env, JAN)).android, false);
  }
  clearInterval(alive);
  const { env } = fakeEnv(hq(json({ open: true })));
  assert.match(await (await ask(env, '/get-app', UA.androidChrome)).text(), /"plus":\{"android":true,"iphone":false,/);
});

test('R-1408 a campaign code goes to Google Play, on both addresses; nothing else of the address does', async () => {
  const REEL = `${PLAY_URL}&referrer=utm_source%3Dinstagram%26utm_campaign%3Dreel-1`;
  const { env } = fakeEnv({ IPHONE_TEST_URL: TEST_LINK });
  for (const [q, to] of [
    ['?utm_source=instagram&utm_campaign=reel-1', REEL],
    ['?utm_campaign=reel-1&phone=9800000000&utm_source=instagram&gym=QA0002', REEL],
    ['?utm_source=a%26gym%3DQA0002', PLAY_URL],
    ['?utm_source=%3C/script%3E', PLAY_URL],
    [`?utm_source=${'x'.repeat(61)}`, PLAY_URL],
    ['?gym=QA0002', PLAY_URL],
    ['', PLAY_URL],
  ]) {
    assert.equal((await ask(env, `/app${q}`, UA.androidChrome)).headers.get('Location'), to, q);
    const html = await (await ask(env, `/get-app${q}`, UA.androidChrome)).text();
    assert.equal(JSON.parse(/window\.__APP__=(\{.*?\});<\/script><\/head>/.exec(html)[1]).play, to, q);
  }
  // Still works: an iPhone on /app goes to TestFlight as before, with or without a code.
  assert.equal((await ask(env, '/app?utm_source=instagram', UA.iphoneSafari)).headers.get('Location'), TEST_LINK);
  // mettleup.fit/get-app reaches the page with its code.
  const site = await worker.fetch(new Request('https://mettleup.fit/get-app?utm_source=instagram', { headers: { 'User-Agent': UA.androidChrome } }), env, ctx);
  assert.equal(site.headers.get('Location'), 'https://app.mettleup.fit/get-app?utm_source=instagram');
  // The page is missing: Google Play, with the code.
  const gone = { ASSETS: { fetch: async () => new Response('Not found', { status: 404 }) } };
  assert.equal((await ask(gone, '/get-app?utm_source=instagram&utm_campaign=reel-1', UA.windows)).headers.get('Location'), REEL);
});

test('R-1408 the member website: "Get the app" opens the page for everyone, "Get it on Google Play" keeps /app; no word about TestFlight', () => {
  const site = readFileSync(new URL('../../apps/dashboard/public/member-site/index.html', import.meta.url), 'utf8');
  const links = [...site.matchAll(/<a class="btn[^"]*" href="(https:\/\/app\.mettleup\.fit\/[^"]*)" data-dl[^>]*>(?:<svg.*?<\/svg>)?(?:<span[^>]*>)?([^<]*)/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(links, [
    ['Get the app, free', 'https://app.mettleup.fit/get-app'],
    ['Get it on Google Play', 'https://app.mettleup.fit/app'],
    ['Get the app', 'https://app.mettleup.fit/get-app'],
  ]);
  assert.ok(!site.includes('TestFlight'));
});

// ---------------------------------------------------------------- the Worker, /j/<CODE> (the smart link with a gym)

/** The Workers runtime's HTMLRewriter and cache, just enough for joinPage: head handlers get an element that records appends. */
function workersRuntime() {
  const appended = [];
  class FakeRewriter {
    constructor() {
      this.handlers = [];
    }
    on(selector, handler) {
      this.handlers.push([selector, handler]);
      return this;
    }
    transform(res) {
      const el = { append: (h) => appended.push(h), setInnerContent() {}, setAttribute() {} };
      for (const [sel, h] of this.handlers) if (sel === 'head') h.element(el);
      return res;
    }
  }
  const real = { HTMLRewriter: globalThis.HTMLRewriter, caches: globalThis.caches, fetch: globalThis.fetch };
  globalThis.HTMLRewriter = FakeRewriter;
  globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };
  globalThis.fetch = async () => new Response(JSON.stringify({ gymName: 'Shakti Gym', joinCode: 'QA0002' }), { headers: { 'Content-Type': 'application/json' } });
  return {
    appended,
    restore() {
      globalThis.HTMLRewriter = real.HTMLRewriter;
      globalThis.caches = real.caches;
      globalThis.fetch = real.fetch;
    },
  };
}

test('/j/<CODE> on an iPhone: the gym page ("coming soon") today; straight to the App Store once APP_STORE_URL is set', async () => {
  const rt = workersRuntime();
  try {
    const { env } = fakeEnv();
    const res = await ask(env, '/j/QA0002', UA.iphoneSafari);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Vary'), 'User-Agent');
    assert.ok(rt.appended.includes(appBoot({}, 'ios')), 'the page is told: an iPhone, no App Store yet');
    for (const k of ['iphoneSafari', 'iphoneChrome', 'ipad']) {
      const out = await ask(fakeEnv({ APP_STORE_URL: STORE }).env, '/j/QA0002', UA[k]);
      assert.equal(out.status, 302, k);
      assert.equal(out.headers.get('Location'), STORE, k);
    }
  } finally {
    rt.restore();
  }
});

test('/j/<CODE> with the R-1013 switch off (main today): Android, a computer and a link preview get the gym page', async () => {
  const rt = workersRuntime();
  try {
    for (const vars of [{}, { APP_STORE_URL: STORE }, { JOIN_LINK_PLAY: 'off' }, { JOIN_LINK_PLAY: 'yes' }]) {
      for (const [k, device] of [['androidChrome', 'android'], ['samsung', 'android'], ['windows', 'other'], ['mac', 'other'], ['whatsappAndroid', 'bot'], ['facebook', 'bot']]) {
        rt.appended.length = 0;
        const { env, seen } = fakeEnv(vars);
        const res = await ask(env, '/j/QA0002', UA[k]);
        assert.equal(res.status, 200, k);
        assert.deepEqual(seen, ['/join'], k);
        assert.ok(rt.appended.includes(appBoot(vars, device)), `${k} is told it is "${device}"`);
      }
    }
    // A wrong code is still the page that says so, never a store.
    const bad = await ask(fakeEnv({ APP_STORE_URL: STORE }).env, '/j/NOPE', UA.iphoneSafari);
    assert.equal(bad.status, 404);
  } finally {
    rt.restore();
  }
});

// ---------------------------------------------------------------- R-1013: the gym link skips the page on Android

test('R-1080 F398 the switches in wrangler.jsonc: JOIN_LINK_PLAY "off" or "on" (on only after task 4.0), IPHONE_TEST_URL is our TestFlight link', () => {
  const wr = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  const vars = JSON.parse(/"vars": (\{[^}]*\})/.exec(wr)[1]);
  assert.ok(['off', 'on'].includes(vars.JOIN_LINK_PLAY), `JOIN_LINK_PLAY is exactly "off" or "on", not ${JSON.stringify(vars.JOIN_LINK_PLAY)}`);
  // "on" only with the task 4.0 gate line beside it (Play production 0.83.0+ read in Play Console).
  assert.match(wr, /R-1080 F398: set to "on" only after task 4\.0 reads Play production 0\.83\.0\+/);
  assert.equal(vars.IPHONE_TEST_URL, 'https://testflight.apple.com/join/g6kf32E3', 'set by task 4.3, after Apple approved 0.86.0');
  assert.match(wr, /IPHONE_TEST_URL {4}R-1080 F398: iPhone QR scans go to the TestFlight public link; set only by task 4\.3/);
  assert.equal(iphoneTarget(vars), 'https://testflight.apple.com/join/g6kf32E3', 'an iPhone browser goes to TestFlight');
});

test('R-1013 in-app browsers: every Android WebView (Instagram, Facebook, the Google app, any app) keeps the page; real browsers do not', () => {
  for (const k of ['facebookInApp', 'instagram', 'googleApp', 'anyWebView', 'facebookOld', 'snapchat', 'line', 'tiktok']) assert.equal(inAppBrowser(UA[k]), true, k);
  for (const k of ['androidChrome', 'samsung', 'oppo', 'cubot', 'iphoneSafari', 'windows']) assert.equal(inAppBrowser(UA[k]), false, k);
  // F480: an app's own view is every one of these but Instagram, Facebook and the Google app.
  for (const k of ['anyWebView', 'snapchat', 'line', 'tiktok']) assert.equal(ownView(UA[k]), true, k);
  for (const k of ['facebookInApp', 'facebookOld', 'instagram', 'googleApp', 'androidChrome', 'samsung', 'oppo', 'iphoneSafari', 'windows']) assert.equal(ownView(UA[k]), false, k);
  assert.equal(ownView(null), false);
  assert.equal(inAppBrowser(''), false);
  assert.equal(inAppBrowser(null), false);
});

test('R-1013 joinSkipsPage: only an Android browser, and only with the switch "on"', () => {
  const on = { JOIN_LINK_PLAY: 'on' };
  for (const k of ['androidChrome', 'samsung', 'oppo', 'cubot']) {
    assert.equal(joinSkipsPage(on, UA[k]), true, k);
    assert.equal(joinSkipsPage({}, UA[k]), false, `${k}: switch missing = off`);
    assert.equal(joinSkipsPage({ JOIN_LINK_PLAY: 'off' }, UA[k]), false, k);
    assert.equal(joinSkipsPage({ JOIN_LINK_PLAY: 'On ' }, UA[k]), false, `${k}: only the exact word "on"`);
  }
  for (const k of ['facebookInApp', 'instagram', 'googleApp', 'anyWebView', 'iphoneSafari', 'iphoneChrome', 'ipad', 'windows', 'mac', 'whatsappAndroid', 'googlebotPhone', 'adsbotPhone']) {
    assert.equal(joinSkipsPage(on, UA[k]), false, k);
  }
});

test('R-1013 joinPlayTarget: a known gym or a server that did not answer -> Google Play with the code; a wrong code -> the page', () => {
  assert.equal(joinPlayTarget('QA0002', { gymName: 'Shakti Gym', joinCode: 'QA0002' }), playForGym('QA0002'));
  assert.equal(joinPlayTarget('QA0002', undefined), playForGym('QA0002'), 'server down: the app checks the code itself');
  assert.equal(joinPlayTarget('NOPE00', null), null, 'no such gym: the page says the link does not work');
  assert.equal(playForGym('QA0002'), 'https://play.google.com/store/apps/details?id=com.mettleup.app&referrer=gym%3DQA0002');
});

/** workersRuntime with the gym server answering `answer` (a gym, null = no such gym, 'fail' = 500, 'hang' = never). */
function serverSays(answer) {
  const rt = workersRuntime();
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push(String(url));
    if (answer === 'fail') return new Response('down', { status: 500 });
    if (answer === 'hang') {
      // AbortSignal.timeout's timer is unref'd: on Node 22 nothing else keeps the test alive while the real
      // Worker would wait, so the test was cancelled ("event loop has already resolved"). Hold a ref'd timer
      // until the abort (or a 10 s safety stop) settles the fake call.
      return new Promise((_, reject) => {
        const keepAlive = setInterval(() => {}, 1000);
        const stop = setTimeout(() => { clearInterval(keepAlive); reject(new Error('never aborted within 10 s')); }, 10000);
        const s = init && init.signal;
        if (s) s.addEventListener('abort', () => { clearInterval(keepAlive); clearTimeout(stop); reject(s.reason || new Error('aborted')); });
      });
    }
    return new Response(JSON.stringify(answer), { headers: { 'Content-Type': 'application/json' } });
  };
  return { ...rt, calls };
}

test('R-1013 /j/<CODE> with the switch on: an Android browser goes straight to Google Play with the gym code, no page', async () => {
  const rt = serverSays({ gymName: 'Shakti Gym', joinCode: 'QA0002' });
  try {
    for (const host of ['app.mettleup.fit', 'forgeai.aakashpahuja.in']) {
      for (const k of ['androidChrome', 'samsung', 'oppo', 'cubot']) {
        for (const path of ['/j/QA0002', '/j/qa0002/']) {
          const { env, seen } = fakeEnv({ JOIN_LINK_PLAY: 'on' });
          const res = await worker.fetch(new Request(`https://${host}${path}`, { headers: { 'User-Agent': UA[k] } }), env, ctx);
          assert.equal(res.status, 302, `${host} ${k} ${path}`);
          assert.equal(res.headers.get('Location'), playForGym('QA0002'), `${k}: the code rides in the install referrer, upper case`);
          assert.equal(res.headers.get('Cache-Control'), 'no-store');
          assert.equal(res.headers.get('Vary'), 'User-Agent', 'no cache may hand another phone this answer');
          assert.equal(res.headers.get('Set-Cookie'), null, 'no cookie');
          assert.deepEqual(seen, [], `${k}: the gym page is never drawn`);
        }
      }
    }
  } finally {
    rt.restore();
  }
});

test('R-1013 /j/<CODE> with the switch on: in-app browsers, iPhones, computers and link previews still get the gym page', async () => {
  const rt = serverSays({ gymName: 'Shakti Gym', joinCode: 'QA0002' });
  try {
    for (const [k, device] of [['facebookInApp', 'android'], ['instagram', 'android'], ['googleApp', 'android'], ['anyWebView', 'android'], ['iphoneSafari', 'ios'], ['ipad', 'ios'], ['windows', 'other'], ['mac', 'other'], ['whatsappAndroid', 'bot'], ['whatsappIphone', 'bot'], ['facebook', 'bot'], ['googlebotPhone', 'bot'], ['adsbotPhone', 'bot']]) {
      rt.appended.length = 0;
      const vars = { JOIN_LINK_PLAY: 'on' };
      const { env, seen } = fakeEnv(vars);
      const res = await ask(env, '/j/QA0002', UA[k]);
      assert.equal(res.status, 200, k);
      assert.deepEqual(seen, ['/join'], k);
      assert.ok(rt.appended.includes(appBoot(vars, device, ownView(UA[k]))), `${k} is told it is "${device}"`);
    }
    // Once the App Store app is out, an iPhone still goes to the App Store (R-579), switch or not.
    const ios = await ask(fakeEnv({ JOIN_LINK_PLAY: 'on', APP_STORE_URL: STORE }).env, '/j/QA0002', UA.iphoneSafari);
    assert.equal(ios.status, 302);
    assert.equal(ios.headers.get('Location'), STORE);
  } finally {
    rt.restore();
  }
});

test('R-1013 /j/<CODE> with the switch on, Android: a wrong code shows the page that says so; a server that fails still goes to Play', async () => {
  let rt = serverSays(null);
  try {
    const { env, seen } = fakeEnv({ JOIN_LINK_PLAY: 'on' });
    const res = await ask(env, '/j/NOPE00', UA.androidChrome);
    assert.equal(res.status, 404, 'no such gym: never sent to Google Play');
    assert.deepEqual(seen, ['/join']);
    const short = await ask(env, '/j/NOPE', UA.androidChrome);
    assert.equal(short.status, 404, 'a code of the wrong length is never a gym');
  } finally {
    rt.restore();
  }
  rt = serverSays('fail');
  try {
    const res = await ask(fakeEnv({ JOIN_LINK_PLAY: 'on' }).env, '/j/QA0002', UA.androidChrome);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('Location'), playForGym('QA0002'), 'the gym server is down: Play with the code; the app checks it');
  } finally {
    rt.restore();
  }
});

test('R-1013 a gym server that never answers: Android gets Google Play within about 3 seconds, not a blank wait', async () => {
  const rt = serverSays('hang');
  try {
    const t0 = performance.now(); // a stopwatch, not a date
    const res = await ask(fakeEnv({ JOIN_LINK_PLAY: 'on' }).env, '/j/QA0002', UA.androidChrome);
    const took = performance.now() - t0;
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('Location'), playForGym('QA0002'));
    assert.ok(took >= 2500 && took < 4500, `took ${took} ms`);
  } finally {
    rt.restore();
  }
});

test('R-1013 the desk hint and the comments no longer promise a gym page on Android', () => {
  const screen = readFileSync(new URL('../../apps/dashboard/src/crm/shop/InviteScreen.tsx', import.meta.url), 'utf8');
  const hinglish = readFileSync(new URL('../../apps/dashboard/src/crm/lang/hinglish.ts', import.meta.url), 'utf8');
  const invite = readFileSync(new URL('../../apps/dashboard/src/crm/shop/invite.ts', import.meta.url), 'utf8');
  const line = 'No app yet: on Android the link gets it from Google Play, and your gym opens by itself after install. On an iPhone the link opens TestFlight, Apple’s free app for apps that are not in the App Store yet. They install MettleUp there, then tap your link again. Gym not showing in their app? Give them code {code}.';
  assert.ok(screen.includes(line), 'the hint under the link');
  assert.ok(hinglish.includes(line), 'its Hinglish line exists under the same English key');
  for (const [name, text] of [['InviteScreen.tsx', screen], ['hinglish.ts', hinglish], ['invite.ts', invite]]) {
    assert.doesNotMatch(text, /the link shows how to get it|link's web page \(deploy\/panel\/join\.html\) shows the gym/, name);
    // R-1193: the gym's link sends an iPhone to TestFlight since F480, so the desk must not turn iPhone members away.
    assert.doesNotMatch(text, /iPhone app is coming soon|iPhone app jaldi aa rahi/, name);
  }
  const app = readFileSync(new URL('./appLink.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /\/j\/<CODE>: the gym page, whose one button/, 'appLink.js header still describes the old Android page');
});

test('the gym page and the app page: what each kind of phone is shown, and the QR drawer only on a computer', () => {
  const join = readFileSync(new URL('../../apps/dashboard/public/join.html', import.meta.url), 'utf8');
  for (const id of ['iphone', 'computer', 'qr', 'play', 'appstore', 'appstore-soon', 'iphone-next']) assert.match(join, new RegExp(`id="${id}"`), id);
  assert.doesNotMatch(join, /notandroid/);
  assert.doesNotMatch(join, /<script src="\/vendor\//, 'phones never download the QR drawer');
  assert.doesNotMatch(PAGE, /<script src="\/vendor\//);
  for (const html of [join, PAGE]) {
    assert.match(html, /location\.replace\(STORE\)/, 'an iPad that says "Macintosh" still goes to the App Store once it is set');
    assert.match(html, /navigator\.maxTouchPoints > 1/);
    assert.match(html, /iPhone app coming soon/);
  }
  // R-579 public words: nothing promised that is not live, no other gym software named.
  assert.doesNotMatch(join + PAGE, /\b(available now on iPhone|download for iPhone)\b/i);
  const headers = readFileSync(new URL('../../apps/dashboard/public/_headers', import.meta.url), 'utf8');
  assert.match(headers, /\/get-app\r?\n {2}! Content-Security-Policy\r?\n\/get-app\.html\r?\n {2}! Content-Security-Policy/);
});

// ---------------------------------------------------------------- R-1080 F398: the gym QR by phone kind (gym-join-link spec)

const TF = 'https://testflight.apple.com/join/g6kf32E3';
const IPHONE_INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.21.107 (iPhone15,3; iOS 18_1; en_IN; en; scale=3.00; 1290x2796; 653440000)';
const GYM = { gymName: 'Shakti Gym', joinCode: 'QA0002' };

test('R-1080 F398 iphoneTestUrl: only https://testflight.apple.com/join/<letters and digits>; iphoneTarget: the App Store wins', () => {
  assert.equal(iphoneTestUrl({ IPHONE_TEST_URL: TF }), TF);
  assert.equal(iphoneTestUrl({ IPHONE_TEST_URL: `  ${TF} ` }), TF, 'trimmed');
  for (const bad of ['', 'https://example.com/join/x', 'http://testflight.apple.com/join/g6kf32E3', 'https://testflight.apple.com/join/', 'https://testflight.apple.com/join/g6kf32E3/', 'https://testflight.apple.com/join/g6k-f32', 'https://testflight.apple.com.evil.example/join/g6kf32E3', 'https://testflight.apple.com/join/g6kf32E3?x=1', 'testflight.apple.com/join/g6kf32E3', 'yes']) {
    assert.equal(iphoneTestUrl({ IPHONE_TEST_URL: bad }), '', bad);
  }
  assert.equal(iphoneTestUrl({}), '');
  assert.equal(iphoneTestUrl(undefined), '');
  assert.equal(iphoneTarget({}), '');
  assert.equal(iphoneTarget({ IPHONE_TEST_URL: TF }), TF);
  assert.equal(iphoneTarget({ APP_STORE_URL: STORE }), STORE);
  assert.equal(iphoneTarget({ APP_STORE_URL: STORE, IPHONE_TEST_URL: TF }), STORE, 'App Store address wins later');
  assert.equal(iphoneTarget({ IPHONE_TEST_URL: 'https://example.com/join/x' }), '');
  // The pages keep "App Store coming soon": the appStore field never carries the TestFlight link (F480: `iphone` does).
  assert.match(appBoot({ IPHONE_TEST_URL: TF }, 'ios'), /"appStore":"","iphone":"https:\/\/testflight\.apple\.com\/join\/g6kf32E3"/);
});

test('R-1080 F398 Android browser goes to Play: Chrome (and a Chrome tab from Lens or the Google app) with the switch on -> 302 with gym%3D<code>', async () => {
  const rt = serverSays(GYM);
  try {
    for (const vars of [{ JOIN_LINK_PLAY: 'on' }, { JOIN_LINK_PLAY: 'on', IPHONE_TEST_URL: TF }]) {
      const { env, seen } = fakeEnv(vars);
      const res = await ask(env, '/j/QA0002', UA.androidChrome);
      assert.equal(res.status, 302);
      assert.equal(res.headers.get('Location'), 'https://play.google.com/store/apps/details?id=com.mettleup.app&referrer=gym%3DQA0002');
      assert.deepEqual(seen, []);
    }
  } finally {
    rt.restore();
  }
});

test('R-1080 F398 Android in-app browser keeps the page: any "; wv)" WebView, Instagram and the Google app\'s own view, never a 302', async () => {
  const rt = serverSays(GYM);
  try {
    for (const k of ['anyWebView', 'instagram', 'googleApp', 'facebookInApp']) {
      rt.appended.length = 0;
      const vars = { JOIN_LINK_PLAY: 'on', IPHONE_TEST_URL: TF };
      const { env, seen } = fakeEnv(vars);
      const res = await ask(env, '/j/QA0002', UA[k]);
      assert.equal(res.status, 200, k);
      assert.equal(res.headers.get('Location'), null, k);
      assert.deepEqual(seen, ['/join'], k);
      assert.ok(rt.appended.includes(appBoot(vars, 'android', ownView(UA[k]))), k);
    }
  } finally {
    rt.restore();
  }
});

test('R-1080 F398 iPhone (Safari and Instagram): page while IPHONE_TEST_URL is empty or wrong; 302 to TestFlight once set; the App Store wins', async () => {
  const rt = serverSays(GYM);
  try {
    for (const ua of [UA.iphoneSafari, IPHONE_INSTAGRAM]) {
      assert.equal(deviceOf(ua), 'ios');
      for (const vars of [{}, { IPHONE_TEST_URL: '' }, { IPHONE_TEST_URL: 'https://example.com/join/x' }]) {
        rt.appended.length = 0;
        const { env, seen } = fakeEnv({ JOIN_LINK_PLAY: 'on', ...vars });
        const res = await ask(env, '/j/QA0002', ua);
        assert.equal(res.status, 200, `${JSON.stringify(vars)} ${ua}`);
        assert.equal(res.headers.get('Location'), null);
        assert.deepEqual(seen, ['/join']);
        assert.ok(rt.appended.includes(appBoot({}, 'ios')), 'the page still says "App Store coming soon"');
      }
      const tf = await ask(fakeEnv({ JOIN_LINK_PLAY: 'on', IPHONE_TEST_URL: TF }).env, '/j/QA0002', ua);
      assert.equal(tf.status, 302, ua);
      assert.equal(tf.headers.get('Location'), TF, ua);
      assert.equal(tf.headers.get('Cache-Control'), 'no-store');
      assert.equal(tf.headers.get('Vary'), 'User-Agent');
      const both = await ask(fakeEnv({ APP_STORE_URL: STORE, IPHONE_TEST_URL: TF }).env, '/j/QA0002', ua);
      assert.equal(both.status, 302);
      assert.equal(both.headers.get('Location'), STORE, 'App Store address wins later');
    }
  } finally {
    rt.restore();
  }
});

test('R-1080 F398 /app on an iPhone: 302 to TestFlight once set; a wrong address keeps the "coming soon" page; the App Store wins', async () => {
  const set = fakeEnv({ IPHONE_TEST_URL: TF });
  for (const ua of [UA.iphoneSafari, IPHONE_INSTAGRAM, UA.ipad]) {
    const res = await ask(set.env, '/app', ua);
    assert.equal(res.status, 302, ua);
    assert.equal(res.headers.get('Location'), TF, ua);
  }
  assert.deepEqual(set.seen, []);
  const wrong = await ask(fakeEnv({ IPHONE_TEST_URL: 'https://example.com/join/x' }).env, '/app', UA.iphoneSafari);
  assert.equal(wrong.status, 200);
  assert.match(await wrong.text(), /"appStore":""/);
  const both = await ask(fakeEnv({ APP_STORE_URL: STORE, IPHONE_TEST_URL: TF }).env, '/app', UA.iphoneSafari);
  assert.equal(both.headers.get('Location'), STORE);
  // Android /app is unchanged: Google Play.
  const android = await ask(set.env, '/app', UA.androidChrome);
  assert.equal(android.headers.get('Location'), PLAY_URL);
});

test('R-1080 F398 still works: WhatsApp previews get the page and a computer gets the QR page, with both switches set', async () => {
  const rt = serverSays(GYM);
  try {
    const vars = { JOIN_LINK_PLAY: 'on', IPHONE_TEST_URL: TF };
    for (const [k, device] of [['whatsappAndroid', 'bot'], ['whatsappIphone', 'bot'], ['windows', 'other'], ['mac', 'other']]) {
      rt.appended.length = 0;
      const { env, seen } = fakeEnv(vars);
      const res = await ask(env, '/j/QA0002', UA[k]);
      assert.equal(res.status, 200, k);
      assert.equal(res.headers.get('Location'), null, k);
      assert.deepEqual(seen, ['/join'], k);
      assert.ok(rt.appended.includes(appBoot(vars, device)), `${k} is told it is "${device}"`);
    }
    for (const k of ['whatsappIphone', 'windows']) {
      const res = await ask(fakeEnv(vars).env, '/app', UA[k]);
      assert.equal(res.status, 200, `/app ${k}`);
    }
  } finally {
    rt.restore();
  }
});

test('R-1080 F398 wrong code: Android Chrome and a computer get the 404 page; an iPhone goes to TestFlight before any gym lookup (design D12)', async () => {
  const rt = serverSays(null);
  try {
    const vars = { JOIN_LINK_PLAY: 'on', IPHONE_TEST_URL: TF };
    for (const k of ['androidChrome', 'windows']) {
      const { env, seen } = fakeEnv(vars);
      const res = await ask(env, '/j/NOPE00', UA[k]);
      assert.equal(res.status, 404, k);
      assert.equal(res.headers.get('Location'), null, k);
      assert.deepEqual(seen, ['/join'], k);
    }
    rt.calls.length = 0;
    const ios = await ask(fakeEnv(vars).env, '/j/NOPE00', UA.iphoneSafari);
    assert.equal(ios.status, 302);
    assert.equal(ios.headers.get('Location'), TF, 'the app\'s own gym search handles a wrong code');
    assert.deepEqual(rt.calls, [], 'no gym lookup for an iPhone');
  } finally {
    rt.restore();
  }
});

// ---------------------------------------------------------------- F480 (R-1220): one list of phones for every gym link

const PAGE_OF = { j: 'join.html', app: 'get-app.html', c: 'checkin.html' };

/** The page's own PHONE block, run as plain script; null when the page has none (before F480). */
function phoneBlock(file) {
  const html = readFileSync(new URL(`../../apps/dashboard/public/${file}`, import.meta.url), 'utf8');
  const m = /\/\* PHONE \*\/([\s\S]*?)\/\* \/PHONE \*\//.exec(html);
  const quiet = { addEventListener() {} };
  return m ? new Function('document', 'window', `${m[1]}; return { phoneKind, inOwnView };`)(quiet, quiet) : null;
}

/** What the pages asked before F480: the name in the User-Agent, and touch for a "Macintosh" (join.html:206-210, 9ab1ea55e). */
function oldKind(v) {
  if (/Android/i.test(v.ua)) return 'android';
  return /iPhone|iPad|iPod/i.test(v.ua) || (/Macintosh/.test(v.ua) && v.touch > 1) ? 'ios' : 'computer';
}

test('F480 every kind of phone x every gym link: each has its answer, and the Worker and the page give it', async () => {
  const known = ['play', 'testflight', 'page:ios>testflight', 'page:android', 'page:android-own', 'page:ios', 'page:computer', 'page:same', 'page:preview'];
  const wrong = [];
  const vars = { JOIN_LINK_PLAY: 'on', IPHONE_TEST_URL: TF };
  const paths = { j: '/j/QA0002', app: '/app', c: '/c/QA0002', m: '/m/QA0002' };
  const rt = serverSays(GYM);
  try {
    for (const v of VISITORS) {
      for (const link of LINKS) {
        const want = v[link];
        const say = (got) => wrong.push(`${v.name} on "${link}": must get ${want}, gets ${got}`);
        // (a) an answer for every link; (d) never the computer page for a phone.
        if (!known.includes(want)) { say('no known answer in phoneVisitors.mjs'); continue; }
        if (v.phone && want === 'page:computer') { say('a phone may never have this answer'); continue; }
        // (b) the real Worker.
        rt.appended.length = 0;
        const res = await ask(fakeEnv(vars).env, paths[link], v.ua);
        const to = res.headers.get('Location');
        if (want === 'play' || want === 'testflight') {
          const target = want === 'testflight' ? TF : link === 'j' ? playForGym('QA0002') : PLAY_URL;
          if (res.status !== 302 || to !== target) say(`${res.status} ${to ?? 'a page'}`);
          continue;
        }
        if (res.status !== 200) { say(`${res.status} ${to}`); continue; }
        if (want === 'page:same' || want === 'page:preview') continue;
        // (c) the page's own answer, with what this phone's browser tells it.
        const boot = /window\.__APP__=(\{.*?\});<\/script>/.exec(rt.appended.join('') + (await res.text()));
        const app = JSON.parse(boot[1]);
        const block = phoneBlock(PAGE_OF[link]);
        const kind = block ? block.phoneKind({ userAgent: v.ua, platform: v.platform, maxTouchPoints: v.touch }, v.coarse, v.short) : oldKind(v);
        const own = block ? block.inOwnView(app, kind, v.ua, v.chrome) : false;
        const got = `page:${kind}${kind === 'android' && own ? '-own' : ''}${kind === 'ios' && link !== 'c' && app.iphone === TF ? '>testflight' : ''}`;
        if (got !== want) say(got);
      }
    }
  } finally {
    rt.restore();
  }
  assert.deepEqual(wrong, [], `phones with a wrong or missing answer:\n${wrong.join('\n')}`);
  assert.equal(new Set(VISITORS.map((v) => v.name)).size, VISITORS.length, 'each kind of visitor once');
});

test('F480 an old Chrome (under 100) gets the page with the button on /j/ and /app, every newer phone keeps the 302', async () => {
  const rt = serverSays(GYM);
  try {
    const vars = { JOIN_LINK_PLAY: 'on', IPHONE_TEST_URL: TF };
    const phone = (rest) => `Mozilla/5.0 (Linux; Android 9; SM-A505F) AppleWebKit/537.36 (KHTML, like Gecko) ${rest} Mobile Safari/537.36`;
    for (const [name, skips] of [
      ['Chrome/69.0.3497.100', false], ['Chrome/99.0.4844.88', false], ['Chrome/100.0.4896.127', true], ['Chrome/113.0.0.0', true], ['Chrome/133.0.0.0', true],
      ['SamsungBrowser/14.2 Chrome/87.0.4280.141', false], ['SamsungBrowser/26.0 Chrome/122.0.0.0', true],
      ['Chrome/98.0.4758.101 EdgA/98.0.1108.62', false], ['Chrome/130.0.0.0 EdgA/130.0.0.0', true],
      ['Gecko/68.0 Firefox/68.0', true], ['Version/4.0', true],
    ]) {
      for (const [path, play] of [['/j/QA0002', playForGym('QA0002')], ['/app', PLAY_URL]]) {
        rt.appended.length = 0;
        const res = await ask(fakeEnv(vars).env, path, phone(name));
        assert.equal(res.headers.get('Location'), skips ? play : null, `${name} ${path}`);
        assert.equal(res.status, skips ? 302 : 200, `${name} ${path}`);
        if (!skips) assert.match(rt.appended.join('') + (await res.text()), /"device":"android",[^<]*"inApp":false/, `${name} ${path}: a phone, not an own view`);
      }
      const poster = await ask(fakeEnv(vars).env, '/c/QA0002', phone(name));
      assert.equal(poster.status, 200, `${name}: the check-in poster always gets the page, there is no 302`);
    }
    // Instagram keeps its way on /app (D4), also with an old number.
    const insta = await ask(fakeEnv(vars).env, '/app', UA.instagram.replace('Chrome/130', 'Chrome/69'));
    assert.equal(insta.headers.get('Location'), PLAY_URL);
  } finally {
    rt.restore();
  }
});
