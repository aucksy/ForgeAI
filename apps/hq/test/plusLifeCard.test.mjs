/**
 * R-1405: the card "MettleUp Plus for life" on HQ's System page when the change fails. The card's own code from
 * public/app.js runs here with a very small page and a made-up server; public/app.js itself starts the whole HQ page when it
 * is loaded, so only the card's function is taken out of it.
 * R-1409: "Change the gift limit" on the same card, at the end of this file.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { plusLifeWords } from '../public/logic.js';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const code = /\nfunction plusLifeCard\([\s\S]*?\n}\n/.exec(app)?.[0];

/** An element with only what the card uses. */
class El {
  constructor(tag, props = {}, kids = []) {
    Object.assign(this, { tag, props: props ?? {}, value: String(props?.value ?? ''), kids: kids.flat().filter((k) => k !== null && k !== undefined && k !== false) });
  }
  replaceChildren(...kids) { this.kids = kids; }
  append(...kids) { this.kids.push(...kids); }
  focus() {}
  all() { return [this, ...this.kids.flatMap((k) => (k instanceof El ? k.all() : []))]; }
  querySelector(tag) { return this.all().find((e) => e !== this && e.tag === tag) ?? null; }
  get text() { return this.kids.map((k) => (k instanceof El ? k.text : String(k))).join(' '); }
}
const h = (tag, props, ...kids) => new El(tag, props, kids);
const note = (words, tone = '') => h('p', { class: `note ${tone}` }, words);
const places = (on) => ({ on, places: 200, taken: 12 });

/** The card with the server's state (`true` or `false` = the offer is on or off, or the whole state); `api` answers each ask. */
function card(first, api) {
  assert.ok(code, 'plusLifeCard is in public/app.js');
  const asks = [];
  const make = new Function('h', 'note', 'api', 'plusLifeWords', 'console', `${code}\nreturn plusLifeCard;`);
  const el = make(h, note, async (path, body) => {
    asks.push(body ? `${path} ${JSON.stringify(body)}` : path);
    return api(path, body);
  }, plusLifeWords, { warn: () => undefined })(typeof first === 'boolean' ? places(first) : first);
  const buttons = () => el.all().filter((e) => e.tag === 'button');
  const tap = async (label) => {
    const b = buttons().find((e) => e.text === label);
    assert.ok(b, `the button "${label}" is on the card: ${el.text}`);
    await b.props.onclick();
  };
  return { asks, tap, box: () => el.querySelector('input'), text: () => el.text, plain: () => el.text.replaceAll('\u00a0', ' ') };
}
const refused = () => { throw new Error('503'); };

for (const on of [false, true]) {
  const w = plusLifeWords(places(on));
  test(`the change fails while the offer is ${on ? 'on' : 'off'}: "Not saved. Try again." and the state that the server really has`, async () => {
    const c = card(on, (path) => (path === '/api/system' ? { plusLife: places(on) } : refused()));
    await c.tap(w.button);
    assert.ok(c.text().includes(w.question));
    await c.tap(w.button);
    assert.deepEqual(c.asks, [`/api/plus-life {"on":${!on}}`, '/api/system']);
    assert.match(c.text(), /Not saved\. Try again\./);
    // Not changed: the same button is there again.
    assert.ok(c.text().includes(w.button));
    assert.ok(!c.text().includes(plusLifeWords(places(!on)).button));
  });
}

test('the save was good and only its answer got lost: the new state shows, with no "Not saved"', async () => {
  const c = card(false, (path) => (path === '/api/system' ? { plusLife: places(true) } : refused()));
  const w = plusLifeWords(places(false));
  await c.tap(w.button);
  await c.tap(w.button);
  assert.doesNotMatch(c.text(), /Not saved/);
  assert.ok(c.text().includes(plusLifeWords(places(true)).button));
});

test('the change fails and the state cannot be read either: both are said, with "Try again"', async () => {
  const c = card(false, refused);
  const w = plusLifeWords(places(false));
  await c.tap(w.button);
  await c.tap(w.button);
  assert.match(c.text(), /Not saved\. Try again\./);
  assert.match(c.text(), /HQ could not read this\. Try again\./);
});

// ---- R-1409: the limit of the gift (two pools, one for each phone) ----
const state = (most, given = 49) => ({
  on: true, places: 400, taken: given, changedAt: null,
  pools: ['android', 'iphone'].map((phone, i) => ({ phone, places: 200, given: i ? 0 : given, most, asleep: 0, inUse: i ? 0 : given, free: i ? 200 : 200 - given })),
});

test('the limit: the number of now stands in the box, the new one goes to the server, and the card shows it', async () => {
  const c = card(state(400), (_path, body) => ({ plusLife: state(body.most) }));
  await c.tap('Change the gift limit');
  assert.equal(c.box().value, '400');
  c.box().value = '600';
  await c.tap('Save the limit');
  assert.deepEqual(c.asks, ['/api/plus-life {"most":600}']);
  assert.match(c.plain(), /Android 49 of 600, iPhone 0 of 600\./);
  assert.equal(c.box(), null);
});

test('a number below the 200 places, a part of a number or an empty box: nothing is sent and the card says what fits', async () => {
  const c = card(state(400), () => assert.fail('nothing is sent'));
  await c.tap('Change the gift limit');
  for (const bad of ['199', '0', '', '50.5', '100001', 'x']) {
    c.box().value = bad;
    await c.tap('Save the limit');
    assert.match(c.plain(), /Type a whole number from 200 to 100,000\./, bad);
  }
  await c.tap('Cancel');
  assert.equal(c.box(), null);
  assert.match(c.plain(), /Stop the offer Change the gift limit/);
});

test('not saved: the card says it with the fresh numbers; a lost answer after a good save says nothing', async () => {
  for (const [now, failed] of [[400, true], [600, false]]) {
    const c = card(state(400), (path) => { if (path === '/api/system') return { plusLife: state(now, 60) }; throw new Error('503'); });
    await c.tap('Change the gift limit');
    c.box().value = '600';
    await c.tap('Save the limit');
    assert.equal(/The limit is not saved\. It is still 400\. Try again\./.test(c.plain()), failed);
    assert.match(c.plain(), new RegExp(`Android 60 of ${now}, iPhone 0 of ${now}\\.`));
  }
});

test('a gym server without the two pools: the card of today, with no limit', async () => {
  const c = card({ on: false, places: 200, taken: 12, changedAt: null }, () => ({}));
  assert.match(c.plain(), /12 of 200 places given\. 188 left\./);
  assert.doesNotMatch(c.plain(), /Change the gift limit/);
});
