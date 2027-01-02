/**
 * F153 Gym feed, task 2.1: the server's answers and the feed on the phone (design D1.4).
 * Serves "full profile", "a post that is gone leaves the phone".
 */
import { describe, expect, it } from 'vitest';

import {
  addFeedPage,
  feedAnswerFrom,
  feedAskFrom,
  feedMeFrom,
  feedPersonFrom,
  feedSendFrom,
  feedShowAt,
  likedByMe,
  likerNames,
  putFeedAnswer,
} from '@/shop/feed/feedAnswer';
import type { FeedOnAnswer } from '@/shop/feed/feedTypes';

const ME = { person: 7, name: 'Asha R.', branch: null, photoV: 2, line: 'Legs first', likesPush: true };
const post = (id: number, v = 1, day = '2026-12-28', more: object = {}) => ({ id, p: 8, v, day, n: `Push ${id}`, m: 52, k: 4250, r: 2, u: 'chest:2', b: 'Row\t\tw\t50x8', ...more });
const raw = (more: object = {}) => ({
  state: 'on',
  me: ME,
  gym: 'Iron House',
  branches: 1,
  list: [[11, 1, 2, [7, 8]], [12, 1, 0, []]],
  posts: [post(11), post(12)],
  people: [
    [7, 'Asha R.', null, 2],
    [8, 'Rahul S.', null, null],
  ],
  photos: [[7, 2, '/9j/4AAQ\nSkZJ']],
  morePhotos: false,
  more: true,
  count: 12,
  notice: [{ k: 'removed', by: 'gym', name: 'Push 1', day: '2026-12-20' }],
  ...more,
});
const on = (more: object = {}): FeedOnAnswer => {
  const a = feedAnswerFrom(raw(more));
  if (a?.state !== 'on') throw new Error('not an answer of a member who shares');
  return a;
};
const ids = (f: { posts: { id: number }[] }) => f.posts.map((p) => p.id);

describe('the answer of member_feed', () => {
  it('state on: every part is read', () => {
    const a = on();
    expect(a.me).toEqual(ME);
    expect(a.posts[0]).toEqual({ id: 11, person: 8, v: 1, day: '2026-12-28', name: 'Push 11', minutes: 52, kg: 4250, records: 2, muscles: 'chest:2', body: 'Row\t\tw\t50x8', showAt: null });
    expect(a.people[1]).toEqual({ person: 8, name: 'Rahul S.', branch: null, photoV: null });
    expect(a.photos).toEqual([{ person: 7, v: 2, data: '/9j/4AAQSkZJ' }]);
    expect(a.notice).toEqual([{ by: 'gym', name: 'Push 1', day: '2026-12-20' }]);
    expect([a.gym, a.count, a.more, a.morePhotos, a.branches]).toEqual(['Iron House', 12, true, false, 1]);
    expect(on({ posts: [post(11, 1, '2026-12-28', { w: '2026-12-28T22:00' })] }).posts[0]!.showAt).toBe('2026-12-28T22:00');
  });

  it('state off and the closed states', () => {
    expect(feedAnswerFrom({ state: 'off', gym: 'Iron House', count: 3, name: 'Asha R.', branch: null })).toEqual({ state: 'off', gym: 'Iron House', count: 3, name: 'Asha R.', branch: null });
    for (const state of ['hold', 'gym_off', 'no_list', 'verify', 'shared', 'not_on_list', 'minor', 'stopped', 'no_plan', 'ended']) {
      expect(feedAnswerFrom({ state, gym: 'Iron House' })).toEqual({ state, gym: 'Iron House' });
    }
  });

  it('a broken answer gives null', () => {
    const broken = [null, undefined, 'x', 5, [], {}, { state: 'new_state', gym: 'x' }, raw({ me: null }), raw({ list: null }), raw({ posts: 'x' }), raw({ people: {} })];
    for (const b of broken) expect(feedAnswerFrom(b), JSON.stringify(b)).toBeNull();
  });

  it('one broken post, person or photo is left out, the rest stays', () => {
    const a = on({ posts: [post(11), { id: 'x' }, post(12, 1, 'soon')], people: [[0], [8, 'Rahul S.']], photos: [[7, 2, 'aGVsbG8='], [7, 2, '/9j/AAAA']] });
    expect(ids(a)).toEqual([11]);
    expect(a.people).toHaveLength(1);
    expect(a.photos).toHaveLength(1);
  });
});

describe('an answer goes into the feed on the phone', () => {
  it('replaces, adds and drops posts: the feed equals the list of the server, in its order', () => {
    const first = putFeedAnswer(null, on());
    expect(ids(first)).toEqual([11, 12]);
    // 13 is new, 11 was edited, 12 is gone.
    const next = putFeedAnswer(first, on({ list: [[13, 1, 0, []], [11, 2, 5, [8]]], posts: [post(13), post(11, 2, '2026-12-28', { n: 'Edited' })] }));
    expect(ids(next)).toEqual([13, 11]);
    expect(next.posts[1]).toMatchObject({ v: 2, name: 'Edited', likes: 5, likers: [8] });
  });

  it('a post the phone has already comes without content: the content stays, the likes are new', () => {
    const next = putFeedAnswer(putFeedAnswer(null, on()), on({ list: [[12, 1, 3, [7]]], posts: [] }));
    expect(next.posts).toEqual([expect.objectContaining({ id: 12, name: 'Push 12', likes: 3, likers: [7] })]);
  });

  it('an old version is never shown as the new one', () => {
    expect(putFeedAnswer(putFeedAnswer(null, on()), on({ list: [[12, 2, 0, []]], posts: [] })).posts).toEqual([]);
  });

  it('a person who is gone from the answer is gone from the phone', () => {
    const next = putFeedAnswer(putFeedAnswer(null, on()), on({ people: [[7, 'Asha R.', null, 2]] }));
    expect(Object.keys(next.people)).toEqual(['7']);
  });

  it('an older page goes under the open feed, no post two times', () => {
    const open = addFeedPage(putFeedAnswer(null, on()), on({ list: [[12, 1, 0, []], [10, 1, 0, []]], posts: [post(12), post(10, 1, '2026-12-27')], people: [[9, 'Dev K.']], more: false }));
    expect(ids(open)).toEqual([11, 12, 10]);
    expect(open.more).toBe(false);
    expect(Object.keys(open.people).sort()).toEqual(['7', '8', '9']);
  });

  it('the question names what the phone has; an older page asks under the final post', () => {
    const have = putFeedAnswer(null, on());
    expect(feedAskFrom(null, [])).toEqual({ posts: [], faces: [] });
    expect(feedAskFrom(have, [[7, 2]])).toEqual({ posts: [[11, 1], [12, 1]], faces: [[7, 2]] });
    expect(feedAskFrom(have, [], true)).toEqual({ before: ['2026-12-28', 12], posts: [], faces: [] });
  });

  it('likes: the own one, and the names of the others that the phone knows', () => {
    const f = putFeedAnswer(null, on());
    expect(f.posts.map((p) => likedByMe(p, f.me))).toEqual([true, false]);
    expect(likerNames({ likers: [8, 7, 99] }, f.people, f.me)).toEqual(['Rahul S.']);
  });
});

describe('the answers of the other calls', () => {
  it('member_feed_person', () => {
    const person = { person: 8, name: 'Rahul S.', branch: null, photoV: 1, line: 'Hi' };
    expect(feedPersonFrom({ state: 'on', person, sum: '3,1,0;2026-12-28;1,52,400,8', months: [['2026-12', 12], ['soon', 2], ['2026-11', 0], 'x'], list: [[11, 1, 0, []]], posts: [post(11)], people: [], photos: [], more: false })).toMatchObject({
      state: 'on',
      person,
      sum: '3,1,0;2026-12-28;1,52,400,8',
      months: { '2026-12': 12 },
      posts: [{ id: 11 }],
      more: false,
    });
    // A phone that sent no numbers yet, and an older page.
    expect(feedPersonFrom({ state: 'on', person, list: [], posts: [] })).toMatchObject({ sum: null, months: {} });
    expect(feedPersonFrom({ state: 'closed' })).toEqual({ state: 'closed' });
    for (const b of [null, {}, { state: 'on', person: {}, list: [], posts: [] }, { state: 'on', person, list: null, posts: [] }]) expect(feedPersonFrom(b)).toBeNull();
  });

  it('member_feed_me', () => {
    expect(feedMeFrom({ me: ME })).toEqual(ME);
    expect(feedMeFrom({ me: { ...ME, photoV: null, line: null, likesPush: false } })).toMatchObject({ photoV: null, line: null, likesPush: false });
    expect(feedMeFrom({})).toBeNull();
  });

  it('member_feed_send', () => {
    const done = [['w1', 'ok', 11, 1, '2026-12-28T22:00'], ['w2', 'old', null, null, null], ['w3', 'strange', null, null, null]];
    expect(feedSendFrom({ done, now: '2026-12-28T16:30:05Z' })).toEqual({
      done: [
        { id: 'w1', result: 'ok', post: 11, v: 1, showAt: '2026-12-28T22:00' },
        { id: 'w2', result: 'old', post: null, v: null, showAt: null },
      ],
      now: Date.parse('2026-12-28T16:30:05Z'),
    });
    expect(feedSendFrom({ done: 'x' })).toBeNull();
  });
});

describe('when gym mates see a post', () => {
  it('the first of 10:00, 15:00 and 22:00 in India that is at least 1 hour away', () => {
    const cases: [string, string][] = [
      ['2026-12-28T08:59', '2026-12-28T10:00'],
      ['2026-12-28T09:00', '2026-12-28T10:00'],
      ['2026-12-28T09:01', '2026-12-28T15:00'],
      ['2026-12-28T14:01', '2026-12-28T22:00'],
      ['2026-12-28T21:00', '2026-12-28T22:00'],
      ['2026-12-28T21:01', '2026-12-29T10:00'],
      ['2026-12-28T23:30', '2026-12-29T10:00'],
      ['2026-12-29T00:10', '2026-12-29T10:00'],
    ];
    for (const [saved, seen] of cases) expect(feedShowAt(Date.parse(`${saved}:00+05:30`)), saved).toBe(seen);
  });
});
