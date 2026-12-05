// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). R-911 (5 Dec 2026): the gym link page (/j/<CODE>), the
// check-in poster page (/c/<CODE>) and the app page (/app), the owner's minimal design (board
// https://claude.ai/artifact/PrceXXGstz6nuWrwqdGCqx): ONE language at a time with the member site's switch, no gym code on
// the gym link page, and a phone without the app goes straight to Google Play with the gym in the install referrer.
// The pages' look in each state, in English and Hindi, is driven in apps/dashboard/e2e/r911-uat.spec.mjs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';


const PUB = new URL('../../apps/dashboard/public/', import.meta.url);
const page = (f) => readFileSync(new URL(f, PUB), 'utf8');
const PAGES = ['join.html', 'checkin.html', 'get-app.html'];
const PLAY = 'https://play.google.com/store/apps/details?id=com.mettleup.app';
const PLAY_QA = `${PLAY}&referrer=gym%3DQA0002`;
// Hinglish in Latin letters, as the pages printed it under every English line before R-911.
const HINGLISH = /\b(kijiye|karein|dabaayein|lijiye|baniye|aapke|aapka|sambhal|maangiye|kholiye|bulaaya)\b/i;

/** The page's own block between /* NAME *\/ and /* /NAME *\/, run as plain script; returns what `ret` names. */
function block(html, name, ret) {
  const m = new RegExp(`/\\* ${name} \\*/([\\s\\S]*?)/\\* /${name} \\*/`).exec(html);
  assert.ok(m, `the page has its ${name} block`);
  return new Function(`${m[1]}; return ${ret};`)();
}

test('R-911 Google Play with the gym: appLink.js builds the store address and the app intent', { todo: 'R-911 build' }, async () => {
  const m = await import('./appLink.js');
  assert.equal(m.playForGym('QA0002'), PLAY_QA);
  assert.equal(
    m.joinIntent('QA0002', PLAY_QA),
    `intent://j/QA0002#Intent;scheme=mettleup;package=com.mettleup.app;S.browser_fallback_url=${encodeURIComponent(PLAY_QA)};end`,
  );
});

test('R-911 the gym link page: no app = straight to Google Play with the gym (no ?try=old, no ?noapp=1)', { todo: 'R-911 build' }, async () => {
  const m = await import('./appLink.js');
  const html = page('join.html');
  const L = block(html, 'LINKS', '{ playForGym, joinIntent }');
  assert.equal(L.playForGym('QA0002'), m.playForGym('QA0002'), 'the page and the Worker build the same store address');
  const intent = L.joinIntent('QA0002', L.playForGym('QA0002'));
  assert.equal(intent, m.joinIntent('QA0002', PLAY_QA));
  assert.equal(decodeURIComponent(/S\.browser_fallback_url=([^;]+);/.exec(intent)[1]), PLAY_QA);
  // The Join button's fallback is the store, never this page again.
  assert.match(html, /joinIntent\(gym\.joinCode, playForGym\(gym\.joinCode\)\)|joinIntent\(code, playForGym\(code\)\)/);
  assert.doesNotMatch(html, /'\?try=old'\)|base \+ '\?try=old'/);
  assert.doesNotMatch(html, /base \+ '\?noapp=1'/);
});

test('R-911 the check-in page: its Google Play button carries the gym too', { todo: 'R-911 build' }, async () => {
  const m = await import('./appLink.js');
  const L = block(page('checkin.html'), 'LINKS', '{ playForGym }');
  assert.equal(L.playForGym('QA0002'), m.playForGym('QA0002'));
  assert.match(page('checkin.html'), /\$\('download'\)\.href = playForGym\(/);
});

test('R-911 one language at a time: each page has English and Hindi word lists with the same keys, Hindi in Devanagari', { todo: 'R-911 build' }, () => {
  for (const f of PAGES) {
    const html = page(f);
    assert.doesNotMatch(html, HINGLISH, `${f} prints no Hinglish line`);
    const W = block(html, 'WORDS', 'WORDS');
    assert.deepEqual(Object.keys(W.hi).sort(), Object.keys(W.en).sort(), `${f}: every English line has its Hindi line`);
    for (const [k, v] of Object.entries(W.hi)) {
      if (/^(play|store)/.test(k)) continue;
      assert.match(v, /[\u0900-\u097F]/, `${f} hi.${k} is in Devanagari`);
    }
  }
});

test('R-911 the switch: the member site\'s saved choice, Hindi when the browser is Hindi, one button', { todo: 'R-911 build' }, () => {
  for (const f of PAGES) {
    const html = page(f);
    assert.match(html, /'mettleup\.site\.lang'/, `${f} uses the member site's key`);
    assert.match(html, /<button[^>]*id="lang"[^>]*>हिंदी<\/button>/, `${f} has the one switch, "हिंदी" first`);
    assert.match(html, /navigator\.languages/, `${f} reads the browser language when nothing is saved`);
  }
});

test('R-911 no gym code on the gym link page until "Gym not showing in the app?" is tapped', { todo: 'R-911 build' }, () => {
  const html = page('join.html');
  assert.doesNotMatch(html, /id="code-head"|Or type your gym|Your gym’s code/);
  assert.doesNotMatch(html, /id="getapp"/, 'no 3-step "get the app" list');
  // The code reaches the screen in one place only: the help line's tap handler (owner yes, 5 Dec 2026 ~13:30 IST).
  const writes = html.match(/textContent = [^;]*joinCode/g) || [];
  assert.deepEqual(writes, ['textContent = gym.joinCode']);
  assert.match(html, /\$\('codehelp-toggle'\)\.addEventListener\('click', function \(\) \{[\s\S]*?textContent = gym\.joinCode/);
});

test('R-911 the family: every public page people read shows one language (friend.html is the one later card)', { todo: 'R-911 build' }, () => {
  const later = new Set(['friend.html']); // R-911 C: later card
  for (const f of readdirSync(PUB).filter((n) => n.endsWith('.html'))) {
    if (later.has(f)) continue;
    assert.doesNotMatch(page(f), HINGLISH, `${f} prints a Hinglish line next to English`);
  }
});

// ---------------------------------------------------------------- the Worker

/** The Workers runtime just enough for joinPage: records head appends and the meta tags it sets. */
function runtime() {
  const seen = { appended: [], meta: {}, title: null };
  class Rw {
    constructor() {
      this.h = [];
    }
    on(sel, handler) {
      this.h.push([sel, handler]);
      return this;
    }
    transform(res) {
      for (const [sel, handler] of this.h) {
        handler.element({
          append: (x) => sel === 'head' && seen.appended.push(x),
          setInnerContent: (x) => sel === 'title' && (seen.title = x),
          setAttribute: (_k, v) => (seen.meta[sel] = v),
        });
      }
      return res;
    }
  }
  const real = { HTMLRewriter: globalThis.HTMLRewriter, caches: globalThis.caches, fetch: globalThis.fetch };
  globalThis.HTMLRewriter = Rw;
  globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };
  globalThis.fetch = async () => new Response(JSON.stringify({ gymName: 'Shakti Gym', joinCode: 'QA0002' }), { headers: { 'Content-Type': 'application/json' } });
  return { seen, restore: () => Object.assign(globalThis, real) };
}
const env = { LANDING: 'live', MOVE: 'on', ASSETS: { fetch: async () => new Response('<html><head><title>x</title></head></html>', { headers: { 'Content-Type': 'text/html' } }) } };
const get = async (path, ua) => (await import('./worker.js')).default.fetch(new Request(`https://app.mettleup.fit${path}`, { headers: { 'User-Agent': ua } }), env, { waitUntil() {} });

test('R-911 the WhatsApp and search preview of the gym link: "Join <gym> on MettleUp", no gym code', { todo: 'R-911 build' }, async () => {
  const rt = runtime();
  try {
    const res = await get('/j/QA0002', 'WhatsApp/2.24.22.79 A');
    assert.equal(res.status, 200);
    assert.equal(rt.seen.title, 'Join Shakti Gym on MettleUp');
    for (const sel of ['meta[property="og:title"]', 'meta[property="og:description"]', 'meta[name="description"]']) {
      assert.ok(rt.seen.meta[sel], sel);
      assert.doesNotMatch(rt.seen.meta[sel], /QA0002|code/i, `${sel} names no gym code`);
    }
  } finally {
    rt.restore();
  }
});

test('R-911 the check-in page is told the visitor\'s kind and the stores (its iPhone line follows the App Store)', { todo: 'R-911 build' }, async () => {
  const rt = runtime();
  try {
    await get('/c/QA0002', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1');
    assert.ok(rt.seen.appended.some((x) => x.startsWith('<script>window.__APP__=') && x.includes('"device":"ios"')));
  } finally {
    rt.restore();
  }
});
