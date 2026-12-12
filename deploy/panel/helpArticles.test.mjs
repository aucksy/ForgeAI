// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). The AI help answers read only these articles.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { coverageProblems, screensOnDisk } from '../../scripts/ci/help_coverage.mjs';
import { helpSystem } from './help.js';
import { matchPages } from './helpPages.js';
import { ALL_HELP_ARTICLES, HELP_ARTICLES, NO_HELP_SCREENS } from './helpArticles.js';

const WHO = new Set(['member', 'owner', 'both']);
const MAX_WORDS = 120;
// The whole library goes into one cached prompt (help.js): keep it well under ~45,000 characters.
const MAX_TOTAL_CHARS = 45000;
// Member words: never these, as whole words, in any case.
const BANNED = ['volume', 'PR', 'session'];

const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;

// R-319: the library grows with the app (every new screen gets an article or a reason). The real limit is the prompt
// size (MAX_TOTAL_CHARS below); this count is only a sanity bound. Raised 60 -> 80 for F56 (12 Nov 2026, 35,548 chars).
test('12 to 80 articles, each with an id, who, title and text (and optional screens)', () => {
  assert.ok(ALL_HELP_ARTICLES.length >= 12 && ALL_HELP_ARTICLES.length <= 80, `${ALL_HELP_ARTICLES.length} articles`);
  const allowed = new Set(['id', 'who', 'title', 'text', 'screens', 'unreleased', 'onlyWhen']);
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
  assert.ok(hidden.length >= 1, 'no unreleased article to check');
  const prompt = helpSystem();
  for (const a of hidden) {
    assert.ok(!HELP_ARTICLES.includes(a), `${a.id} is in the live help`);
    assert.ok(!prompt.includes(a.title), `${a.id} is in the AI help prompt`);
  }
  // A switched article (onlyWhen) is out of this all-switches-off list too: switches.test.mjs checks it with the switch.
  assert.deepEqual(HELP_ARTICLES, ALL_HELP_ARTICLES.filter((a) => !a.unreleased && !a.onlyWhen));
  for (const a of HELP_ARTICLES) assert.ok(prompt.includes(a.title), `${a.id} is missing from the AI help prompt`);
});

test('every screen on disk has a help decision (help_coverage.mjs)', () => {
  assert.deepEqual(coverageProblems(screensOnDisk(), ALL_HELP_ARTICLES, NO_HELP_SCREENS), []);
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
  // R-1008: "never to trainers" holds only for the "Who should read it?" way ("My workout" goes to trainers).
  assert.match(who, /"Gym admin" \(owner and front desk\); trainers never see them\./);
  assert.match(member, /"Gym admin" \(owner and front desk\); trainers never see it\./);
  assert.doesNotMatch(who, /no Complaints button/);
});

// R-1008 (owner, 12 Dec 2026): members pick a topic (0158); the gym's fixed table decides who reads it. The two
// articles stay out of the live help until 0158 and the app that asks are out, and they say the table's promises.
test('R-1008: the topic articles say the routing table and the real words, and wait for the release', () => {
  const art = (id) => ALL_HELP_ARTICLES.find((a) => a.id === id);
  const live = new Set(HELP_ARTICLES.map((a) => a.id));
  for (const id of ['member-message-topics', 'message-your-gym-topics']) {
    assert.ok(art(id), `${id} is missing`);
    assert.match(art(id).unreleased ?? '', /R-1008/, `${id} must wait for the release`);
    assert.ok(!live.has(id), `${id} is live before 0158`);
  }
  const owner = art('member-message-topics').text;
  for (const s of [
    /The owner reads every message\./,
    /Trainers read messages about "My workout"\./,
    /The front desk reads messages about cleanliness, machines, fees and payments, timings and something else\./,
    /It also reads questions about a trainer or the front desk staff\./,
    /Only the owner reads feedback or a complaint about a trainer or the front desk staff, and a complaint about "Something else"\./,
    /"Who handles each topic"/,
    /"Member messages"/,
  ]) assert.match(owner, s);
  const member = art('message-your-gym-topics').text;
  for (const w of ['"Message your gym"', '"What do you want to send?"', '"What is your message about?"', '"My workout"', '"Any trainer"', '"Send message"', '"Send without my name"', '"Your messages"', '"Write back"']) {
    assert.ok(member.includes(w), `member topic article misses ${w}`);
  }
  assert.match(member, /The owner reads every message\. Feedback or a complaint about a trainer or the front desk staff, or a complaint about "Something else", goes only to the owner\./);
  assert.doesNotMatch(member + owner, /Who should read it/);
});
