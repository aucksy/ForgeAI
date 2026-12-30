/**
 * R-1405: the card "MettleUp Plus for life" on HQ's System page when the change fails. The card's own code from
 * public/app.js runs here with a very small page and a made-up server; public/app.js itself starts the whole HQ page when it
 * is loaded, so only the card's function is taken out of it.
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
    Object.assign(this, { tag, props: props ?? {}, kids: kids.flat().filter((k) => k !== null && k !== undefined && k !== false) });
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

/** The card with the server's state `on`; `api` answers each ask. */
function card(on, api) {
  assert.ok(code, 'plusLifeCard is in public/app.js');
  const asks = [];
  const make = new Function('h', 'note', 'api', 'plusLifeWords', 'console', `${code}\nreturn plusLifeCard;`);
  const el = make(h, note, async (path, body) => {
    asks.push(body ? `${path} ${JSON.stringify(body)}` : path);
    return api(path, body);
  }, plusLifeWords, { warn: () => undefined })(places(on));
  const buttons = () => el.all().filter((e) => e.tag === 'button');
  const tap = async (label) => {
    const b = buttons().find((e) => e.text === label);
    assert.ok(b, `the button "${label}" is on the card: ${el.text}`);
    await b.props.onclick();
  };
  return { asks, tap, text: () => el.text };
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
