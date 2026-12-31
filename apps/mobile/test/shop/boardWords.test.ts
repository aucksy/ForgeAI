/**
 * R-133: every word a member reads about the gym leaderboard (src/shop/boardWords.ts): rank text,
 * the You line, the challenge lines, units, and the member-words rules (no "volume", "session",
 * "PR" or "sync").
 */
import { describe, expect, it } from 'vitest';

import { BOARD_WORDS, challengeLine, dayText, kgNoteInChallenge, kgTabLabel, progressText, rankText, valueText, youLine } from '@/shop/boardWords';
import type { BoardChallenge } from '@/shop/leaderboard';

const challenge = (over: Partial<BoardChallenge> = {}): BoardChallenge => ({
  id: 'c1',
  title: 'November challenge',
  measure: 'workouts',
  goal: 16,
  startsOn: '2026-11-01',
  endsOn: '2026-11-30',
  prizeDays: 7,
  myValue: 12,
  hit: false,
  ...over,
});

describe('rank text', () => {
  it.each([
    [1, '1st'],
    [2, '2nd'],
    [3, '3rd'],
    [4, '4th'],
    [10, '10th'],
    [11, '11th'],
    [12, '12th'],
    [13, '13th'],
    [21, '21st'],
    [22, '22nd'],
    [23, '23rd'],
    [101, '101st'],
    [111, '111th'],
    [112, '112th'],
  ])('%i is %s', (n, text) => {
    expect(rankText(n)).toBe(text);
  });
});

describe('the lines', () => {
  it('"You: 7th · 12 workouts", and kg in the member\'s units', () => {
    expect(youLine(7, 12, 'workouts', 'metric')).toBe('You: 7th · 12 workouts');
    expect(youLine(2, 1, 'workouts', 'metric')).toBe('You: 2nd · 1 workout');
    expect(youLine(12, 41200, 'kg', 'metric')).toBe('You: 12th · 41,200 kg');
    expect(youLine(12, 1000, 'kg', 'imperial')).toMatch(/^You: 12th · 2,205 lb$/);
  });

  it('the second tab says lb for a member who counts in lb', () => {
    expect(kgTabLabel('metric')).toBe('Kg lifted');
    expect(kgTabLabel('imperial')).toBe('Lb lifted');
  });

  it('a day as "30 Nov"', () => {
    expect(dayText('2026-11-30')).toBe('30 Nov');
    expect(dayText('2026-01-05')).toBe('5 Jan');
    expect(dayText('nonsense')).toBe('nonsense');
  });

  it('a challenge in progress', () => {
    expect(challengeLine(challenge(), '2026-11-10', 'metric')).toBe('12 of 16 workouts · ends 30 Nov');
    expect(challengeLine(challenge({ measure: 'kg', goal: 60000, myValue: 41200 }), '2026-11-10', 'metric')).toBe('41,200 of 60,000 kg · ends 30 Nov');
    expect(progressText(challenge({ measure: 'kg', goal: 60000, myValue: 41200 }), 'metric')).toBe('41,200 of 60,000 kg');
  });

  it('a kg challenge for a member who counts in lb', () => {
    expect(progressText(challenge({ measure: 'kg', goal: 1000, myValue: 500 }), 'imperial')).toBe('1,102 of 2,205 lb');
  });

  // R-561 (supabase 0091): a check-in challenge counts the days the member checked in at the gym.
  it('a check-in challenge counts visits, the same in kg and lb', () => {
    const visits = challenge({ title: 'Check-in habit', measure: 'checkins', goal: 12, myValue: 5 });
    expect(progressText(visits, 'metric')).toBe('5 of 12 visits');
    expect(progressText(visits, 'imperial')).toBe('5 of 12 visits');
    expect(challengeLine(visits, '2026-11-10', 'metric')).toBe('5 of 12 visits · ends 30 Nov');
    expect(progressText(challenge({ measure: 'checkins', goal: 1, myValue: 0 }), 'metric')).toBe('0 of 1 visit');
  });

  it('a challenge that ended, and one still to start', () => {
    expect(challengeLine(challenge(), '2026-12-02', 'metric')).toBe('12 of 16 workouts · Ended 30 Nov');
    expect(challengeLine(challenge(), '2026-10-30', 'metric')).toBe('Starts 1 Nov · 12 of 16 workouts');
  });

  it('the goal is hit', () => {
    expect(BOARD_WORDS.hit(7)).toBe('You hit the goal: 7 free days. Show this screen at the desk.');
    expect(BOARD_WORDS.hit(1)).toBe('You hit the goal: 1 free day. Show this screen at the desk.');
    expect(BOARD_WORDS.hit(0)).toBe('You hit the goal. Show this screen at the desk.');
  });

  it('values in a row', () => {
    expect(valueText('workouts', 14, 'metric')).toBe('14 workouts');
    expect(valueText('kg', 12480, 'metric')).toBe('12,480 kg');
  });
});

// R-1157: the leaderboard shows the kg you lift, and says what counts.
describe('what the kg count', () => {
  it('the three lines, word for word', () => {
    expect(BOARD_WORDS.kgNote).toBe(
      'Your number here counts the weight on the bar, dumbbells or machine. Pull-ups and dips count only the weight you add. Assisted pull-ups and dips count 0.',
    );
    expect(BOARD_WORDS.kgEmpty).toBe('Nobody has logged a weight yet. Log a set with a weight to start this list.');
    expect(BOARD_WORDS.kgNotListed).toBe('You are not on this list yet. Log a set with a weight to join.');
  });

  it.each([
    ['a kg challenge that still runs', 'kg', '2026-01-20', true],
    ['a kg challenge on its last day', 'kg', '2026-01-10', true],
    ['a kg challenge that ended the day before', 'kg', '2026-01-09', false],
    ['a kg challenge that ended 7 days ago', 'kg', '2026-01-03', false],
    ['a workouts challenge', 'workouts', '2026-01-20', false],
  ] as const)('%s', (_what, measure, endsOn, says) => {
    expect(kgNoteInChallenge({ measure, endsOn }, '2026-01-10')).toBe(says);
  });

  it('no challenge', () => {
    expect(kgNoteInChallenge(null, '2026-01-10')).toBe(false);
  });
});

describe('member words', () => {
  const BANNED = /\b(volume|sessions?|PRs?|sync(ing|ed)?)\b/i;

  it('settings words are as the owner wrote them', () => {
    expect(BOARD_WORDS.seesRow).toBe('What my gym can see');
    expect(BOARD_WORDS.seesRowSub).toBe("What your gym's team and gym mates see");
    // F153: the two switches of the old leaderboard are gone, with their words.
    for (const k of ['title', 'nameSwitch', 'nameCaption', 'seesIntroShare']) expect(k in BOARD_WORDS, k).toBe(false);
  });

  it('the page intro is the owner-approved paragraph, word for word (R-910, 5 Dec 2026; F153 for what other members see)', () => {
    expect(BOARD_WORDS.seesIntro).toBe(
      "Your gym's staff always see your name, join date, check-ins, when you last opened the app, and how many workouts and kg you log each day. Other members see your name and workouts only if you share with gym mates. The gym's team then sees your posts and photo too. Your body weight and progress photos are never sent to your gym. Your gym gets your notes only in a workout report you agree to send.",
    );
  });

  it('Busy machines on (F137): the owner-approved line, word for word (3 Nov 2026, #84); one intro for every case (R-910)', () => {
    expect(BOARD_WORDS.machinesLine).toBe(
      "If your gym turns on Busy machines, the app sends which of the gym's machines you used, and the day and hour. Your gym sees only totals, never your name.",
    );
    expect('seesIntroMachines' in BOARD_WORDS).toBe(false);
    expect(BOARD_WORDS.machinesSwitch).toBe('Share which machines I use');
  });

  it('the line for no answer from the gym and the Leave row line', () => {
    expect(BOARD_WORDS.notLive).toBe("We could not load your gym's settings. The app keeps what you change here and sends it when it reaches your gym.");
    expect(BOARD_WORDS.leaveSub).toBe(
      'Your workouts stay in the app. We delete your workout numbers and messages at your gym when you leave, or as soon as your phone is back online. Your gym keeps your membership, payment and check-in records.',
    );
  });

  it('no banned word anywhere a member reads', () => {
    const lines: string[] = [];
    for (const v of Object.values(BOARD_WORDS)) lines.push(typeof v === 'function' ? v(0) : v, typeof v === 'function' ? v(7) : v);
    lines.push(kgTabLabel('metric'), kgTabLabel('imperial'));
    lines.push(youLine(7, 12, 'workouts', 'metric'), youLine(7, 5, 'kg', 'imperial'));
    lines.push(challengeLine(challenge(), '2026-11-10', 'metric'), challengeLine(challenge({ measure: 'kg' }), '2026-12-10', 'imperial'));
    lines.push(challengeLine(challenge({ measure: 'checkins', goal: 12 }), '2026-11-10', 'metric'));
    for (const l of lines) expect(l, l).not.toMatch(BANNED);
  });

  it('nothing is long: each line fits a phone line or two (the page intro is a short paragraph)', () => {
    for (const [k, v] of Object.entries(BOARD_WORDS)) {
      // joinNote: read once while joining, and it must name both numbers the gym always gets (R-630 G5, 29 Nov 2026).
      // seesIntro (F153): its line about other members names what they see, and what the gym's team then sees.
      // leaveSub: the owner approved these exact words (R-910, 5 Dec 2026): they must say what is deleted, when, and
      // what the gym keeps, so they are a short paragraph under the Leave row; checked on his phone at font 2.0.
      if (typeof v === 'string') expect(v.length, v).toBeLessThanOrEqual(k === 'seesIntro' ? 400 : k === 'joinNote' ? 190 : k === 'leaveSub' ? 210 : 160);
    }
  });
});
