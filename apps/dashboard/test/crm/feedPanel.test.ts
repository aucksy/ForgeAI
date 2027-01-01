/** R-1402 (openspec gym-feed, 1.13): the page "Gym feed" reads the server's answers, and its words. */
import { describe, expect, it } from 'vitest';

import {
  answerBy,
  beforeOf,
  feedErrorWords,
  feedFrom,
  isStopped,
  offWords,
  photoSrc,
  keep,
  postNumbers,
  reasonWords,
  removedWords,
  reportedLines,
  sharingWords,
  stopReason,
  stoppedFrom,
  stoppedWords,
  timeWords,
  withMore,
  type FeedReport,
} from '../../src/crm/logic/feedPanel';

const who = { gym: 'g1', roster: 'm1', name: 'Ravi K', branch: null };
const post = (id: number, more = {}) => ({ ...who, id, person: 1, day: '2026-12-30', workout: 'Push day', min: 65, kg: 4250.4, likes: 3, ...more });
const report = (more = {}) => ({ ...who, id: 7, kind: 'post', post: 1, reason: 'rude', copy: { name: 'Ravi K', workout: 'Push day', ex: ['My curl', 5, ''] }, photo: null, on: '2026-12-31', state: 'open', decision: null, ...more });
const answer = (more = {}) => ({
  canStop: true, on: true, offAt: null, sharing: 14, members: 120, reports: [report()], posts: [post(2), post(1)], more: false,
  removed: [{ ...post(9), on: '2026-12-31', by: 'gym', who: 'Sunita' }], photos: [[1, '/9j/AAAA']], stopped: [{ ...who, reason: 'Rude words', by: 'gym', who: 'Ramesh', on: '2026-12-31' }], ...more,
});

describe('owner_feed answer', () => {
  it('a full answer is read, value by value', () => {
    const f = feedFrom(answer())!;
    expect([f.canStop, f.on, f.offAt, f.sharing, f.members, f.more]).toEqual([true, true, null, 14, 120, false]);
    expect(f.posts[0]).toEqual(post(2));
    expect(f.reports[0]).toMatchObject({ id: 7, kind: 'post', reason: 'rude', workout: 'Push day', exercises: ['My curl'], state: 'open' });
    expect(f.removed[0]).toMatchObject({ id: 9, by: 'gym', who: 'Sunita', on: '2026-12-31' });
    expect(f.photos.get(1)).toBe('data:image/jpeg;base64,/9j/AAAA');
    expect(isStopped(f, who)).toBe(true);
    expect(isStopped(f, { gym: 'g2', roster: 'm1' })).toBe(false);
  });

  it('the desk: no right to stop, and no list of stopped members', () => {
    const f = feedFrom(answer({ canStop: false, stopped: [] }))!;
    expect([f.canStop, f.stopped]).toEqual([false, []]);
  });

  it('odd values: a broken line is left out, a broken answer is null, and nothing throws', () => {
    for (const odd of [null, undefined, 0, 'x', [], {}, { on: true }, { posts: [], on: 'yes' }]) expect(feedFrom(odd)).toBeNull();
    const f = feedFrom(answer({
      sharing: -3, members: 'many', offAt: '2026-02-31', canStop: 'yes', stopped: null,
      posts: [null, 5, post(0), post(3, { day: 'soon' }), post(4, { roster: '' }), post(5, { min: null, kg: 'x', likes: -1, workout: ' ' })],
      reports: [report({ kind: 'page' }), report({ reason: 'new', copy: null, photo: '<svg>' })],
      removed: 'none', photos: [[1], 'x', [2, 'AAAA'], [0, '/9j/AAAA']],
    }))!;
    expect([f.sharing, f.members, f.offAt, f.canStop, f.stopped, f.removed]).toEqual([0, 0, null, false, [], []]);
    expect(f.posts).toEqual([post(5, { min: 0, kg: 0, likes: 0, workout: 'Workout' })]);
    expect(f.reports).toHaveLength(1);
    expect(f.reports[0]).toMatchObject({ reason: 'other', workout: null, exercises: [], photo: null });
    expect(f.photos.size).toBe(0);
    expect(stoppedFrom([{ ...who, by: 'hq' }, {}])).toMatchObject([{ reason: '', by: 'hq', on: null }]);
  });

  it('only a small JPEG becomes a picture', () => {
    expect(photoSrc('/9j/AA+/=')).toBe('data:image/jpeg;base64,/9j/AA+/=');
    for (const odd of [null, '', 'PHN2Zz4=', '/9j/" onerror="x', 5]) expect(photoSrc(odd)).toBeNull();
  });

  it('"Show more" adds the next page once, and asks behind the end', () => {
    const a = feedFrom(answer({ posts: [post(3), post(2)], more: true }))!;
    const b = feedFrom(answer({ posts: [post(2), post(1, { person: 2 })], photos: [[2, '/9j/BBBB']] }))!;
    expect(beforeOf(a)).toEqual(['2026-12-30', '2']);
    const both = withMore(a, b);
    expect(both.posts.map((p) => p.id)).toEqual([3, 2, 1]);
    expect([...both.photos.keys()]).toEqual([1, 2]);
    expect(both.more).toBe(false);
    expect(beforeOf({ posts: [] })).toBeNull();
  });
});

describe('the words of each state', () => {
  const r = (more: object): FeedReport => feedFrom(answer({ reports: [report(more)] }))!.reports[0]!;

  it('how many share', () => {
    expect(sharingWords({ sharing: 14, members: 120 })).toBe('14 of 120 members in the app share their workouts');
    expect(sharingWords({ sharing: 1, members: 120 })).toBe('1 of 120 members in the app shares their workouts');
    expect(sharingWords({ sharing: 13, members: 12 })).toBe('13 of 13 members in the app share their workouts');
  });

  it('a report: the reason and what was reported, for a workout and for a person', () => {
    expect(['rude', 'photo', 'pretend', 'other'].map((x) => reasonWords(x as FeedReport['reason']))).toEqual(['Rude or sexual', 'The photo is not okay', 'Pretends to be someone else', 'Something else']);
    expect(reportedLines(r({}))).toEqual(['Workout: “Push day”', 'Exercise names that the member wrote: My curl']);
    expect(reportedLines(r({ kind: 'person', copy: { line: 'Call me' }, photo: '/9j/AAAA' }))).toEqual(['Profile photo and name', 'Profile line: “Call me”']);
    expect(reportedLines(r({ kind: 'person', copy: {} }))).toEqual(['Profile name']);
  });

  it('until when to answer: the next day, now, and late; nothing for an answered one', () => {
    const by = (on: string | null, state: 'open' | 'hq' = 'open') => answerBy({ on, state }, '2026-12-31');
    expect(by('2026-12-31')).toBe(`Please answer by ${keep('1 Jan')}.`);
    expect([by('2026-12-30'), by('2026-12-29'), by('2026-12-29', 'hq'), by(null)]).toEqual(['Please answer now.', 'The 24 hours are over. Please answer now.', '', '']);
  });

  it('a workout: time, kilos and likes; a 0 is left out; a narrow phone breaks it only after a dot', () => {
    expect([timeWords(0), timeWords(45), timeWords(60), timeWords(65)]).toEqual(['', '45 min', '1 h', '1 h 5 min']);
    expect(postNumbers({ min: 65, kg: 104250.4, likes: 3 }).split(' ')).toEqual(['1 h 5 min ·', '1,04,250 kg lifted ·', '3 likes'].map(keep));
    expect(postNumbers({ min: 45, kg: 0, likes: 1 })).toBe(`${keep('45 min ·')} ${keep('1 like')}`);
    expect(postNumbers({ min: 0, kg: 0, likes: 0 })).toBe('');
  });

  it('who removed or stopped, and when; never a person of MettleUp', () => {
    expect(removedWords({ by: 'gym', who: 'Sunita', on: '2026-12-28' })).toBe(`Removed by Sunita on ${keep('28 Dec')}`);
    expect(removedWords({ by: 'gym', who: null, on: '2026-12-28' })).toBe(`Removed on ${keep('28 Dec')}`);
    expect(removedWords({ by: 'gym', who: null, on: null })).toBe('Removed');
    expect(removedWords({ by: 'hq', who: 'MettleUp', on: '2026-12-28' })).toBe('Removed by MettleUp. Only MettleUp can put it back.');
    expect(stoppedWords({ by: 'gym', who: 'Ramesh', on: '2026-12-28' })).toBe(`Stopped by Ramesh on ${keep('28 Dec')}`);
    expect(stoppedWords({ by: 'hq', who: 'MettleUp', on: null })).toBe('Stopped by MettleUp. Only MettleUp can allow them again.');
  });

  it('off: the day when the posts go, 30 days on; closed by MettleUp has its own words', () => {
    expect(offWords({ offAt: '2026-12-15' })).toBe(`The Gym feed is off. Posts will be deleted on ${keep('14 Jan')}.`);
    expect(offWords({ offAt: null })).toMatch(/^MettleUp has closed the Gym feed for all gyms/);
  });

  it('the reason of a stop: 3 to 200 letters, without extra spaces', () => {
    expect([stopReason('  no '), stopReason(' a  b '), stopReason('ab'), stopReason('x'.repeat(200))?.length, stopReason('x'.repeat(201))]).toEqual([null, 'a b', null, 200, null]);
  });

  it('a refusal of the feed has its own words; any other has none', () => {
    for (const code of ['OWNER_ONLY', 'NOT_ALLOWED', 'DECIDED', 'BY_METTLEUP', 'TOO_LATE']) expect(feedErrorWords(new Error(code)), code).toBeTruthy();
    expect(feedErrorWords({ message: 'DECIDED' })).toMatch(/answered this report already/);
    expect(feedErrorWords(new Error('Failed to fetch'))).toBeNull();
    expect(feedErrorWords(null)).toBeNull();
  });
});
