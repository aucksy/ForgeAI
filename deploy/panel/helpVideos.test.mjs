// R-1334: the Hindi help videos: the two links, the rule for a link, the address /api/videos and the help article.
// Run: node --test deploy/panel/helpVideos.test.mjs   (the route itself: hosts.test.mjs; the page: linkPages.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';

import { HELP_VIDEOS, videoLinkOk, videosAnswer, videosNow } from './helpVideos.js';
import { ALL_HELP_ARTICLES, HELP_ARTICLES, helpArticlesFor } from './helpArticles.js';
import { matchPages } from './helpPages.js';

const A = 'https://youtu.be/AbC_12-xyZ9';
const B = 'https://www.youtube.com/watch?v=AbC_12-xyZ8&t=5s';
const ask = (method = 'GET') => new Request('https://app.mettleup.fit/api/videos', { method });

test('the links in the file: each is empty or a YouTube link that a phone may open', () => {
  assert.deepEqual(Object.keys(HELP_VIDEOS), ['join', 'workout']);
  for (const [name, link] of Object.entries(HELP_VIDEOS)) assert.ok(link === '' || videoLinkOk(link), `${name}: "${link}" is not a YouTube link`);
});

test('a link is https, on YouTube and at most 300 letters', () => {
  for (const good of [A, B, 'https://m.youtube.com/shorts/AbC_12-xyZ9', `${A}?si=abc`]) assert.ok(videoLinkOk(good), good);
  const bad = ['https://www.youtube.com/@MettleUp', 'https://www.youtube.com/watch', 'https://www.youtube.com/watch?v=', '', null, undefined, 5, 'http://youtu.be/AbC', 'https://youtube.com.evil.example/watch?v=1', 'https://evil.example/youtu.be/AbC', 'https://youtu.be/', 'https://www.youtube.com/', 'https://youtu.be/AbC"onclick', 'https://youtu.be/AbC</script>', ' https://youtu.be/AbC', `https://youtu.be/${'a'.repeat(300)}`];
  for (const b of bad) assert.equal(videoLinkOk(b), false, String(b));
});

test('the answer: both names always, "" for a link that is not ready or not good', async () => {
  const read = async (links) => (await videosAnswer(ask(), links)).json();
  assert.deepEqual(await read({ join: '', workout: '' }), { join: '', workout: '' });
  assert.deepEqual(await read({ join: A, workout: '' }), { join: A, workout: '' });
  assert.deepEqual(await read({ join: A, workout: B }), { join: A, workout: B });
  assert.deepEqual(await read({ join: 'https://evil.example/x', workout: B }), { join: '', workout: B });
  assert.deepEqual(await read({}), { join: '', workout: '' });
  assert.deepEqual(videosNow(null), { join: '', workout: '' });
});

test('the answer is kept 10 minutes; only a read gets it', () => {
  const r = videosAnswer(ask());
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Cache-Control'), 'public, max-age=600');
  assert.match(r.headers.get('Content-Type'), /^application\/json/);
  assert.equal(r.headers.get('Set-Cookie'), null);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(videosAnswer(ask('HEAD')).status, 200);
  for (const m of ['POST', 'PUT', 'DELETE']) assert.equal(videosAnswer(ask(m)).status, 405, m);
});

test('the help article: only while a video is ready, and only with the links that are ready', () => {
  const source = ALL_HELP_ARTICLES.find((a) => a.id === 'watch-in-hindi');
  assert.ok(source && source.onlyVideos && source.who === 'both');
  assert.ok(!HELP_ARTICLES.includes(source), 'the list with nothing switched on');
  const of = (join, workout) => helpArticlesFor({}, { join, workout });
  const it = (join, workout) => of(join, workout).find((a) => a.id === 'watch-in-hindi');
  assert.equal(it('', ''), undefined);
  assert.deepEqual(of('', ''), HELP_ARTICLES, 'nothing else changes');
  assert.ok(it(A, '').text.includes(A) && !/workout/i.test(it(A, '').text));
  assert.ok(it('', B).text.includes(B) && !/join your gym/i.test(it('', B).text));
  assert.ok(it(A, B).text.includes(A) && it(A, B).text.includes(B));
  assert.ok(!source.text.includes('http'), 'the source has no link in it');
  const finds = (q, who) => matchPages(q, who, of(A, B)).map((p) => p.id);
  for (const q of ['हिंदी वीडियो', 'जिम कैसे जॉइन करें']) assert.ok(finds(q, 'member').includes('watch-in-hindi'), q);
  for (const who of ['member', 'admin']) assert.ok(!finds('connect my watch', who).includes('watch-in-hindi'), `a question about a watch, ${who}`);
  for (const who of ['member', 'admin']) assert.ok(matchPages('is there a video in Hindi', who, of(A, B)).some((p) => p.id === 'watch-in-hindi'), who);
});
