// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). The AI help answers read only these articles.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { coverageProblems, screensOnDisk } from '../../scripts/ci/help_coverage.mjs';
import { helpSystem } from './help.js';
import { matchPages } from './helpPages.js';
import { ALL_HELP_ARTICLES, HELP_ARTICLES, NO_HELP_SCREENS } from './helpArticles.js';

const WHO = new Set(['member', 'owner', 'both']);
const MAX_WORDS = 120;
// The whole library goes into one cached prompt (help.js): keep it under this many characters.
// Raised 45,000 -> 46,500 (R-1186, 24 Dec 2026): money that is not due yet and the receipt link need words. 1,500 letters are
// about 400 more words of input, at most 0.04 rupee for a question (less when the prompt comes from the cache).
// Raised to 47,500 (R-1208, 27 Dec 2026): the member's and the owner's article about check-in by location. 1,000 letters are
// about 250 more words of input at most, and both stay out of the prompt until they are live.
// Raised to 49,000 (F673, 31 Dec 2026): the owner's and the member's article about the winners of a challenge, 1,133 letters.
// 1,500 letters are about 400 more words of input at most, and both stay out of the prompt until they are live.
// Raised to 50,000 (R-1402, 1 Jan 2027): the owner's article about the Gym feed, 700 letters; the member's article comes with the
// app. About 250 more words of input at most, and both stay out of the prompt until they are live.
// Raised to 51,000 (R-1438, 2 Jan 2027): the owner's article about messages to a list of members in the app, 750 letters. About 250
// more words of input at most, and it stays out of the prompt until it is live.
const MAX_TOTAL_CHARS = 51000;
// Member words: never these, as whole words, in any case.
const BANNED = ['volume', 'PR', 'session'];

const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;

// R-319: the library grows with the app (every new screen gets an article or a reason). The real limit is the prompt
// size (MAX_TOTAL_CHARS below); this count is only a sanity bound. Raised 60 -> 80 for F56 (12 Nov 2026, 35,548 chars),
// 80 -> 90 for F484 (24 Dec 2026), 90 -> 95 for R-1208, 95 -> 100 for the Gym feed's member article (R-1402, 1 Jan 2027).
test('12 to 100 articles, each with an id, who, title and text (and optional screens)', () => {
  assert.ok(ALL_HELP_ARTICLES.length >= 12 && ALL_HELP_ARTICLES.length <= 100, `${ALL_HELP_ARTICLES.length} articles`);
  const allowed = new Set(['id', 'who', 'title', 'text', 'screens', 'unreleased', 'onlyWhen', 'onlyVideos']);
  for (const a of ALL_HELP_ARTICLES) {
    for (const k of Object.keys(a)) assert.ok(allowed.has(k), `${a.id}: unknown key ${k}`);
    for (const k of ['id', 'who', 'title', 'text']) assert.ok(k in a, `${a.id}: missing ${k}`);
    for (const k of ['id', 'title', 'text']) assert.ok(typeof a[k] === 'string' && a[k].trim().length > 0, `${a.id}: ${k}`);
    if ('unreleased' in a) assert.ok(typeof a.unreleased === 'string' && a.unreleased.trim().length >= 5 && !a.unreleased.includes('\n'), `${a.id}: unreleased needs a one-line reason`);
    // F207: a switched article names a Worker switch (switches.js), in capitals.
    if ('onlyWhen' in a) assert.ok(typeof a.onlyWhen === 'string' && /^[A-Z][A-Z_]+$/.test(a.onlyWhen) && !('unreleased' in a), `${a.id}: onlyWhen names one switch`);
    if ('screens' in a) {
      assert.ok(Array.isArray(a.screens), `${a.id}: screens is not a list`);
      for (const p of a.screens) assert.ok(typeof p === 'string' && /^apps\/[^\\]+\.tsx$/.test(p), `${a.id}: bad screen path ${p}`);
    }
  }
});

// Coordinator, 12 Nov 2026: a built-but-switched-off feature's article must not reach the live AI help or the help
// library before its release (F56: prices, Find my gym, the owner's switch).
test('an unreleased article stays out of the live help and the AI help prompt; the rest are all there', () => {
  const hidden = ALL_HELP_ARTICLES.filter((a) => a.unreleased);
  const prompt = helpSystem();
  for (const a of hidden) {
    assert.ok(!HELP_ARTICLES.includes(a), `${a.id} is in the live help`);
    assert.ok(!prompt.includes(a.title), `${a.id} is in the AI help prompt`);
  }
  // A switched article (onlyWhen) is out of this all-switches-off list too: switches.test.mjs checks it with the switch.
  assert.deepEqual(HELP_ARTICLES, ALL_HELP_ARTICLES.filter((a) => !a.unreleased && !a.onlyWhen && !a.onlyVideos)); // onlyVideos: helpVideos.test.mjs
  for (const a of HELP_ARTICLES) assert.ok(prompt.includes(a.title), `${a.id} is missing from the AI help prompt`);
});

// R-1248 (24 Dec 2026): 7 articles stayed hidden after their release, because nothing at a release looked at the
// `unreleased` lines. Now a reason names what brings the screen (an app version or a database part), and this test is
// red from the moment that is out. PURE.
const stillHidden = (reasons, version, dbLive) => {
  const num = (v) => v.split('.').reduce((n, x) => n * 1000 + Number(x), 0);
  return Object.entries(reasons).flatMap(([id, why]) => {
    if (why.startsWith('off: ')) return [];
    const app = /^app (\d+\.\d+\.\d+): /.exec(why)?.[1];
    const db = /^db (\d{4}): /.exec(why)?.[1];
    if (!app && !db) return [`${id}: start the reason with "off: ", "app <version>: " or "db <number>: "`];
    return (app ? num(app) <= num(version) : dbLive(db)) ? [`${id}: ${app ?? db} is out, so write its help or show its article`] : [];
  });
};

test('R-1248: no article stays hidden once the app version or the database part that brings its screen is out', () => {
  const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
  const db = read('docs/release/live-db.json');
  const dbLive = (n) => n in db.migrations || (n <= db.live_up_to && !(n in db.not_live_known));
  const waiting = Object.fromEntries([
    ...ALL_HELP_ARTICLES.filter((a) => a.unreleased).map((a) => [a.id, a.unreleased]),
    ...Object.entries(NO_HELP_SCREENS).filter(([, why]) => /^(off|app [\d.]+|db \d+): |not (yet )?(live|released)/i.test(why)),
  ]);
  assert.deepEqual(stillHidden(waiting, read('apps/mobile/app.json').expo.version, dbLive), []);
  // The lock catches what it should, and only that.
  const found = (why) => stillHidden({ x: why }, '0.86.0', (n) => n === '0167').length;
  for (const why of ['app 0.86.0: a new screen', 'db 0167: a new card', 'in the next app version', 'Not live yet (0063)']) assert.equal(found(why), 1, why);
  for (const why of ['app 0.87.0: a new screen', 'db 0194: a new card', 'off: a switch']) assert.equal(found(why), 0, why);
});

test('R-1248: the 7 articles that were hidden are in the live help, with the words of the buttons as they are', () => {
  const has = {
    'find-my-gym-by-number': ['"Verify with my phone number"', '"That did not work"'],
    'drop-sets': ['an exercise with weight and reps', '"Add drop set"'],
    'mettleup-plus': ['no "Plan" page', '"Connect your gym membership" or "Verify my number"'],
    'plus-lock-admin': ['On iPhone, every feature stays open.'],
    'verify-or-ask-the-desk': ['Joined with the QR code or gym code, but not on the list?', '"Ask the desk to add me"', '"Refresh"'],
    'member-not-on-your-list': ['"Change number"', '"Close request"'],
    'terms-changed-ask-again': ['"We\'ve updated our terms"', '"Optional features"', '"Continue"'],
  };
  for (const [id, words] of Object.entries(has)) {
    const text = HELP_ARTICLES.find((a) => a.id === id)?.text;
    assert.ok(text, `${id} is not in the live help`);
    for (const w of words) assert.ok(text.includes(w), `${id} misses ${w}`);
  }
});

// F221 (R-1208): the owner can set the spot before members have the app that looks for it. Until then no live help says it.
test('F221: check-in by location says what counts, and no live help names it before the app has it', () => {
  const a = ALL_HELP_ARTICLES.find((x) => x.id === 'check-in-by-location');
  for (const w of ['"Check-in by location"', '"Use this spot"', '"Yes, save"', '"Location" tag', '"Undo"', '"Turn off"', 'after the save', 'by location only', 'A home next door', 'one branch for now']) {
    assert.ok(a.text.includes(w), `the article misses ${w}`);
  }
  assert.ok(!/challenge/i.test(a.text), 'challenges that count visits are not live');
  if (a.unreleased || a.onlyWhen) for (const x of HELP_ARTICLES) assert.ok(!/by location/i.test(x.text), x.id);
});

// F673: a pass member gets no free days, so no text may promise them to everyone; "Copy this list" copies names and results only (F683).
test('F673: the help about challenges promises free days to nobody who cannot get them', () => {
  const of = (id) => ALL_HELP_ARTICLES.find((a) => a.id === id).text;
  for (const a of ALL_HELP_ARTICLES) assert.ok(!/everyone who reaches/i.test(a.text), a.id);
  assert.ok(of('challenges-and-leaderboard').includes('"Copy this list" copies names and results for WhatsApp, not phone numbers.'));
  for (const id of ['challenge-winners-and-free-days', 'how-a-gym-challenge-counts']) {
    for (const w of ['12 noon on the day after the last day', 'a pass (Fitpass, Cult)']) assert.ok(of(id).includes(w), `${id} misses ${w}`);
  }
  for (const w of ['"Check the winners"', '"Replace this challenge"', '21 days back']) assert.ok(of('challenge-winners-and-free-days').includes(w), w);
});

test('every screen on disk has a help decision (help_coverage.mjs)', () => {
  assert.deepEqual(coverageProblems(screensOnDisk(), ALL_HELP_ARTICLES, NO_HELP_SCREENS), []);
});

// R-1402: the papers and the help of the Gym feed go live before the app that brings its screens.
test('only an article that is still hidden may name a screen that is not on disk yet', () => {
  const on = ['screen-a'];
  const early = { id: 'x', screens: ['screen-new'], unreleased: 'app 9.9.9: a new screen' };
  const ready = { id: 'y', screens: ['screen-a'] };
  assert.deepEqual(coverageProblems(on, [ready, early], {}), []);
  assert.equal(coverageProblems(on, [ready, { ...early, unreleased: undefined }], {}).length, 1);
  assert.equal(coverageProblems(on, [ready], { 'screen-new': 'not live yet' }).length, 1);
  assert.equal(coverageProblems([...on, 'screen-b'], [ready, early], {}).length, 1);
});

test('every NO_HELP_SCREENS entry has a real one-line reason', () => {
  for (const [p, why] of Object.entries(NO_HELP_SCREENS)) {
    assert.ok(typeof why === 'string' && why.trim().length >= 5, `${p}: no reason`);
    assert.ok(!/\n/.test(why), `${p}: reason is more than one line`);
  }
});

test('ids are unique kebab-case', () => {
  const ids = ALL_HELP_ARTICLES.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate id');
  for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/, id);
});

test('who is member, owner or both', () => {
  for (const a of ALL_HELP_ARTICLES) assert.ok(WHO.has(a.who), `${a.id}: ${a.who}`);
  assert.ok(ALL_HELP_ARTICLES.some((a) => a.who !== 'owner'), 'no member article');
  assert.ok(ALL_HELP_ARTICLES.some((a) => a.who !== 'member'), 'no owner article');
});

test(`each text is at most ${MAX_WORDS} words`, () => {
  for (const a of ALL_HELP_ARTICLES) assert.ok(words(a.text) <= MAX_WORDS, `${a.id}: ${words(a.text)} words`);
});

test('no banned member words, whole word and any case', () => {
  for (const a of ALL_HELP_ARTICLES) {
    for (const w of BANNED) {
      const re = new RegExp(`\\b${w}\\b`, 'i');
      assert.ok(!re.test(a.title), `${a.id} title has "${w}"`);
      assert.ok(!re.test(a.text), `${a.id} text has "${w}"`);
    }
  }
});

test('the banned-word check catches what it should, and only that', () => {
  const hit = (s) => BANNED.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(s));
  assert.ok(hit('A new pr today'));
  assert.ok(hit('Your Session ended'));
  assert.ok(!hit('Press the button. Sessions apart.'));
});

test(`all article text together is under ${MAX_TOTAL_CHARS} characters`, () => {
  const total = ALL_HELP_ARTICLES.reduce((n, a) => n + a.text.length, 0);
  assert.ok(total < MAX_TOTAL_CHARS, `${total} characters`);
});

test('no personal data: no phone numbers or email addresses', () => {
  for (const a of ALL_HELP_ARTICLES) {
    assert.ok(!/\b\d{10}\b|\b\d{5}\s\d{5}\b/.test(a.text), `${a.id} has a phone number`);
    assert.ok(!/[\w.+-]+@[\w-]+\.[\w.]+/.test(a.text), `${a.id} has an email`);
  }
});

// R-1180 (F478, F482, join-answer-fixes 3.6): what a tap on a waiting request opens, and the alert when someone joins.
test('R-1180: "Needs you", the bell and the join alert say what opens, and that opening saves nothing', () => {
  const text = (id) => HELP_ARTICLES.find((a) => a.id === id).text;
  const desk = 'For a person who asked the desk, the Add member form opens. Nothing is saved until you save it.';
  assert.ok(text('needs-you-alerts').includes(desk));
  assert.ok(text('bell-to-do-list').includes(desk));
  assert.ok(text('needs-you-alerts').includes("A tap on a line opens that person's request. If several people wait, it shows their list."));
  const join = text('alerts-when-someone-joins');
  for (const w of ['you get one alert, even if you chose "Once a day"', 'on your member list, it comes within about 2 minutes', 'waits about 5 minutes', 'only the alert for that request', 'every 10 minutes']) {
    assert.ok(join.includes(w), `the join alert article misses ${w}`);
  }
  assert.equal(matchPages('alert when someone joins my gym', 'admin')[0].id, 'alerts-when-someone-joins');
});

// F220 (15 Nov 2026): "Message your gym" is live (0069 + 0087; it leads the 0.78.0 What's new), but the help said it was
// not, so the help box had no answer to "How do I message my gym?". Members and the gym each get a live article, no
// line calls it not live, and plain English and Hinglish questions find it (also without the AI, helpPages.js).
test('F220: "Message your gym" and "Member messages" are in the live help, and nothing calls them not live', () => {
  const live = new Set(HELP_ARTICLES.map((a) => a.id));
  for (const id of ['message-your-gym', 'answer-member-messages', 'member-messages-who-reads', 'ask-a-trainer']) assert.ok(live.has(id), `${id} is not in the live help`);
  for (const a of ALL_HELP_ARTICLES) {
    assert.ok(!/(message your gym|member messages)[^.]* not (yet )?(live|ready|available)/i.test(a.text), `${a.id} calls messaging not live`);
  }
  for (const [p, why] of Object.entries(NO_HELP_SCREENS)) assert.ok(!/Message your gym|Member messages|0069/.test(why), `${p}: ${why}`);
  const top = (q, source) => matchPages(q, source).map((a) => a.id);
  assert.equal(top('How do I message my gym?', 'app')[0], 'message-your-gym');
  assert.equal(top('gym ko message kaise bheju', 'app')[0], 'message-your-gym');
  assert.equal(top('gym ko complaint kaise karu', 'app')[0], 'message-your-gym');
  assert.equal(top('trainer se sawaal kaise puchu', 'app')[0], 'ask-a-trainer');
  assert.equal(top('how do I reply to a member message', 'admin')[0], 'answer-member-messages');
  assert.equal(top('member ka message kahan dikhega', 'admin')[0], 'answer-member-messages');
  assert.ok(top('Where do I see member complaints?', 'admin').includes('member-messages-who-reads'));
});

// R-1438 (F687): two rules for two kinds of messages. The help must not say that the front desk can send nothing, and the limit of
// "Messages & offers" must not read as a limit of the messages about a member's own plan.
test('R-1438: help keeps the messages from "Messages & offers" apart from the messages about a member\'s own plan', () => {
  const text = (id) => ALL_HELP_ARTICLES.find((a) => a.id === id).text;
  assert.ok(text('send-messages-to-members').includes('Only the owner can send from here.'));
  assert.ok(text('who-was-messaged').includes('From the 3rd message of a day in "Messages & offers", phones stay silent'));
  const list = text('message-members-in-app');
  for (const w of ['"Message all"', '"Who gets it"', 'The front desk can send these too.', 'do not count in your 10 messages a day', 'never shows a fee amount', 'already got 2 or more messages today']) assert.ok(list.includes(w), w);
});

test('F220: the messaging articles name the real screens and buttons, and the rule of who reads what', () => {
  const text = (id) => ALL_HELP_ARTICLES.find((a) => a.id === id).text;
  const member = text('message-your-gym');
  for (const w of ['"Message your gym"', '"Who is it for?"', '"The gym"', '"What is it about?"', '"Send message"', '"Send without my name"', '"Your messages"', '"Write back"', '"Messages from my gym"']) {
    assert.ok(member.includes(w), `member article misses ${w}`);
  }
  const owner = text('answer-member-messages');
  for (const w of ['"Member messages"', '"Members ke messages"', '"Waiting for a reply"', '"Your reply"', '"Send reply"', '"Mark as done"', '"A member (name hidden)"']) {
    assert.ok(owner.includes(w), `owner article misses ${w}`);
  }
  const who = text('member-messages-who-reads');
  assert.match(who, /Only the owner reads complaints\./);
  assert.match(who, /The front desk reads questions and feedback\./);
  assert.match(who, /Trainers read only questions\./);
  assert.match(who, /180 days/);
  // R-600: "If not asked, only the owner reads a complaint." (an older app; 0096's choices come first).
  assert.match(member, /only the owner reads a complaint\./i);
  // R-600: the recipient a member picks (0096) and the "To:" line, in both articles.
  for (const w of ['"Who should read it?"', '"Gym owner"', '"Gym admin"']) {
    assert.ok(who.includes(w), `owner article misses ${w}`);
    assert.ok(member.includes(w), `member article misses ${w}`);
  }
  assert.match(who, /"To: Gym owner"/);
  assert.match(who, /Trainers never see feedback or complaints\./);
  assert.match(member, /Trainers never see feedback or a complaint\./);
  assert.doesNotMatch(who, /no Complaints button/);
});

// R-1194: the article names each way back in, with the words of the buttons on the sign-in page.
test('the article "Forgot your PIN" names every way back in', () => {
  const a = ALL_HELP_ARTICLES.find((x) => x.id === 'forgot-pin');
  for (const w of ['WhatsApp', '90 days', 'sign-in code', 'Can’t use WhatsApp? Other ways back in', 'Ask MettleUp to call me']) assert.ok(a.text.includes(w), w);
});

// R-1207, lines 10 and 16: help is true with every switch off, and has the facts people asked for.
test('R-1207: help says how people really join and pay, with part payment, branches and the message limits', () => {
  const text = (id) => HELP_ARTICLES.find((a) => a.id === id).text;
  assert.ok(text('join-online-admin').includes('They pay at the desk. The request shows'));
  for (const a of HELP_ARTICLES) assert.ok(!a.text.includes('pay online on the page'), a.id);
  for (const a of ALL_HELP_ARTICLES) assert.ok(!/[a-z]\.[A-Z]/.test(a.text), `${a.id}: two sentences with no space between`);
  assert.ok(text('renew-or-take-payment').includes('the full or part amount'));
  assert.ok(text('gym-settings-admin').includes('you can add a branch'));
  assert.ok(text('branding-logo-colours').includes('Each branch has its own look.'));
  assert.ok(text('send-messages-to-members').includes('App limits: 10 messages a day'));
});

// F484: the link of a receipt works since 0177 went live (26 Dec 2026, 22:25 IST), so the help and the AI answer name it.
test('the help and the AI answer name the private link of a receipt', () => {
  assert.match(HELP_ARTICLES.find((a) => a.id === 'send-a-receipt')?.text ?? '', /private link that opens this receipt/);
  assert.match(helpSystem(), /private link that opens this receipt/);
});

// R-1274: what got "Not now" on the watch can be turned on again; every other fact of the article stays.
test('R-1274: the watch article says where rest alerts, heart rate and steps are turned on again', () => {
  const a = ALL_HELP_ARTICLES.find((x) => x.id === 'watch-widgets-health');
  for (const w of ['one button turns rest alerts, heart rate or steps on', '"Skip"', '"Add Gym right now"', 'Health Connect', '"Sleep and workouts"']) assert.ok(a.text.includes(w), w);
});
