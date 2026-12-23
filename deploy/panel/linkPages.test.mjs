// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). R-911 (5 Dec 2026): the gym link page (/j/<CODE>), the
// check-in poster page (/c/<CODE>) and the app page (/app), the owner's minimal design (board
// https://claude.ai/artifact/PrceXXGstz6nuWrwqdGCqx): ONE language at a time with the member site's switch, no gym code on
// the gym link page, and a phone without the app goes straight to Google Play with the gym in the install referrer.
// R-917 (owner, 5 Dec 2026): the second language is Hinglish (Hindi in Latin letters), button "Hinglish" / "English".
// The pages' look in each state, in English and Hinglish, is driven in apps/dashboard/e2e/r911-uat.spec.mjs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';


const PUB = new URL('../../apps/dashboard/public/', import.meta.url);
const page = (f) => readFileSync(new URL(f, PUB), 'utf8');
const PAGES = ['join.html', 'checkin.html', 'get-app.html'];
const PLAY = 'https://play.google.com/store/apps/details?id=com.mettleup.app';
const PLAY_QA = `${PLAY}&referrer=gym%3DQA0002`;
// Hinglish in Latin letters: the three link pages use it as their second language (R-917); no other page prints it.
const HINGLISH = /\b(kijiye|karein|dabaayein|lijiye|baniye|aapke|aapka|sambhal|maangiye|kholiye|bulaaya)\b/i;

/** The page's own block between /* NAME *\/ and /* /NAME *\/, run as plain script; returns what `ret` names. */
function block(html, name, ret) {
  const m = new RegExp(`/\\* ${name} \\*/([\\s\\S]*?)/\\* /${name} \\*/`).exec(html);
  assert.ok(m, `the page has its ${name} block`);
  return new Function(`${m[1]}; return ${ret};`)();
}

test('R-911 Google Play with the gym: appLink.js builds the store address and the app intent', async () => {
  const m = await import('./appLink.js');
  assert.equal(m.playForGym('QA0002'), PLAY_QA);
  assert.equal(
    m.joinIntent('QA0002', PLAY_QA),
    `intent://j/QA0002#Intent;scheme=mettleup;package=com.mettleup.app;S.browser_fallback_url=${encodeURIComponent(PLAY_QA)};end`,
  );
});

test('R-911 the gym link page: no app = straight to Google Play with the gym (no ?try=old, no ?noapp=1)', async () => {
  const m = await import('./appLink.js');
  const html = page('join.html');
  const L = block(html, 'LINKS', '{ playForGym, joinIntent }');
  assert.equal(L.playForGym('QA0002'), m.playForGym('QA0002'), 'the page and the Worker build the same store address');
  const intent = L.joinIntent('QA0002', L.playForGym('QA0002'));
  assert.equal(intent, m.joinIntent('QA0002', PLAY_QA));
  assert.equal(decodeURIComponent(/S\.browser_fallback_url=([^;]+);/.exec(intent)[1]), PLAY_QA);
  // The Join button's fallback is the store, never this page again.
  assert.match(html, /joinIntent\((\w+), playForGym\(\1\)\)/);
  assert.doesNotMatch(html, /'\?try=old'\)|base \+ '\?try=old'/);
  assert.doesNotMatch(html, /base \+ '\?noapp=1'/);
});

test('R-911 the check-in page: its Google Play button carries the gym too', async () => {
  const m = await import('./appLink.js');
  const L = block(page('checkin.html'), 'LINKS', '{ playForGym }');
  assert.equal(L.playForGym('QA0002'), m.playForGym('QA0002'));
  assert.match(page('checkin.html'), /\$\('download'\)\.href = playForGym\(/);
});

test('R-917 one language at a time: each page has English and Hinglish word lists with the same keys, Hinglish in Latin letters', () => {
  for (const f of PAGES) {
    const html = page(f);
    assert.doesNotMatch(html, /[\u0900-\u097F]/, `${f} has no Devanagari (Hindi script) left`);
    const W = block(html, 'WORDS', 'WORDS');
    assert.equal(W.hi, undefined, `${f}: no Hindi-script word list`);
    assert.deepEqual(Object.keys(W.hinglish).sort(), Object.keys(W.en).sort(), `${f}: every English line has its Hinglish line`);
    for (const [k, v] of Object.entries(W.hinglish)) {
      if (/^(play|store|lang)/.test(k)) continue;
      assert.match(v, /^[\x20-\x7E]+$/, `${f} hinglish.${k} is in Latin letters`);
      assert.notEqual(v, W.en[k], `${f} hinglish.${k} is not the English line`);
    }
    assert.match(Object.values(W.hinglish).join(' '), HINGLISH, `${f}: the Hinglish list reads as Hinglish`);
  }
});

test('R-917 the gym link page uses the owner\'s approved prototype words where it has them', () => {
  const W = block(page('join.html'), 'WORDS', 'WORDS').hinglish;
  assert.equal(W.title, 'MettleUp par {gym} join karein');
  assert.equal(W.join, 'App mein join karein');
  assert.equal(W.help, 'Phone mein app nahi hai? Yeh button pehle Google Play kholega. Ise install karne ke baad aapka gym app mein apne aap khul jayega.');
  assert.equal(W.trouble, 'App mein aapka gym nahi dikh raha?');
  assert.equal(W.codeHow, 'MettleUp app kholein aur shuru ke steps poore karein. "Gym" par tap karein, "Type a gym code" par tap karein, yeh code type karein, aur "Next" par tap karein:');
  assert.equal(W.copy, 'Copy karein');
  assert.equal(W.iTitle, 'iPhone app jald aa raha hai');
  assert.equal(W.langBtn, 'English');
});

test('R-917 the switch: the member site\'s key, saved as \'hinglish\' (an old \'hi\' counts), Hinglish when the browser is Hindi, one button', () => {
  for (const f of PAGES) {
    const html = page(f);
    assert.match(html, /'mettleup\.site\.lang'/, `${f} uses the member site's key`);
    assert.match(html, /<button[^>]*id="lang"[^>]*>Hinglish<\/button>/, `${f} has the one switch, "Hinglish" first`);
    assert.match(html, /langBtn: 'Hinglish'/, `${f}: the English page's button reads "Hinglish"`);
    assert.match(html, /if \(saved === 'hinglish' \|\| saved === 'hi'\) lang = 'hinglish';/, `${f} reads an old saved Hindi as Hinglish`);
    assert.match(html, /localStorage\.setItem\(LANG, lang\)/, `${f} saves the choice`);
    assert.doesNotMatch(html, /lang = 'hi';|=== 'hi' \? /, `${f} never switches to Hindi script`);
    assert.match(html, /navigator\.languages/, `${f} reads the browser language when nothing is saved`);
  }
});

test('R-911 no gym code on the gym link page until "Gym not showing in the app?" is tapped, or Join opened nothing (F480)', () => {
  const html = page('join.html');
  assert.doesNotMatch(html, /id="code-head"|Or type your gym|Your gym’s code/);
  assert.doesNotMatch(html, /id="getapp"/, 'no 3-step "get the app" list');
  // The code reaches the screen in one place only, openCodeHelp, called by the help line's tap (owner yes, 5 Dec 2026 ~13:30
  // IST) and by a Join tap that opened nothing (F480), and by nothing else.
  const writes = html.match(/textContent = [^;]*(joinCode|\bcode\b)[^;]*/g) || [];
  assert.deepEqual(writes, ['textContent = gym ? gym.joinCode : code']);
  assert.match(html, /function openCodeHelp\(\) \{\s*\$\('code'\)\.textContent = gym \? gym\.joinCode : code;/);
  assert.equal((html.match(/openCodeHelp\(\)/g) || []).length, 3, 'openCodeHelp: written once, called twice');
  assert.match(html, /\$\('codehelp-toggle'\)\.addEventListener\('click', function \(\) \{\s*if [^\n]*openCodeHelp\(\)/);
  assert.match(html, /function tapFailed\(\) \{[^}]*openCodeHelp\(\);\s*\}/);
  assert.doesNotMatch(/function cameBack\(\) \{([\s\S]*?)\n {2}\}/.exec(html)[1], /openCodeHelp/, 'the code stays closed on return');
});

// ---------------------------------------------------------------- F480 (R-1220): the PHONE block

const phoneText = (f) => {
  const m = /\/\* PHONE \*\/[\s\S]*?\/\* \/PHONE \*\//.exec(page(f));
  assert.ok(m, `${f} has its PHONE block`);
  return m[0];
};

test('F480 the PHONE block is the same on the three pages', () => {
  for (const f of ['get-app.html', 'checkin.html']) assert.equal(phoneText(f), phoneText('join.html'), f);
});

/** The PHONE block in a made-up browser: its own clock, focus and visibility. `at(ms)` runs the clock up to that moment. */
function phonePage() {
  const heard = { document: {}, window: {} };
  const on = (who) => ({
    addEventListener: (n, f) => (heard[who][n] ??= []).push(f),
    removeEventListener: (n, f) => (heard[who][n] = (heard[who][n] || []).filter((x) => x !== f)),
  });
  const say = (who, n) => [...(heard[who][n] || [])].forEach((f) => f());
  const frames = [];
  const w = { now: 0, focus: true, timers: [], id: 0 };
  const document = {
    ...on('document'),
    visibilityState: 'visible',
    hasFocus: () => w.focus,
    getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute() {}, set src(a) { frames.push([w.now, a]); } }),
    body: { appendChild() {} },
  };
  const setTimeout = (f, ms) => { w.id += 1; w.timers.push({ id: w.id, t: w.now + ms, f }); return w.id; };
  const clearTimeout = (id) => { w.timers = w.timers.filter((x) => x.id !== id); };
  const api = new Function('document', 'window', 'setTimeout', 'clearTimeout', `${phoneText('join.html')}; return { phoneKind, inOwnView, playAppLinks, newTap, afterTap, openInApp };`)(document, on('window'), setTimeout, clearTimeout);
  return {
    ...api,
    frames,
    at(ms) {
      for (;;) {
        const next = w.timers.filter((x) => x.t <= ms).sort((a, b) => a.t - b.t || a.id - b.id)[0];
        if (!next) break;
        w.timers = w.timers.filter((x) => x !== next);
        w.now = next.t;
        next.f();
      }
      w.now = ms;
    },
    leave() { document.visibilityState = 'hidden'; say('document', 'visibilitychange'); },
    comeBack() { document.visibilityState = 'visible'; say('document', 'visibilitychange'); },
    question() { w.focus = false; },
    answered() { w.focus = true; say('window', 'focus'); },
  };
}

test('F480 phoneKind: each rule, one case each side', () => {
  const { phoneKind } = phonePage();
  const X11 = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/129.0.0.0 Safari/537.36';
  const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36';
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.1 Safari/605.1.15';
  const kind = (userAgent, platform, maxTouchPoints, coarse, short) => phoneKind({ userAgent, platform, maxTouchPoints }, coarse, short);
  for (const [why, got, want] of [
    ['1 the word Android', kind('Linux; Android 14; Pixel 8', '', 0, false, 0), 'android'],
    ['2 iPhone', kind('iPhone; CPU iPhone OS 18_1', 'iPhone', 0, false, 0), 'ios'],
    ['2 iPad', kind('iPad; CPU OS 17_6', 'iPad', 5, true, 820), 'ios'],
    ['2 iPod', kind('iPod touch', 'iPod', 5, true, 320), 'ios'],
    ['3 no touch', kind(X11, 'Linux armv81', 0, true, 412), 'computer'],
    ['3 touch not known', kind(X11, 'Linux armv81', undefined, true, 412), 'computer'],
    ['3 a Chromebook', kind('X11; CrOS aarch64 14541.0.0', 'Linux aarch64', 10, true, 400), 'computer'],
    ['4 an Android chip and a finger', kind(X11, 'Linux armv81', 5, true, 800), 'android'],
    ['4 aarch64', kind(X11, 'Linux aarch64', 5, true, 800), 'android'],
    ['4 an Android chip, no matchMedia, a small screen', kind(WIN, 'Linux armv8l', 5, false, 599), 'android'],
    ['4 an Android chip, matchMedia false and screen size 0', kind(X11, 'Linux armv81', 5, false, 0), 'android'],
    ['4 before 5: "Macintosh" on an Android chip', kind(MAC, 'Linux armv8l', 5, true, 412), 'android'],
    ['4 an ARM computer with a mouse and a big touch screen', kind(X11, 'Linux aarch64', 10, false, 600), 'computer'],
    ['5 an iPhone in computer mode', kind(MAC, 'MacIntel', 5, true, 390), 'ios'],
    ['5 matchMedia false and screen size 0', kind(MAC, 'MacIntel', 2, false, 0), 'ios'],
    ['5 one touch point is no iPhone', kind(MAC, 'MacIntel', 1, false, 900), 'computer'],
    ['6 a finger and Linux', kind(X11, 'Linux x86_64', 5, true, 800), 'android'],
    ['6 a finger and a small screen', kind(WIN, 'Win32', 5, true, 499), 'android'],
    ['6 a Windows tablet', kind(WIN, 'Win32', 10, true, 500), 'computer'],
    ['7 a Linux laptop with a touch screen', kind(X11, 'Linux x86_64', 10, false, 400), 'computer'],
    ['7 a Windows laptop with a touch screen', kind(WIN, 'Win32', 10, false, 864), 'computer'],
    ['7 nothing known', kind('', '', 5, false, 0), 'computer'],
  ]) assert.equal(got, want, why);
});

test("F480 inOwnView: the Worker's word, or a computer's name with no window.chrome; only on Android", () => {
  const { inOwnView } = phonePage();
  const X11 = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/129.0.0.0 Safari/537.36';
  assert.equal(inOwnView({ inApp: true }, 'android', 'Linux; Android 13; wv)', false), true);
  assert.equal(inOwnView({}, 'android', X11, false), true);
  assert.equal(inOwnView({}, 'android', X11, true), false, 'real Chrome in computer mode');
  for (const name of ['Firefox/133.0', 'SamsungBrowser/26.0', 'Edg/130.0', 'EdgA/130.0', 'OPR/85.0', 'Android 14']) assert.equal(inOwnView({}, 'android', `${X11} ${name}`, false), false, name);
  for (const kind of ['ios', 'computer']) assert.equal(inOwnView({ inApp: true }, kind, X11, false), false, kind);
});

test('F480 the Google Play app: the address names it, and carries the gym when there is one', () => {
  const { playAppLinks } = phonePage();
  assert.deepEqual(playAppLinks('QA0002'), [
    'intent://details?id=com.mettleup.app&referrer=gym%3DQA0002#Intent;scheme=market;package=com.android.vending;end',
    'market://details?id=com.mettleup.app&referrer=gym%3DQA0002',
  ]);
  assert.deepEqual(playAppLinks(''), ['intent://details?id=com.mettleup.app#Intent;scheme=market;package=com.android.vending;end', 'market://details?id=com.mettleup.app']);
});

test('F480 afterTap: nothing opens over the app, over a question, or twice', () => {
  const steps = [['mettleup', 0], ['play', 1200], ['market', 1800]];
  const start = () => {
    const p = phonePage();
    const late = [];
    const tapIt = () => p.openInApp(steps, 2500, () => late.push('help'));
    tapIt();
    return { p, late, tapIt };
  };

  let { p, late, tapIt } = start();
  p.at(2499);
  assert.deepEqual(p.frames, [[0, 'mettleup'], [1200, 'play'], [1800, 'market']], 'nothing opened: every address in its turn');
  assert.deepEqual(late, []);
  p.at(2500);
  assert.deepEqual(late, ['help']);

  // The app opens slowly: the page is left after 1.1 s, and nothing comes after it.
  ({ p, late, tapIt } = start());
  p.at(1100);
  p.leave();
  p.at(9000);
  assert.deepEqual([p.frames.length, late], [1, []], 'a slow app start');

  // Back before 1200 ms: the app did open, so Google Play does not.
  ({ p, late, tapIt } = start());
  p.at(500);
  p.leave();
  p.at(900);
  p.comeBack();
  p.at(9000);
  assert.deepEqual([p.frames.length, late], [1, []], 'left and back at once');

  // "Open with?" (the page is seen, without focus): it waits. The person picks the app: nothing more.
  ({ p, late, tapIt } = start());
  p.question();
  p.at(5000);
  assert.deepEqual([p.frames.length, late], [1, []], 'nothing opens over the question');
  p.answered();
  p.at(5300);
  p.leave();
  p.at(9000);
  assert.deepEqual([p.frames.length, late], [1, []], 'the app was picked');

  // The question is closed with no answer: the steps go on 600 ms later, with the same time between them.
  ({ p, late, tapIt } = start());
  p.question();
  p.at(5000);
  p.answered();
  p.at(5599);
  assert.equal(p.frames.length, 1);
  p.at(6899);
  assert.deepEqual(p.frames.slice(1), [[5600, 'play'], [6200, 'market']]);
  assert.deepEqual(late, []);
  p.at(6900);
  assert.deepEqual(late, ['help']);

  // Two taps: only the second tap's steps run, also after a return to the page.
  ({ p, late, tapIt } = start());
  p.at(1000);
  tapIt();
  p.at(9000);
  assert.deepEqual(p.frames, [[0, 'mettleup'], [1000, 'mettleup'], [2200, 'play'], [2800, 'market']]);
  assert.deepEqual(late, ['help']);
  p.leave();
  p.comeBack();
  tapIt();
  p.at(20000);
  assert.deepEqual([p.frames.length, late.length], [7, 2], 'a tap after a return starts again');
});

test('R-911 the family: every public page people read shows one language (friend.html is the one later card)', () => {
  const later = new Set(['friend.html']); // R-911 C: later card
  for (const f of readdirSync(PUB).filter((n) => n.endsWith('.html'))) {
    // R-917: the three link pages show Hinglish as their second language, one language at a time (tested above).
    if (later.has(f) || PAGES.includes(f)) continue;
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

test('R-911 the WhatsApp and search preview of the gym link: "Join <gym> on MettleUp", no gym code', async () => {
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

test('R-911 the check-in page is told the visitor\'s kind and the stores (its iPhone line follows the App Store)', async () => {
  const rt = runtime();
  try {
    await get('/c/QA0002', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1');
    assert.ok(rt.seen.appended.some((x) => x.startsWith('<script>window.__APP__=') && x.includes('"device":"ios"')));
  } finally {
    rt.restore();
  }
});

test('R-1080 F398 the TestFlight link reaches iPhones only from /j/ and /app: the check-in page still draws, still "App Store coming soon"', async () => {
  const rt = runtime();
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1';
  const tfEnv = { ...env, IPHONE_TEST_URL: 'https://testflight.apple.com/join/g6kf32E3' };
  try {
    const worker = (await import('./worker.js')).default;
    const res = await worker.fetch(new Request('https://app.mettleup.fit/c/QA0002', { headers: { 'User-Agent': iphone } }), tfEnv, { waitUntil() {} });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Location'), null);
    assert.ok(rt.seen.appended.some((x) => x.startsWith('<script>window.__APP__=') && x.includes('"device":"ios"') && x.includes('"appStore":""')));
    const join = await worker.fetch(new Request('https://app.mettleup.fit/j/QA0002', { headers: { 'User-Agent': iphone } }), tfEnv, { waitUntil() {} });
    assert.equal(join.status, 302);
    assert.equal(join.headers.get('Location'), 'https://testflight.apple.com/join/g6kf32E3');
  } finally {
    rt.restore();
  }
});
