/**
 * R-1409: "Change the gift limit" on the card "Plus for life" of HQ's System page. As in plusLifeCard.test.mjs, the card's own code
 * from public/app.js runs here with a very small page and a made-up server.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { plusLifeWords } from '../public/logic.js';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const code = /\nfunction plusLifeCard\([\s\S]*?\n}\n/.exec(app)?.[0];

class El {
  constructor(tag, props, kids) {
    Object.assign(this, { tag, props: props ?? {}, value: String(props?.value ?? ''), kids: kids.flat().filter((k) => k !== null && k !== undefined && k !== false) });
  }
  replaceChildren(...kids) { this.kids = kids; }
  focus() {}
  all() { return [this, ...this.kids.flatMap((k) => (k instanceof El ? k.all() : []))]; }
  querySelector(tag) { return this.all().find((e) => e !== this && e.tag === tag) ?? null; }
  get text() { return this.kids.map((k) => (k instanceof El ? k.text : String(k))).join(' ').replaceAll('\u00a0', ' '); }
}
const h = (tag, props, ...kids) => new El(tag, props, kids);
const note = (words) => h('p', {}, words);
const state = (most, given = 49) => ({
  on: true, places: 400, taken: given, changedAt: null,
  pools: ['android', 'iphone'].map((phone, i) => ({ phone, places: 200, given: i ? 0 : given, most, asleep: 0, inUse: i ? 0 : given, free: i ? 200 : 200 - given })),
});

function card(api, first = state(400)) {
  const asks = [];
  const el = new Function('h', 'note', 'api', 'plusLifeWords', 'console', `${code}\nreturn plusLifeCard;`)(h, note, async (path, body) => {
    asks.push(body ? `${path} ${JSON.stringify(body)}` : path);
    return api(path, body);
  }, plusLifeWords, { warn: () => undefined })(first);
  const tap = async (label) => {
    const b = el.all().find((e) => e.tag === 'button' && e.text === label);
    assert.ok(b, `the button "${label}" is on the card: ${el.text}`);
    await b.props.onclick();
  };
  return { asks, tap, box: () => el.querySelector('input'), text: () => el.text };
}

test('the limit: the number of now stands in the box, the new one goes to the server, and the card shows it', async () => {
  const c = card((_path, body) => ({ plusLife: state(body.most) }));
  await c.tap('Change the gift limit');
  assert.equal(c.box().value, '400');
  c.box().value = '600';
  await c.tap('Save the limit');
  assert.deepEqual(c.asks, ['/api/plus-life {"most":600}']);
  assert.match(c.text(), /Android 49 of 600, iPhone 0 of 600\./);
  assert.equal(c.box(), null);
});

test('a number below the 200 places, a part of a number or an empty box: nothing is sent and the card says what fits', async () => {
  const c = card(() => assert.fail('nothing is sent'));
  await c.tap('Change the gift limit');
  for (const bad of ['199', '0', '', '50.5', '100001', 'x']) {
    c.box().value = bad;
    await c.tap('Save the limit');
    assert.match(c.text(), /Type a whole number from 200 to 100,000\./, bad);
  }
  await c.tap('Cancel');
  assert.equal(c.box(), null);
  assert.match(c.text(), /Stop the offer Change the gift limit/);
});

test('not saved: the card says it with the fresh numbers; a lost answer after a good save says nothing', async () => {
  for (const [now, failed] of [[400, true], [600, false]]) {
    const c = card((path) => { if (path === '/api/system') return { plusLife: state(now, 60) }; throw new Error('503'); });
    await c.tap('Change the gift limit');
    c.box().value = '600';
    await c.tap('Save the limit');
    assert.equal(/The limit is not saved\. It is still 400\. Try again\./.test(c.text()), failed);
    assert.match(c.text(), new RegExp(`Android 60 of ${now}, iPhone 0 of ${now}\\.`));
  }
});

test('a gym server without the two pools: the card of today, with no limit', async () => {
  const c = card(() => ({}), { on: false, places: 200, taken: 12, changedAt: null });
  assert.match(c.text(), /12 of 200 places given\. 188 left\./);
  assert.doesNotMatch(c.text(), /Change the gift limit/);
});
