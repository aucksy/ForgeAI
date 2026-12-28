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
  it('the first page', () => {
    expect([0, 1, 2, 12].map((n) => W.firstPageCount(n, 'Iron House'))).toEqual([
      'Be the first at Iron House to share.',
      '1 person at Iron House shares workouts.',
      '2 people at Iron House share their workouts.',
      '12 people at Iron House share their workouts.',
    ]);
  });
  it('the line over the feed', () => {
    expect([0, 1, 2].map(W.sharingCount)).toEqual(['Nobody shares yet', '1 person shares', '2 people share']);
  });
  it('"See all" only when there is more than the post shows', () => {
    expect([0, 1, 3, 4, 12].map(W.seeAll)).toEqual([null, null, null, 'See all 4 exercises', 'See all 12 exercises']);
  });
});

describe('Liked by', () => {
  it('1, 2 and 3 names', () => {
    expect(W.likedBy([], 0)).toBeNull();
    expect(W.likedBy(['Asha R.'], 1)).toBe('Liked by Asha R.');
    expect(W.likedBy(['Asha R.', 'Rahul S.'], 2)).toBe('Liked by Asha R. and Rahul S.');
    expect(W.likedBy(['Asha R.', 'Rahul S.', 'Dev K.'], 3)).toBe('Liked by Asha R. and 2 others');
  });
  it('names the phone does not know are counted', () => {
    expect(W.likedBy(['Asha R.'], 2)).toBe('Liked by Asha R. and 1 other');
    expect(W.likedBy([], 1)).toBe('Liked by 1 person');
    expect(W.likedBy([], 3)).toBe('Liked by 3 people');
  });
});

describe('the numbers and lines of a post', () => {
  const post = { minutes: 52, kg: 4250, records: 2 };
  it('Time, Kg lifted, Records; pounds say "Lb lifted"', () => {
    expect(W.postStats(post, 'metric')).toEqual([
      { label: 'Time', value: '52 min' },
      { label: 'Kg lifted', value: '4,250' },
      { label: 'Records', value: '2' },
    ]);
    expect(W.postStats(post, 'imperial')[1]).toEqual({ label: 'Lb lifted', value: '9,370' });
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
  it('each kind of set, in kg and in pounds', () => {
    expect(W.setText(set({ load: 'bar', kg: 12.5, reps: 10 }), 'metric')).toBe('12.5 kg × 10');
    expect(W.setText(set({ load: 'bar', kg: 100, reps: 5 }), 'imperial')).toBe('220.5 lb × 5');
    expect(W.setText(set({ load: 'added', kg: 10, reps: 8 }), 'metric')).toBe('+10 kg × 8');
    expect(W.setText(set({ load: 'help', kg: 20, reps: 8 }), 'metric')).toBe('assist 20 kg × 8');
    expect(W.setText(set({ reps: 12 }), 'metric')).toBe('12 reps');
    expect(W.setText(set({ reps: 1 }), 'metric')).toBe('1 rep');
    expect(W.setText(set({ sec: 90 }), 'metric')).toBe('1 min 30 s');
    expect(W.setText(set({ metres: 500 }), 'metric')).toBe('500 m');
    expect(W.setText(set({ metres: 5250 }), 'metric')).toBe('5.25 km');
    expect(W.setText(set({ metres: 5250 }), 'imperial')).toBe('3.26 mi');
    expect([W.setMark({ mark: 'warmup' }), W.setMark({ mark: 'drop' }), W.setMark({ mark: null })]).toEqual(['Warm-up', 'Drop set', null]);
  });
});

describe('days and times', () => {
  it('a day heading is the date, also for the present day', () => {
    expect(W.dayHeading('2026-12-28')).toBe('Monday, 28 December');
    expect(W.dayHeading('2027-01-03')).toBe('Sunday, 3 January');
  });
  it('when gym mates see a post, in the way the phone writes a time', () => {
    expect(W.seenFrom(TONIGHT, NOW, true)).toBe('Gym mates see this from 22:00');
    expect(W.seenFrom(TONIGHT, NOW, false)).toBe('Gym mates see this from 10:00\u00a0pm');
    expect(W.seenFrom(TOMORROW, NOW, true)).toBe('Gym mates see this from 10:00 tomorrow');
    expect(W.finishLine(TONIGHT, NOW, true)).toBe('Your gym mates will see this workout from 22:00.');
    expect(W.finishLine(TOMORROW, NOW, true)).toBe('Your gym mates will see this workout from 10:00 tomorrow.');
  });
  it('no line when they see it already, or when there is no time', () => {
    expect(W.seenFrom(india(new Date(2026, 11, 28, 15, 0)), NOW, true)).toBeNull();
    expect(W.seenFrom(null, NOW, true)).toBeNull();
    expect(W.finishLine('soon', NOW, true)).toBeNull();
  });
  it('the kept feed says how old it is', () => {
    expect(W.offlineLine(NOW, true)).toBe('No internet. As of 28 Dec, 18:40.');
  });
  it('the weeks of a profile', () => {
    expect(W.sharesSince('2026-12-14')).toBe('Shares since 14 Dec');
    expect(W.weekLabel({ from: '2026-12-14', minutes: 190, shared: true })).toBe('Week of 14 December, 3 hours 10 minutes');
    expect(W.weekLabel({ from: '2026-12-14', minutes: 61, shared: true })).toBe('Week of 14 December, 1 hour 1 minute');
    expect(W.weekLabel({ from: '2026-12-14', minutes: 0, shared: true })).toBe('Week of 14 December, no workouts');
    expect(W.weekLabel({ from: '2026-12-14', minutes: 0, shared: false })).toBe('Week of 14 December, not shared yet');
  });
});

describe('names in a sentence', () => {
  it('a name with a full stop gets no second one', () => {
    expect(W.blockAsk('Asha R.')).toEqual({ title: 'Block Asha R.?', body: 'You will not see each other in the Gym feed. We do not tell Asha R.' });
    expect(W.blockAsk('Asha').body).toMatch(/tell Asha\.$/);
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
  it('"Turn the Gym feed off" during a hold only for a member who shared', () => {
    expect(W.closedWords('hold', true)!.buttons.map((b) => b.action)).toEqual(['off']);
    expect(W.closedWords('hold', false)!.buttons).toEqual([]);
  });
});

describe('the rules for words, over every text of the feed', () => {
  /** Every function of feedWords with its texts; a new function without a line here fails. */
  const said: Record<string, unknown> = {
    firstPageCount: [0, 1, 2].map((n) => W.firstPageCount(n, 'Iron House')),
    sharingCount: [0, 1, 2].map(W.sharingCount),
    dayHeading: W.dayHeading('2026-12-28'),
    likedBy: [1, 2, 3].map((n) => W.likedBy(['Asha R.'], n)),
    postStats: [W.postStats({ minutes: 52, kg: 90, records: 1 }, 'metric'), W.postStats({ minutes: 52, kg: 90, records: 1 }, 'imperial')],
    postLines: W.postLines([{ name: 'Row', key: null, kind: 'r', sets: [set({ reps: 5 })] }]),
    seeAll: W.seeAll(12),
    setText: [W.setText(set({ load: 'help', kg: 20, reps: 8 }), 'metric'), W.setText(set({ sec: 3700 }), 'metric')],
    setMark: [W.setMark({ mark: 'warmup' }), W.setMark({ mark: 'drop' })],
    showTime: W.showTime(TOMORROW, NOW, true),
    seenFrom: W.seenFrom(TOMORROW, NOW, true),
    finishLine: W.finishLine(TOMORROW, NOW, true),
    offlineLine: W.offlineLine(NOW, true),
    sharesSince: W.sharesSince('2026-12-14'),
    weekLabel: [true, false].map((shared) => W.weekLabel({ from: '2026-12-14', minutes: 0, shared })),
    blockName: W.blockName('Asha R.'),
    blockToo: W.blockToo('Asha R.'),
    blockAsk: W.blockAsk('Asha R.'),
    removedLine: [W.removedLine('gym'), W.removedLine('hq')],
    removedWhich: W.removedWhich('Push 1', '2026-12-20'),
    firstAtGym: W.firstAtGym('Iron House'),
    closedWords: STATES.map((s) => W.closedWords(s, true)),
  };
  /** Only these say a clock time: when gym mates see a post, and how old the kept feed is. */
  const CLOCK = ['showTime', 'seenFrom', 'finishLine', 'offlineLine'];

  const textsOf = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(textsOf) : []);
  const all = [...Object.entries(said), ['FEED_WORDS', W.FEED_WORDS] as const].flatMap(([from, v]) => textsOf(v).map((text) => ({ from, text })));

  it('every function is in the list', () => {
    const fns = Object.entries(W).filter(([, v]) => typeof v === 'function').map(([k]) => k);
    expect(Object.keys(said).sort()).toEqual(fns.sort());
    expect(all.length).toBeGreaterThan(100);
  });

  it('no text holds a word that a member must never read', () => {
    const never = [...BANNED_MEMBER_WORDS.map((b) => b.re), /volume/i, /session/i, /leaderboard/i, /\blast\b/i, /\btoday\b/i, /\bcheck/i, /^(ok|yes)$/i];
    for (const { from, text } of all) for (const re of never) expect(re.test(text), `${from}: "${text}" has ${re}`).toBe(false);
  });

  it('no hour of a workout: a clock time stands only in the four lines that are about the feed', () => {
    for (const { from, text } of all) if (!CLOCK.includes(from)) expect(text, from).not.toMatch(/\d{1,2}:\d{2}|\b\d{1,2} ?[ap]m\b/i);
  });

  it('no text is empty, has a double full stop or a gap', () => {
    for (const { from, text } of all) {
      expect(text.trim(), from).toBe(text);
      expect(text, from).not.toMatch(/^$|\.\.|undefined|null|NaN| {2}/);
    }
  });
});
