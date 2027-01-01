// F685 (R-1212): the Hindi help videos of the gym panel: the list, the rule for a link, and the address /api/panel-videos.
// Run: node --test deploy/panel/panelVideos.test.mjs   (the route itself: hosts.test.mjs; the button: apps/dashboard/e2e)
import test from 'node:test';
import assert from 'node:assert/strict';

import { HELP_VIDEOS, videoLinkOk } from './helpVideos.js';
import { PANEL_VIDEOS, panelVideosAnswer, panelVideosNow } from './panelVideos.js';

const FIELDS = ['key', 'pages', 'owner', 'hindi', 'line', 'hinglish', 'secs', 'url'];
const LINK = 'https://youtu.be/AbC_12-xyZ9';
const entry = (over = {}) => ({ key: 'a', pages: ['/members'], owner: false, hindi: 'हिंदी', line: 'A line', hinglish: 'Ek line', secs: 60, url: LINK, ...over });
const ask = (method = 'GET') => new Request('https://app.mettleup.fit/api/panel-videos', { method });

test('each entry has every field, and its link is empty or one YouTube video', () => {
  for (const v of PANEL_VIDEOS) {
    assert.deepEqual(Object.keys(v), FIELDS, v.key);
    assert.match(v.key, /^[a-z]+$/, v.key);
    assert.ok(v.pages.length > 0 && v.pages.every((p) => /^\/([a-z-]+(\/([a-z-]+|:id))?)?$/.test(p)), `${v.key}: ${v.pages}`);
    assert.equal(new Set(v.pages).size, v.pages.length, `${v.key}: a page twice`);
    assert.equal(typeof v.owner, 'boolean', v.key);
    assert.match(v.hindi, /[ऀ-ॿ]/, `${v.key}: the title is in Hindi letters`);
    for (const w of [v.line, v.hinglish]) {
      assert.ok(w.trim() === w && w.length >= 10 && w.length <= 80, `${v.key}: ${w}`);
      assert.doesNotMatch(w, /[ऀ-ॿ]/, `${v.key}: ${w}`);
    }
    assert.ok(Number.isInteger(v.secs) && v.secs >= 20 && v.secs <= 900, `${v.key}: ${v.secs}`);
    assert.ok(v.url === '' || videoLinkOk(v.url), `${v.key}: "${v.url}" is not one YouTube video`);
  }
});

test('no key and no link stands twice, also not a link of a member video', () => {
  const keys = PANEL_VIDEOS.map((v) => v.key);
  assert.equal(new Set(keys).size, keys.length);
  const links = [...PANEL_VIDEOS.map((v) => v.url), ...Object.values(HELP_VIDEOS)].filter(Boolean);
  assert.equal(new Set(links).size, links.length);
});

test('a video with no link or a wrong link is not in the answer, the others are', () => {
  const list = [entry(), entry({ key: 'b', url: '' }), entry({ key: 'c', url: 'https://evil.example/x' }), entry({ key: 'd', url: 'https://www.youtube.com/@MettleUp' }), entry({ key: 'e' }), null];
  assert.deepEqual(panelVideosNow(list).map((v) => v.key), ['a', 'e']);
  assert.deepEqual(panelVideosNow([]), []);
  assert.ok(panelVideosNow().length >= 10, 'the 10 videos that are on YouTube since 1 Jan 2027');
});

test('the answer: every field, nothing more, and not for search engines', async () => {
  const r = panelVideosAnswer(ask(), [entry({ note: 'for us only' })]);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { videos: [entry()] });
  assert.match(r.headers.get('Content-Type'), /^application\/json/);
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
  assert.equal(r.headers.get('X-Robots-Tag'), 'noindex');
  assert.equal(r.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(r.headers.get('Set-Cookie'), null);
});

test('only a read gets the list', () => {
  assert.equal(panelVideosAnswer(ask('HEAD')).status, 200);
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const r = panelVideosAnswer(ask(m));
    assert.equal(r.status, 405, m);
    assert.equal(r.headers.get('Allow'), 'GET, HEAD');
  }
});
