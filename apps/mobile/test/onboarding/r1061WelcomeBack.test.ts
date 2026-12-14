/**
 * R-1061 (review J3, J5, J8; decisions D21, D33, D34): a member back on a new phone. The sign-in hands the welcome a
 * `welcomeBack` ({ firstName, workouts, photoUrl, gymCode }); the join screen opens in back mode with her name and her
 * workout count. Her old gym's code known and the gym found by her number has THAT code: join it straight away. Another
 * gym found: the verified join screen for it, so she chooses. Nothing found: the welcome finishes on the Gym tab door.
 */
import { describe, expect, it } from 'vitest';

import { backJoinTarget, backWords, welcomeBackOf, type WelcomeBack } from '@/onboarding/welcomeBack';

// Flipped to true by the build commit (tests first: before it, each check is expected to fail).
const BUILT = true;
const itBuilt = BUILT ? it : it.fails;

const PRIYA: WelcomeBack = { firstName: 'Priya', workouts: 12, photoUrl: null, gymCode: 'CRISPY', gymName: 'Crispy Curves' };

describe('welcomeBackOf: reads the sign-in result tolerantly (B4)', () => {
  itBuilt('a full shape', () => {
    expect(welcomeBackOf({ welcomeBack: PRIYA })).toEqual(PRIYA);
  });

  itBuilt('an older shape without gymCode: gymCode null', () => {
    expect(welcomeBackOf({ welcomeBack: { firstName: 'Priya', workouts: 3, photoUrl: null } })).toEqual({
      firstName: 'Priya',
      workouts: 3,
      photoUrl: null,
      gymCode: null,
      gymName: null,
    });
  });

  itBuilt('none, null, or junk: null (a solo lifter goes straight in)', () => {
    expect(welcomeBackOf({})).toBeNull();
    expect(welcomeBackOf({ welcomeBack: null })).toBeNull();
    expect(welcomeBackOf(null)).toBeNull();
    expect(welcomeBackOf({ welcomeBack: 'yes' })).toBeNull();
  });

  itBuilt('a broken count becomes 0, a blank gym code becomes null', () => {
    const b = welcomeBackOf({ welcomeBack: { firstName: ' Priya ', workouts: -2, photoUrl: 5, gymCode: '  ' } });
    expect(b).toEqual({ firstName: 'Priya', workouts: 0, photoUrl: null, gymCode: null, gymName: null });
  });
});

describe('back-mode words (J8)', () => {
  itBuilt('many workouts, restore finished', () => {
    expect(backWords(PRIYA, true)).toEqual({
      title: 'Welcome back, Priya',
      body: 'Your 12 workouts are back on this phone. Verify your number to reconnect to your gym.',
    });
  });

  itBuilt('one workout', () => {
    expect(backWords({ ...PRIYA, workouts: 1 }, true).body).toBe(
      'Your 1 workout is back on this phone. Verify your number to reconnect to your gym.',
    );
  });

  itBuilt('the restore still running: no number', () => {
    expect(backWords(PRIYA, false).body).toBe(
      'We are bringing your workouts back to this phone. Verify your number to reconnect to your gym.',
    );
  });

  itBuilt('a blank count drops the number; a blank name drops the name', () => {
    const w = backWords({ firstName: '', workouts: 0, photoUrl: null, gymCode: null }, true);
    expect(w.title).toBe('Welcome back');
    expect(w.body).toBe('Verify your number to reconnect to your gym.');
  });

  itBuilt('negative: never "Last" or "Today", never "check"', () => {
    for (const restored of [true, false]) {
      const w = backWords(PRIYA, restored);
      expect(`${w.title} ${w.body}`).not.toMatch(/\b(last|today|check)\b/i);
    }
  });
});

describe('which gym she joins after the proof (J3, D33)', () => {
  itBuilt('found gym = her old gym: join it straight away', () => {
    expect(backJoinTarget({ backCode: 'CRISPY', foundCode: 'crispy' })).toBe('auto');
  });

  itBuilt('found another gym: the verified join screen, she chooses', () => {
    expect(backJoinTarget({ backCode: 'CRISPY', foundCode: 'IRONGYM' })).toBe('verified');
  });

  itBuilt('her old gym code unknown (a real reinstall): the verified join screen for the gym found', () => {
    expect(backJoinTarget({ backCode: null, foundCode: 'CRISPY' })).toBe('verified');
  });

  itBuilt('nothing found: none (the welcome finishes on the Gym tab door)', () => {
    expect(backJoinTarget({ backCode: 'CRISPY', foundCode: null })).toBe('none');
    expect(backJoinTarget({ backCode: null, foundCode: null })).toBe('none');
  });
});
