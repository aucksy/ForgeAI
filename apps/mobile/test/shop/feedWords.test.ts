/**
 * F153 Gym feed, task 2.2: every word of the feed (design D2.4 and D2.5).
 * Serves "feed with posts", "names behind the likes", "member with pounds".
 */
import { describe, expect, it } from 'vitest';

import * as W from '@/shop/feed/feedWords';
import type { FeedClosedState, FeedSet } from '@/shop/feed/feedTypes';
import { BANNED_MEMBER_WORDS } from '@/lib/words';

const NOW = new Date(2026, 11, 28, 18, 40).getTime();
/** A moment of this phone's clock, written as the server writes it (Indian time). */
const india = (d: Date): string => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 16);
const TONIGHT = india(new Date(2026, 11, 28, 22, 0));
const TOMORROW = india(new Date(2026, 11, 29, 10, 0));
const set = (more: Partial<FeedSet>): FeedSet => ({ mark: null, load: 'none', kg: 0, reps: 0, sec: 0, metres: 0, ...more });

describe('counts: 0, 1, 2', () => {
  it('how many share, under the switch and under the ranking', () => {
    expect([0, 1, 2, 12].map((n) => W.sharingCount(n, 'Iron House'))).toEqual([
      'Be the first at Iron House to share.',
      '1 person at Iron House shares workouts.',
      '2 people at Iron House share their workouts.',
      '12 people at Iron House share their workouts.',
    ]);
  });
  it('what a person gives: with and without a photo', () => {
    expect(W.theySee(true)).toMatch(/^They see: your name, photo and bio, the totals and chart of your Profile, /);
    expect(W.theySee(false)).toMatch(/^They see: your name and bio, /);
  });
  it('"See all" only when there is more than the post shows', () => {
    expect([0, 1, 3, 4, 12].map(W.seeAll)).toEqual([null, null, null, 'See all 4 exercises', 'See all 12 exercises']);
  });
});

describe('Liked by', () => {
  it('the others: 1, 2 and 3 names', () => {
    expect(W.likedBy([], 0, false)).toBeNull();
    expect(W.likedBy(['Asha R.'], 1, false)).toBe('Liked by Asha R.');
    expect(W.likedBy(['Asha R.', 'Rahul S.'], 2, false)).toBe('Liked by Asha R. and Rahul S.');
    expect(W.likedBy(['Asha R.', 'Rahul S.', 'Dev K.'], 3, false)).toBe('Liked by Asha R. and 2 others');
  });
  it('the reader is one of them', () => {
    expect(W.likedBy([], 1, true)).toBe('Liked by you');
    expect(W.likedBy(['Asha R.'], 2, true)).toBe('Liked by you and Asha R.');
    expect(W.likedBy(['Asha R.', 'Rahul S.'], 3, true)).toBe('Liked by you and 2 others');
  });
  it('names the phone does not know are counted', () => {
    expect(W.likedBy(['Asha R.'], 2, false)).toBe('Liked by Asha R. and 1 other');
    expect(W.likedBy([], 1, false)).toBe('Liked by 1 person');
    expect(W.likedBy([], 3, false)).toBe('Liked by 3 people');
    expect(W.likedBy([], 2, true)).toBe('Liked by you and 1 other');
  });
});

describe('the numbers and lines of a post', () => {
  const post = { minutes: 52, kg: 4250, records: 2 };
  it('Time, Total kg lifted, Records; pounds say "Total lb lifted" (F680)', () => {
    expect(W.postStats(post, 'metric')).toEqual([
      { label: 'Time', value: '52 min' },
      { label: 'Total kg lifted', value: '4,250' },
      { label: 'Records', value: '2' },
    ]);
    expect(W.postStats(post, 'imperial')[1]).toEqual({ label: 'Total lb lifted', value: '9,370' });
    expect([W.noBodyWeight('metric'), W.noBodyWeight('imperial')]).toEqual(['Total kg lifted does not count body weight.', 'Total lb lifted does not count body weight.']);
  });
  it('one record is a "Record"', () => {
    expect(W.postStats({ ...post, records: 1 }, 'metric')[2]).toEqual({ label: 'Record', value: '1' });
  });
  it('a number that is 0 is left out', () => {
    expect(W.postStats({ minutes: 30, kg: 0, records: 0 }, 'metric').map((s) => s.label)).toEqual(['Time']);
  });
  it('at most 3 short lines, "1 set" and "3 sets"', () => {
    const e = (name: string, n: number) => ({ name, key: null, kind: 'w' as const, sets: Array.from({ length: n }, () => set({ load: 'bar', kg: 50, reps: 8 })) });
    expect(W.postLines([e('Bench Press (Barbell)', 3), e('Row', 1), e('Curl', 2), e('Dip', 2)])).toEqual([
      { sets: '3 sets', name: 'Bench Press (Barbell)' },
      { sets: '1 set', name: 'Row' },
      { sets: '2 sets', name: 'Curl' },
    ]);
  });
});

describe('days and times', () => {
  it('when gym mates see a post, in the way the phone writes a time', () => {
    expect(W.seenLine(TONIGHT, NOW, true)).toBe('Gym mates see it at 22:00');
    expect(W.seenLine(TONIGHT, NOW, false)).toBe('Gym mates see it at 10:00\u00a0pm');
    expect(W.seenLine(TOMORROW, NOW, false)).toBe('Gym mates see it tomorrow at 10:00\u00a0am');
    expect(W.finishLine(TONIGHT, NOW, false)).toBe('In the Gym feed at 10:00\u00a0pm');
    expect(W.finishLine(TOMORROW, NOW, true)).toBe('In the Gym feed tomorrow at 10:00');
    expect(W.showTime(india(new Date(2026, 11, 30, 10, 0)), NOW, true)).toBe('on 30 Dec at 10:00');
  });
  it('no line when they see it already, or when there is no time', () => {
    expect(W.seenLine(india(new Date(2026, 11, 28, 15, 0)), NOW, true)).toBeNull();
    expect(W.seenLine(null, NOW, true)).toBeNull();
    expect(W.finishLine('soon', NOW, true)).toBeNull();
  });
  it('the kept feed says how old it is', () => {
    expect(W.offlineLine(NOW, true)).toBe('No internet. As of 28 Dec, 18:40.');
  });
  it('a removed workout is named with the date of its card', () => {
    expect(W.removedWhich('Push 1', '2026-12-28')).toBe('Push 1, Monday, 28 Dec 2026');
  });
});

describe('names in a sentence', () => {
  it('a name with a full stop gets no second one', () => {
    expect(W.blockAsk('Asha R.')).toEqual({ title: 'Block Asha R.?', body: 'You will not see each other in Feed and in the ranking. We do not tell Asha R. You can unblock them in Gym feed settings.' });
    expect(W.blockAsk('Asha').body).toContain('We do not tell Asha. You can unblock them');
  });
});

const STATES: FeedClosedState[] = ['hold', 'gym_off', 'no_list', 'verify', 'shared', 'not_on_list', 'minor', 'stopped', 'no_plan', 'ended'];

describe('the closed states', () => {
  it('each has words and a next step; a gym without a feed has no page', () => {
    for (const s of STATES) {
      const w = W.closedWords(s, true);
      if (s === 'gym_off' || s === 'no_list') expect(w, s).toBeNull();
      else expect(w!.buttons.length, s).toBeGreaterThan(0);
    }
  });
  it('"Stop sharing" during a hold only for a member who shared', () => {
    expect(W.closedWords('hold', true)!.buttons.map((b) => b.action)).toEqual(['off']);
    expect(W.closedWords('hold', false)!.buttons).toEqual([]);
  });
});

describe('the rules for words, over every text of the feed', () => {
  /** Every function of feedWords with its texts; a new function without a line here fails. */
  const said: Record<string, unknown> = {
    sharesCaption: [W.sharesCaption(true), W.sharesCaption(false)],
    sharingCount: [0, 1, 2].map((n) => W.sharingCount(n, 'Iron House')),
    theySee: [true, false].map(W.theySee),
    likedBy: [1, 2, 3].flatMap((n) => [W.likedBy(['Asha R.'], n, false), W.likedBy([], n, true)]),
    noBodyWeight: [W.noBodyWeight('metric'), W.noBodyWeight('imperial')],
    postStats: [W.postStats({ minutes: 52, kg: 90, records: 1 }, 'metric'), W.postStats({ minutes: 52, kg: 90, records: 1 }, 'imperial')],
    postLines: W.postLines([{ name: 'Row', key: null, kind: 'r', sets: [set({ reps: 5 })] }]),
    seeAll: W.seeAll(12),
    showTime: W.showTime(TOMORROW, NOW, true),
    seenLine: W.seenLine(TOMORROW, NOW, true),
    finishLine: W.finishLine(TOMORROW, NOW, true),
    offlineLine: W.offlineLine(NOW, true),
    blockName: W.blockName('Asha R.'),
    blockToo: W.blockToo('Asha R.'),
    blockAsk: W.blockAsk('Asha R.'),
    removedLine: [W.removedLine('gym'), W.removedLine('hq')],
    removedWhich: W.removedWhich('Push 1', '2026-12-20'),
    firstAtGym: W.firstAtGym('Iron House'),
    closedWords: STATES.map((s) => W.closedWords(s, true)),
  };
  /** Only these say a clock time: when gym mates see a post, and how old the kept feed is. */
  const CLOCK = ['showTime', 'seenLine', 'finishLine', 'offlineLine'];

  const textsOf = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(textsOf) : []);
  const all = [...Object.entries(said), ['FEED_WORDS', W.FEED_WORDS] as const].flatMap(([from, v]) => textsOf(v).map((text) => ({ from, text })));

  it('every function is in the list', () => {
    const fns = Object.entries(W).filter(([, v]) => typeof v === 'function').map(([k]) => k);
    expect(Object.keys(said).sort()).toEqual(fns.sort());
    expect(all.length).toBeGreaterThan(90);
  });

  it('no text holds a word that a member must never read', () => {
    const never = [...BANNED_MEMBER_WORDS.map((b) => b.re), /volume/i, /session/i, /leaderboard/i, /\blast\b/i, /\btoday\b/i, /\bcheck/i, /^(ok|yes)$/i];
    for (const { from, text } of all) for (const re of never) expect(re.test(text), `${from}: "${text}" has ${re}`).toBe(false);
  });

  it('no hour of a workout: a clock time stands only in the lines about when gym mates see it', () => {
    // The three times of the day at which new workouts show, under the ranking and in an empty feed: nobody's hour.
    expect(W.FEED_WORDS.ranking.times).toBe('Gym mates see new workouts at 10:00 am, 3:00 pm and 10:00 pm.');
    expect(W.FEED_WORDS.state.noPosts).toBe('New workouts show here at 10:00 am, 3:00 pm and 10:00 pm.');
    const times: string[] = [W.FEED_WORDS.ranking.times, W.FEED_WORDS.state.noPosts];
    for (const { from, text } of all) if (!CLOCK.includes(from) && !times.includes(text)) expect(text, from).not.toMatch(/\d{1,2}:\d{2}|\b\d{1,2} ?[ap]m\b/i);
  });

  it('no text is empty, has a double full stop or a gap', () => {
    for (const { from, text } of all) {
      expect(text.trim(), from).toBe(text);
      expect(text, from).not.toMatch(/^$|\.\.|undefined|null|NaN| {2}/);
    }
  });
});
