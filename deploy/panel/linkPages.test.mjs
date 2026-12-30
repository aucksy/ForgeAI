// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). R-911 (5 Dec 2026): the gym link page (/j/<CODE>), the
// check-in poster page (/c/<CODE>) and the app page (/app), the owner's minimal design (board
// https://claude.ai/artifact/PrceXXGstz6nuWrwqdGCqx): ONE language at a time with the member site's switch, no gym code on
// the gym link page, and a phone without the app goes straight to Google Play with the gym in the install referrer.
// R-917 (owner, 5 Dec 2026): the second language is Hinglish (Hindi in Latin letters), button "Hinglish" / "English".
// The pages' look in each state, in English and Hinglish, is driven in apps/dashboard/e2e/r911-uat.spec.mjs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { HELP_VIDEOS } from './helpVideos.js';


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
    // R-1334: one line may be in Hindi letters: the row that opens the Hindi video, for a person who reads no English.
    const rest = f === 'join.html' ? html.replace('<b lang="hi">जिम कैसे जॉइन करें? वीडियो देखें</b>', '') : html;
    assert.doesNotMatch(rest, /[\u0900-\u097F]/, `${f} has no other Devanagari (Hindi script)`);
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

/** A made-up browser: its own clock, focus and visibility. `at(ms)` runs the clock up to that moment. */
function madeUpBrowser({ focus = true } = {}) {
  const heard = {};
  const on = (who) => ({
    addEventListener: (n, f) => (heard[`${who} ${n}`] ??= []).push(f),
    removeEventListener: (n, f) => (heard[`${who} ${n}`] = (heard[`${who} ${n}`] || []).filter((x) => x !== f)),
  });
  const say = (what) => [...(heard[what] || [])].forEach((f) => f({}));
  const frames = [];
  const w = { now: 0, focus, timers: [], id: 0 };
  const document = {
    ...on('document'),
    visibilityState: 'visible',
    hasFocus: () => w.focus,
    getElementById: () => null,
    querySelector: () => ({ style: {}, classList: { add() {} } }),
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, setAttribute() {}, set src(a) { frames.push([w.now, a]); } }),
    documentElement: { clientWidth: 412, style: { setProperty() {} } },
    body: { appendChild() {} },
    head: { appendChild() {} },
  };
  const setTimeout = (f, ms) => { w.id += 1; w.timers.push({ id: w.id, t: w.now + ms, f }); return w.id; };
  const clearTimeout = (id) => { w.timers = w.timers.filter((x) => x.id !== id); };
  return {
    globals: { document, window: on('window'), setTimeout, clearTimeout, Date: { now: () => 1e12 + w.now } },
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
    leave() { document.visibilityState = 'hidden'; say('document visibilitychange'); },
    comeBack() { document.visibilityState = 'visible'; say('document visibilitychange'); },
    /** "Open with?": the page is still seen, and the window loses the focus. */
    question() { w.focus = false; say('window blur'); },
    answered() { w.focus = true; say('window focus'); },
  };
}

/** The PHONE block alone, for its pure functions. */
function phonePage() {
  const g = madeUpBrowser().globals;
  return new Function(...Object.keys(g), `${phoneText('join.html')}; return { phoneKind, inOwnView, playAppLinks };`)(...Object.values(g));
}

const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const UA_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const X11_NAME = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36';
/**
 * The page's WHOLE script in the made-up browser, with its own times and addresses: an Android phone whose browser says that
 * it is a computer. chrome false = a scanner's own view. `tap(id)` returns true when the page itself stopped the link.
 */
function openPage(file, path, opts = {}) {
  const { chrome = false, focus = true, ua = X11_NAME, platform = 'Linux armv81', app = {}, video, touch = 5 } = opts;
  const gym = 'gym' in opts ? opts.gym : { gymName: 'Shakti Gym', joinCode: 'QA0002' };
  const b = madeUpBrowser({ focus });
  const html = page(file);
  const els = {};
  for (const [tag, id] of html.matchAll(/<[a-z][^>]*\bid="([^"]+)"[^>]*>/g)) {
    const classes = new Set((/\bclass="([^"]*)"/.exec(tag)?.[1] ?? '').split(' ').filter(Boolean));
    const clicks = [];
    els[id] = {
      classes,
      clicks,
      style: {},
      dataset: {},
      attrs: {},
      textContent: '',
      classList: { toggle: (c, want) => (want ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c), add: (c) => classes.add(c) },
      // As in a browser: a new className takes every older class away, "hide" too (R-1239: an iPhone got the Android button so).
      set className(v) { classes.clear(); v.split(' ').filter(Boolean).forEach((c) => classes.add(c)); },
      setAttribute(k, v) { this.attrs[k] = v; },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener: (n, f) => n === 'click' && clicks.push(f),
      parentNode: { insertBefore() {} },
      insertBefore(k, next) { this.before = [k, next]; },
      kids: [],
      appendChild(k) { this.kids.push(k); },
    };
  }
  b.globals.document.getElementById = (id) => els[id] ?? null;
  const went = [];
  const url = new URL(path, 'https://app.mettleup.fit');
  const location = { pathname: url.pathname, search: url.search, origin: url.origin, host: url.host, replace: (a) => went.push(a), set href(a) { went.push(a); } };
  Object.assign(b.globals.window, { chrome: chrome ? {} : undefined, matchMedia: () => ({ matches: true }), __APP__: app, __GYM__: gym, __VIDEO__: video });
  const g = {
    ...b.globals,
    location,
    navigator: { userAgent: ua, platform, maxTouchPoints: touch, language: 'en-IN', languages: ['en-IN'] },
    screen: { width: 412, height: 915 },
    localStorage: { getItem: () => null, setItem() {} },
    fetch: () => new Promise(() => {}),
  };
  new Function(...Object.keys(g), /<script>([\s\S]*?)<\/script>/.exec(html)[1])(...Object.values(g));
  return {
    ...b,
    els,
    went,
    shown: (id) => !els[id].classes.has('hide'),
    tap(id) {
      let stopped = false;
      els[id].clicks.forEach((f) => f({ preventDefault: () => { stopped = true; } }));
      return stopped;
    },
  };
}

test('F480 "Desktop site": the page is drawn as big as on the phone; every other view keeps its size', () => {
  // [who, kind, the page's width and height, the screen, zoom, least height]
  const rows = [
    ['a phone in computer mode', 'android', 980, 1742, [412, 915], 980 / 412, 732],
    ['the same phone, turned', 'android', 980, 420, [915, 412], '', ''],
    // Chrome 113 on Android 14 (cloud phone, 23 Dec 2026): the page is wide already, the height is still the phone's own.
    ['a phone in computer mode, asked too early', 'android', 980, 786, [412, 915], 980 / 412, 330],
    ['a phone in its own size', 'android', 412, 732, [412, 915], '', ''],
    ['an iPhone in computer mode', 'ios', 980, 1650, [390, 844], 980 / 390, 656],
    ['an iPhone, turned (its screen width stays 390)', 'ios', 844, 340, [390, 844], '', ''],
    ['an iPad in computer mode', 'ios', 820, 1100, [820, 1180], '', ''],
    ['a computer with a small window on a big screen', 'computer', 1280, 700, [600, 900], '', ''],
    ['a browser that hides its screen size', 'android', 980, 1742, [0, 0], '', ''],
  ];
  for (const [who, kind, wide, high, [width, height], zoom, least] of rows) {
    const g = { ...madeUpBrowser().globals, screen: { width, height } };
    g.document.documentElement.clientWidth = wide;
    g.window.innerHeight = high;
    const main = { style: { zoom: 'old', minHeight: 'old' } };
    g.document.querySelector = (what) => (what === 'main' ? main : null);
    new Function(...Object.keys(g), `${phoneText('join.html')}; keepPhoneSize(${JSON.stringify(kind)});`)(...Object.values(g));
    assert.equal(main.style.zoom, zoom, `${who}: zoom`);
    assert.equal(main.style.minHeight, least === '' ? '' : `${least}px`, `${who}: height`);
  }
});

test('F480 "Desktop site" on a newer Chrome: the page gets its wide size late and no resize comes', () => {
  for (const by of ['ResizeObserver', 'load', 'pageshow', 'resize']) {
    const g = { ...madeUpBrowser().globals, screen: { width: 412, height: 915 } };
    const root = g.document.documentElement;
    const heard = {};
    root.clientWidth = 412;
    g.window.innerHeight = 786;
    g.window.addEventListener = (what, f) => { heard[what] = f; };
    g.window.ResizeObserver = class { constructor(f) { this.f = f; } observe(el) { assert.equal(el, root); heard.ResizeObserver = this.f; } };
    const main = { style: {} };
    g.document.querySelector = (what) => (what === 'main' ? main : null);
    new Function(...Object.keys(g), `${phoneText('join.html')}; keepPhoneSize('android');`)(...Object.values(g));
    assert.equal(main.style.zoom, '', 'the phone\'s own size at first');
    root.clientWidth = 980;
    g.window.innerHeight = 1869;
    assert.ok(heard[by], `nobody listens to ${by}`);
    heard[by]();
    assert.equal(main.style.zoom, 980 / 412, by);
    assert.equal(main.style.minHeight, `${Math.floor(1869 / (980 / 412))}px`, by);
  }
});

test('F480 "Desktop site", the phone is turned: the new screen width comes after the page\'s own, and the page is right 300 ms later', () => {
  const b = madeUpBrowser();
  const g = { ...b.globals, screen: { width: 412, height: 915 } };
  const heard = {};
  g.document.documentElement.clientWidth = 980;
  g.window.innerHeight = 1869;
  g.window.addEventListener = (what, f) => { heard[what] = f; };
  const main = { style: {} };
  g.document.querySelector = (what) => (what === 'main' ? main : null);
  new Function(...Object.keys(g), `${phoneText('join.html')}; keepPhoneSize('android');`)(...Object.values(g));
  assert.equal(main.style.zoom, 980 / 412);
  heard.orientationchange();
  g.screen.width = 915;
  g.window.innerHeight = 420;
  b.at(299);
  assert.equal(main.style.zoom, 980 / 412, 'not yet');
  b.at(300);
  assert.equal(main.style.zoom, '', 'a turned phone is wide enough');
});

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

const GYM_REF = 'details?id=com.mettleup.app&referrer=gym%3DQA0002';
const PLAY_APP = `intent://${GYM_REF}#Intent;scheme=market;package=com.android.vending;end`;
const MARKET = `market://${GYM_REF}`;
/** The gym link in a scanner's own view, tapped at 0 ms. */
const tapped = (more) => {
  const p = openPage('join.html', '/j/QA0002', more);
  p.tap('open');
  return p;
};

test('F480 the gym link in a scanner: the page\'s own addresses and times (D5)', () => {
  const p = tapped();
  p.at(2499);
  assert.deepEqual(p.frames, [[0, 'mettleup://j/QA0002'], [1200, PLAY_APP], [1800, MARKET]]);
  assert.equal(p.els.open.textContent, 'Opening...');
  assert.equal(p.shown('by-hand'), false, 'no help before 2500 ms');
  p.at(2500);
  for (const id of ['by-hand', 'old-phone', 'codehelp-panel']) assert.equal(p.shown(id), true, `${id} at 2500 ms`);
  assert.equal(p.els.open.textContent, 'Join in the app');
});

test('F480 the other taps: their own addresses and times (D7, D9, D10)', () => {
  let p = tapped({ chrome: true });
  p.at(1999);
  assert.equal(p.shown('by-hand'), false);
  p.at(2000);
  assert.equal(p.shown('by-hand'), true, 'a real browser: the help at 2000 ms');
  assert.equal(p.shown('play-late-wrap'), true, 'and Google Play on the web');
  assert.equal(p.els['play-late'].href, PLAY_QA);
  assert.deepEqual(p.frames, []);

  p = openPage('get-app.html', '/app');
  p.tap('play');
  p.at(1999);
  assert.deepEqual(p.frames.map(([t]) => t), [0, 600]);
  assert.equal(p.shown('by-hand'), false);
  p.at(2000);
  assert.equal(p.shown('by-hand'), true);

  p = openPage('checkin.html', '/c/QA0002');
  p.tap('open');
  p.at(1199);
  assert.deepEqual(p.frames, [[0, 'mettleup://c/QA0002'], [600, 'intent://c/QA0002#Intent;scheme=mettleup;package=com.mettleup.app;end']], 'the MettleUp app by both of its addresses, no fallback');
  assert.equal(p.shown('getapp'), false);
  p.at(1200);
  assert.equal(p.shown('getapp'), true);
  p.tap('download');
  p.at(3199);
  assert.deepEqual(p.frames.slice(2), [[1200, PLAY_APP], [1800, MARKET]]);
  assert.equal(p.shown('by-hand'), false);
  p.at(3200);
  assert.equal(p.shown('by-hand'), true, 'how to install by hand, in place of leaving the page');
  assert.deepEqual(p.went, []);
});

test('R-1239 (F595) the check-in page on an iPhone: how to get the app, with the gym code, then the desk; nothing opens by itself', () => {
  const TF = 'https://testflight.apple.com/join/g6kf32E3';
  const STORE = 'https://apps.apple.com/app/id1';
  const open = (iphone, ua = UA_IPHONE) => openPage('checkin.html', '/c/QA0002', { ua, app: { iphone } });
  let p = open(TF);
  assert.deepEqual(['getapp', 'notandroid', 'noapp-card', 'open'].map(p.shown), [true, true, false, false]);
  assert.equal(p.els.download.href, TF);
  assert.equal(p.els.download.textContent, 'Get MettleUp with TestFlight');
  assert.match(p.els.step1.textContent, /TestFlight, Apple's free app/);
  assert.match(p.els.step2.textContent, /come back here and tap the button again/, 'a TestFlight that is new is empty: the link must be tapped again');
  assert.match(p.els.step3.textContent, /"Type a gym code", and type your gym code QA0002\. Then tap "My gym", tap "Check in", and scan this poster\./);
  assert.equal(p.shown('have-app'), true);
  // R-1243: the app's own scanner always works; the Camera app can bring the same person back to this page.
  assert.match(page('checkin.html'), /haveApp: 'Did you join your gym in MettleUp already\? Open the app, tap "Gym", then "My gym", then "Check in", and scan the poster there\.'/);
  assert.equal(p.els['desk-line'].textContent, 'The front desk can check you in today.');
  assert.deepEqual(p.went, []);
  p = open(STORE);
  assert.equal(p.els.download.href, STORE);
  assert.equal(p.els.download.textContent, 'Get MettleUp on the App Store');
  assert.doesNotMatch(['step1', 'step2', 'step3'].map((id) => p.els[id].textContent).join(' '), /TestFlight/);
  // No way to get it yet, or a wrong address: the old line, and no steps.
  for (const none of ['', undefined, 'https://evil.example/join/x', 'https://testflight.apple.com.evil.example/join/x']) {
    p = open(none);
    assert.equal(p.shown('getapp'), false);
    assert.equal(p.els['desk-line'].textContent, 'The iPhone app is coming soon. The front desk can check you in today.');
  }
  // An iPad and an iPhone in computer mode call themselves a Macintosh: touch gives them away.
  p = openPage('checkin.html', '/c/QA0002', { ua: UA_MAC, platform: 'MacIntel', app: { iphone: TF } });
  assert.deepEqual([p.shown('getapp'), p.els.download.href], [true, TF]);
  // A wrong poster, and a gym server that does not answer: the page of before, no steps, and never the Android button.
  p = openPage('checkin.html', '/c/QA0002', { ua: UA_IPHONE, app: { iphone: TF }, gym: null });
  assert.deepEqual([p.shown('none'), p.shown('found')], [true, false]);
  p = openPage('checkin.html', '/c/QA0002', { ua: UA_IPHONE, app: { iphone: TF }, gym: undefined });
  assert.deepEqual(['open', 'noapp-card', 'getapp'].map(p.shown), [false, false, false], 'while the gym is still read');
  // Android keeps Google Play, also when the server names the iPhone's address.
  p = openPage('checkin.html', '/c/QA0002?noapp=1', { app: { iphone: TF } });
  assert.match(p.els.step1.textContent, /Google Play/);
  assert.equal(p.shown('have-app'), false);
  assert.match(p.els.download.href, /^https:\/\/play\.google\.com|^market:|^intent:/);
});

test('F480 a scanner\'s own view never points at the https address of Google Play, also after the help opened', () => {
  // Google's page itself jumps to an intent:// address, and a scanner that blocks other apps then shows an error page.
  const clean = (p, ids, when) => {
    for (const id of ids) assert.doesNotMatch(decodeURIComponent(p.els[id].href ?? ''), /https:\/\/play\.google\.com/, `#${id} ${when}`);
    assert.doesNotMatch(decodeURIComponent(p.frames.join(' ')), /https:/, when);
    assert.deepEqual(p.went, [], when);
  };
  for (const [f, path, ids] of [['join.html', '/j/QA0002', ['open', 'play-late']], ['get-app.html', '/app', ['play']], ['checkin.html', '/c/QA0002', ['open', 'download']], ['checkin.html', '/c/QA0002?noapp=1', ['open', 'download']]]) {
    const p = openPage(f, path);
    clean(p, ids, `${path} at the start`);
    let ms = 0;
    for (const id of ids.filter((x) => x !== 'play-late')) {
      for (const again of [1, 2]) {
        assert.equal(p.tap(id), true, `${path} #${id}, tap ${again}: the page stops the link`);
        p.at((ms += 5000));
        clean(p, ids, `${path} after tap ${again} on #${id}`);
      }
    }
    assert.equal(p.shown('by-hand'), true, path);
    if (f === 'join.html') {
      assert.equal(p.shown('play-late-wrap'), false, 'no "Get it on Google Play" in the help');
      p.tap('open');
      p.leave();
      p.comeBack();
      assert.equal(p.shown('play-late-wrap'), false, 'nor on return');
      assert.equal(p.shown('old-phone'), true);
    }
  }
});

test('F480 an old Chrome in normal mode: /app shows the button (it never jumps); only a phone that the Worker took for a preview jumps', () => {
  const ua = 'Mozilla/5.0 (Linux; Android 9; Pixel 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/69.0.3497.100 Mobile Safari/537.36';
  let p = openPage('get-app.html', '/app', { chrome: true, ua, app: { device: 'android', inApp: false } });
  assert.deepEqual(p.went, []);
  assert.match(p.els.play.href, /^intent:\/\/details\?id=com\.mettleup\.app#Intent;scheme=market;package=com\.android\.vending;/);
  assert.equal(p.tap('play'), false);
  p.at(2000);
  assert.equal(p.els.play.href, PLAY);
  p = openPage('get-app.html', '/app', { chrome: true, ua, app: { device: 'bot', inApp: false } });
  assert.deepEqual(p.went, [PLAY]);
  p = openPage('join.html', '/j/QA0002', { chrome: true, ua, app: { device: 'android', inApp: false } });
  assert.deepEqual(p.went, []);
  assert.equal(p.tap('open'), false);
});

test('F480 only an own view stops the link of the button', () => {
  const INSTAGRAM = 'Mozilla/5.0 (Linux; Android 14; SM-A546E; wv) Chrome/130.0.6723.102 Mobile Safari/537.36 Instagram 356.0.0.41.101 Android';
  assert.equal(openPage('join.html', '/j/QA0002').tap('open'), true);
  assert.equal(openPage('checkin.html', '/c/QA0002').tap('open'), true);
  assert.equal(openPage('checkin.html', '/c/QA0002').tap('download'), true);
  assert.equal(openPage('get-app.html', '/app').tap('play'), true);
  for (const [f, path, id] of [['join.html', '/j/QA0002', 'open'], ['checkin.html', '/c/QA0002', 'open'], ['checkin.html', '/c/QA0002', 'download'], ['get-app.html', '/app', 'play']]) {
    assert.equal(openPage(f, path, { chrome: true }).tap(id), false, `${path} ${id} in real Chrome`);
  }
  assert.equal(openPage('join.html', '/j/QA0002', { ua: INSTAGRAM, app: { inApp: false } }).tap('open'), false, 'Instagram');
});

test('F480 a page that never had the focus: every step and the help', () => {
  for (const chrome of [false, true]) {
    const p = tapped({ focus: false, chrome });
    p.at(2500);
    assert.equal(p.frames.length, chrome ? 0 : 3);
    assert.equal(p.shown('by-hand'), true, chrome ? 'a browser' : 'a scanner');
  }
});

test('F480 a slow app start, or left and back at once: nothing more opens', () => {
  let p = tapped();
  p.at(1100);
  p.leave();
  p.at(9000);
  assert.equal(p.frames.length, 1, 'a slow app start');
  assert.equal(p.shown('by-hand'), false);
  p = tapped();
  p.at(500);
  p.leave();
  p.at(900);
  p.comeBack();
  p.at(9000);
  assert.equal(p.frames.length, 1, 'left and back at once');
  assert.equal(p.shown('by-hand'), false);
  assert.equal(p.shown('old-phone'), true);
  assert.equal(p.shown('codehelp-panel'), false, 'the gym code stays closed');
});

test('F480 "Open with?" answered at 1150 ms: nothing opens over the app that starts', () => {
  const p = tapped();
  p.at(300);
  p.question();
  p.at(1150);
  p.answered();
  p.at(1500);
  p.leave();
  p.at(9000);
  assert.deepEqual(p.frames.map(([t]) => t), [0]);
});

test('F480 a long "Open with?": nothing opens over it; closed with no answer, the steps go on 600 ms later', () => {
  let p = tapped();
  p.at(300);
  p.question();
  p.at(5000);
  assert.equal(p.frames.length, 1, 'nothing opens over the question');
  p.answered();
  p.at(5300);
  p.leave();
  p.at(9000);
  assert.equal(p.frames.length, 1, 'the app was picked');

  p = tapped();
  p.at(300);
  p.question();
  p.at(5000);
  p.answered();
  p.at(6899);
  assert.deepEqual(p.frames.map(([t]) => t), [0, 5600, 6200], 'the same time between the steps');
  assert.equal(p.shown('by-hand'), false);
  p.at(6900);
  assert.equal(p.shown('by-hand'), true);
});

test('F480 two taps: only the second tap\'s steps run, also after a return', () => {
  const p = tapped();
  p.at(300);
  p.question();
  p.at(1000);
  p.answered();
  p.tap('open');
  p.at(9000);
  assert.deepEqual(p.frames.map(([t]) => t), [0, 1000, 2200, 2800], 'the older tap\'s question is forgotten');
  p.leave();
  p.comeBack();
  p.tap('open');
  p.at(20000);
  assert.equal(p.frames.length, 7, 'a tap after a return starts again');
});

test('F480 tap failed, leave, come back: the install steps are still there', () => {
  const p = tapped();
  p.at(2500);
  assert.equal(p.shown('by-hand'), true);
  p.at(4000);
  p.leave();
  p.at(30000);
  p.comeBack();
  for (const id of ['by-hand', 'old-phone', 'codehelp-panel']) assert.equal(p.shown(id), true, id);
  assert.equal(p.shown('help'), false, 'no "your gym opens by itself" beside an install by hand');
  assert.equal(p.els['codehelp-toggle'].textContent, 'Your gym code');
  // A new tap that does open something: the "did not open" line goes, as before.
  p.tap('open');
  p.leave();
  p.comeBack();
  assert.equal(p.shown('by-hand'), false);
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

test('R-911 the check-in page is told the visitor\'s kind and the stores (an iPhone sees where to get the app)', async () => {
  const rt = runtime();
  try {
    await get('/c/QA0002', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1');
    assert.ok(rt.seen.appended.some((x) => x.startsWith('<script>window.__APP__=') && x.includes('"device":"ios"')));
  } finally {
    rt.restore();
  }
});

test('R-1239 (F595) an iPhone that scans the check-in poster gets the page, with the TestFlight link in it; the gym link goes straight there', async () => {
  const rt = runtime();
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1';
  const tfEnv = { ...env, IPHONE_TEST_URL: 'https://testflight.apple.com/join/g6kf32E3' };
  try {
    const worker = (await import('./worker.js')).default;
    const res = await worker.fetch(new Request('https://app.mettleup.fit/c/QA0002', { headers: { 'User-Agent': iphone } }), tfEnv, { waitUntil() {} });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Location'), null);
    assert.ok(rt.seen.appended.some((x) => x.startsWith('<script>window.__APP__=') && x.includes('"device":"ios"') && x.includes('"appStore":""') && x.includes('"iphone":"https://testflight.apple.com/join/g6kf32E3"')));
    const join = await worker.fetch(new Request('https://app.mettleup.fit/j/QA0002', { headers: { 'User-Agent': iphone } }), tfEnv, { waitUntil() {} });
    assert.equal(join.status, 302);
    assert.equal(join.headers.get('Location'), 'https://testflight.apple.com/join/g6kf32E3');
  } finally {
    rt.restore();
  }
});

// R-1334: "how to join" in Hindi on the gym link page.
const VIDEO = 'https://youtu.be/AbC_12-xyZ9';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

test('R-1334 the video row: under the button on Android, under the stores on a computer, and only with a link and a gym', () => {
  const at = (opts) => openPage('join.html', '/j/QA0002', opts);
  const phone = at({ video: VIDEO });
  assert.equal(phone.shown('phone'), true);
  assert.equal(phone.shown('video'), true);
  assert.equal(phone.els.video.href, VIDEO);
  const pc = at({ video: VIDEO, ua: WINDOWS, platform: 'Win32', touch: 0 });
  assert.equal(pc.shown('computer'), true);
  assert.deepEqual(pc.els.computer.kids, [pc.els.video]);
  assert.equal(pc.shown('video'), true);
  const failed = at({ video: VIDEO });
  failed.tap('open');
  failed.at(3000);
  assert.equal(failed.shown('by-hand'), true);
  assert.deepEqual(failed.els.phone.kids, [failed.els.video], 'after the gym code');
  for (const [who, opts] of [['no link', {}], ['a wrong gym code', { video: VIDEO, gym: null }], ['an iPhone with no app yet', { video: VIDEO, ua: UA_IPHONE, platform: 'iPhone' }]]) {
    assert.equal(at(opts).shown('video'), false, who);
  }
  const html = page('join.html');
  const place = (id) => html.indexOf(`id="${id}"`);
  assert.ok(place('open') < place('help') && place('help') < place('by-hand') && place('old-phone') < place('video') && place('video') < place('codehelp'), 'never above the button or its help');
});

test('R-1334 the Worker writes the link only into the gym link page, and only when the video is ready', async () => {
  const wrote = () => rt.seen.appended.filter((x) => x.includes('__VIDEO__'));
  const rt = runtime();
  const was = HELP_VIDEOS.join;
  try {
    HELP_VIDEOS.join = '';
    await get('/j/QA0002', WINDOWS);
    assert.deepEqual(wrote(), []);
    HELP_VIDEOS.join = VIDEO;
    for (const path of ['/c/QA0002', '/m/QA0002', '/f/ABCD2345']) await get(path, WINDOWS);
    assert.deepEqual(wrote(), [], 'the other pages');
    await get('/j/QA0002', WINDOWS);
    assert.deepEqual(wrote(), [`<script>window.__VIDEO__="${VIDEO}";</script>`]);
  } finally {
    HELP_VIDEOS.join = was;
    rt.restore();
  }
});

// ---------------------------------------------------------------- R-1408: /get-app, the page for everyone

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36';
const WINDOWS_PC = { chrome: true, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', platform: 'Win32', touch: 0 };
const forAll = (more = {}) => ({ play: PLAY, appStore: '', iphone: '', inApp: false, everyone: true, plus: { android: false, iphone: false, newYear: true }, ...more });

test('R-1408 /get-app: nobody is sent on, and each device sees its own first line and both stores', () => {
  for (const device of ['android', 'bot', 'other']) { // whatever the Worker took the phone for
    const p = openPage('get-app.html', '/get-app', { chrome: true, ua: ANDROID, app: forAll({ device }) });
    assert.deepEqual(p.went, [], device);
    assert.deepEqual([p.shown('plain'), p.shown('play'), p.shown('appstore-soon'), p.shown('appstore'), p.shown('ios'), p.shown('computer')], [true, true, true, false, false, false], device);
  }
  for (const ua of [UA_IPHONE, UA_MAC]) { // an iPhone, and one that asks for the computer page
    const p = openPage('get-app.html', '/get-app', { ua, platform: 'iPhone', app: forAll({ device: 'ios' }) });
    assert.deepEqual(p.went, []);
    assert.deepEqual([p.shown('ios'), p.shown('play'), p.shown('appstore-soon'), p.shown('computer'), p.shown('plain')], [true, true, true, false, false]);
    assert.deepEqual(p.els.stores.kids, [p.els.play], 'Google Play goes under the iPhone line');
    assert.equal(p.els.shot.src, '/member-site/shot-last-time.webp');
    assert.deepEqual(p.els.ios.before, [p.els['plus-iphone'], p.els['ios-now']], 'the gift card goes inside the iPhone part, above "What you can do now"');
    assert.equal(p.els.play.href, PLAY);
    assert.ok(p.els['appstore-soon'].classes.has('quiet'), '"Coming soon" is no button: it is grey on an iPhone too');
  }
  const pc = openPage('get-app.html', '/get-app', { ...WINDOWS_PC, app: forAll({ device: 'other' }) });
  assert.deepEqual(pc.went, []);
  assert.deepEqual([pc.shown('computer'), pc.shown('pc-card'), pc.shown('play'), pc.shown('appstore-soon'), pc.shown('ios')], [true, true, true, true, false]);
  assert.equal(pc.els.addr.textContent, 'app.mettleup.fit/get-app');
  assert.equal(pc.shown('pc-lead'), true, 'a computer also says what the app does');
  assert.ok(pc.els.play.classes.has('first') && pc.els['appstore-soon'].classes.has('quiet'), 'Google Play is the strong button');
  assert.ok(!openPage('get-app.html', '/app', { ...WINDOWS_PC, app: { device: 'other', play: PLAY } }).els.play.classes.has('first'), '/app keeps its look');
  assert.equal(openPage('get-app.html', '/app', { ...WINDOWS_PC, app: { device: 'other', play: PLAY } }).shown('pc-lead'), false, '/app keeps its look');
});

test('R-1408 /get-app with the App Store set: an iPhone gets the button and still no jump', () => {
  const store = 'https://apps.apple.com/in/app/mettleup/id1';
  const p = openPage('get-app.html', '/get-app', { ua: UA_IPHONE, platform: 'iPhone', app: forAll({ device: 'ios', appStore: store }) });
  assert.deepEqual(p.went, []);
  assert.deepEqual([p.shown('appstore'), p.shown('appstore-soon'), p.shown('ios'), p.shown('plain')], [true, false, false, true]);
  assert.equal(p.els.appstore.href, store);
  const pc = openPage('get-app.html', '/get-app', { ...WINDOWS_PC, app: forAll({ device: 'other', appStore: store }) });
  assert.deepEqual(pc.went, []);
  assert.deepEqual([pc.shown('appstore'), pc.shown('appstore-soon'), pc.shown('play')], [true, false, true], 'a computer has the button too');
  assert.equal(pc.els.appstore.href, store);
});

test('R-1408 the campaign code is in every way to Google Play: the app, the web page, a scanner', () => {
  const REF = '&referrer=utm_source%3Dinstagram%26utm_campaign%3Dreel1';
  const app = forAll({ device: 'android', play: PLAY + REF });
  let p = openPage('get-app.html', '/get-app', { chrome: true, ua: ANDROID, app });
  assert.ok(p.els.play.href.startsWith(`intent://details?id=com.mettleup.app${REF}#Intent;scheme=market;package=com.android.vending;`), p.els.play.href);
  assert.equal(decodeURIComponent(/S\.browser_fallback_url=([^;]+);end$/.exec(p.els.play.href)[1]), PLAY + REF);
  p.tap('play');
  p.at(2000);
  assert.equal(p.els.play.href, PLAY + REF, 'nothing opened: Google Play on the web');
  p = openPage('get-app.html', '/get-app', { app: { ...app, inApp: true } });
  assert.equal(p.tap('play'), true);
  p.at(1999);
  assert.deepEqual(p.frames, [[0, `intent://details?id=com.mettleup.app${REF}#Intent;scheme=market;package=com.android.vending;end`], [600, `market://details?id=com.mettleup.app${REF}`]]);
  // No code: the addresses are the old ones.
  p = openPage('get-app.html', '/get-app', { chrome: true, ua: ANDROID, app: forAll({ device: 'android' }) });
  assert.ok(p.els.play.href.startsWith('intent://details?id=com.mettleup.app#Intent;'));
});

test('R-1408 MettleUp Plus: no line while the offer is off; each line only on its own phone, both on a computer', () => {
  const lines = (opts, plus) => {
    const p = openPage('get-app.html', '/get-app', { ...opts, app: forAll({ plus }) });
    return [p.shown('plus-android'), p.shown('plus-iphone')];
  };
  const android = { chrome: true, ua: ANDROID };
  const iphone = { ua: UA_IPHONE, platform: 'iPhone' };
  for (const who of [android, iphone, WINDOWS_PC]) {
    assert.deepEqual(lines(who, { android: false, iphone: false }), [false, false]);
    assert.deepEqual(lines(who, undefined), [false, false], 'an older Worker says nothing');
  }
  const on = { android: true, iphone: true };
  assert.deepEqual([lines(android, on), lines(iphone, on), lines(WINDOWS_PC, on)], [[true, false], [false, true], [true, true]]);
  assert.deepEqual(lines(iphone, { android: true, iphone: false }), [false, false], 'the 200 Android places are never told to an iPhone');
  // R-1409 (30 Dec 2026): who trains at a MettleUp gym reads that Plus comes from the gym: one time on each device.
  const gymLines = (opts, plus) => {
    const p = openPage('get-app.html', '/get-app', { ...opts, app: forAll({ plus }) });
    return (p.shown('plus-android') ? 1 : 0) + (p.shown('plus-iphone') && p.shown('plus-gym-iphone') ? 1 : 0);
  };
  assert.deepEqual([gymLines(android, on), gymLines(iphone, on), gymLines(WINDOWS_PC, on), gymLines(WINDOWS_PC, { android: false, iphone: true })], [1, 1, 1, 1]);
  assert.match(page('get-app.html').match(/id="plus-android">.*<\/div>/)[0], /data-t="plusGym"/);
  // The same page at /app, where nobody asked for it.
  const old = openPage('get-app.html', '/app', { ...WINDOWS_PC, app: { device: 'other', play: PLAY } });
  assert.deepEqual([old.shown('plus-android'), old.shown('plus-iphone'), old.shown('peek')], [false, false, false]);
  assert.equal(old.els.shot.src, undefined, '/app never asks for the picture');
});
