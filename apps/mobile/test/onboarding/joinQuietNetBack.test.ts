/**
 * R-1081 (change onboarding-signup-fixes, build note 20): the join screen's offline card goes by itself when the
 * phone is reachable again. iOS can send one short "unreachable" while the app goes to the background or comes back
 * (Home and back); the old listener only ever set the card ON, so it stayed until "Try again" with Wi-Fi on (iPhone
 * trial 50688552580, ios-r917). The test lane has no React Native render (vitest.config.ts): the rule is the PURE
 * joinQuietNetStep, and the screen's use of it is read from its source; ios-r917 proves it on a phone.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { gotNoAnswer, JOIN_QUIET_RETRY_MS, joinQuietFace, joinQuietNetStep, joinQuietRetryMs } from '@/onboarding/joinQuiet';

const SRC = path.resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');

const OFF = { isConnected: true, isInternetReachable: false };
const ON = { isConnected: true, isInternetReachable: true };
const UNKNOWN = { isConnected: true, isInternetReachable: null };

describe('joinQuietNetStep: the offline card comes and goes with the phone', () => {
  it('an offline event while the form shows puts up the card', () => {
    expect(joinQuietNetStep(false, OFF)).toBe('offline');
    expect(joinQuietNetStep(false, { isConnected: false })).toBe('offline');
  });

  it('an online event while the card shows asks the gym again (the card goes)', () => {
    expect(joinQuietNetStep(true, ON)).toBe('back');
    // "Not sure" counts as online (isOffline), as for the first read.
    expect(joinQuietNetStep(true, UNKNOWN)).toBe('back');
  });

  it('NEGATIVE: nothing happens when nothing changed', () => {
    expect(joinQuietNetStep(false, ON)).toBeNull();
    expect(joinQuietNetStep(false, UNKNOWN)).toBeNull();
    expect(joinQuietNetStep(true, OFF)).toBeNull();
    expect(joinQuietNetStep(false, null)).toBeNull();
  });

  it('the reported case: offline, then online again: the form face again (the gym is still found)', () => {
    let offline = false;
    for (const st of [OFF, ON]) {
      const step = joinQuietNetStep(offline, st);
      if (step === 'offline') offline = true;
      // ask() sets offline back to false once the phone reads online, then previews the gym again.
      if (step === 'back') offline = false;
    }
    expect(joinQuietFace({ look: 'found', offline, verified: false })).not.toBe('offline');
  });
});

describe('JoinQuiet uses the rule, and the typed name and number stay', () => {
  const screen = read('onboarding/components/JoinQuiet.tsx');

  it('the NetInfo listener follows joinQuietNetStep and asks again on "back"', () => {
    expect(screen).toMatch(/NetInfo\.addEventListener\(\(st\) => \{\s*const step = joinQuietNetStep\(offlineShown\.current, st, noAnswer\.current\);/);
    expect(screen).toMatch(/else if \(step === 'back'\) void ask\(\);/);
    // NEGATIVE: the old one-way listener is gone.
    expect(screen).not.toMatch(/addEventListener\(\(st\) => \{\s*if \(isOffline\(st\)\) setOffline\(true\);\s*\}\)/);
  });

  it('the boxes live in state that the offline face does not reset (no remount, no setFirst in ask)', () => {
    const askBody = screen.slice(screen.indexOf('const ask = useCallback'), screen.indexOf('}, [code, back?.gymName]);'));
    expect(askBody.length).toBeGreaterThan(0);
    expect(askBody).not.toMatch(/setFirst|setLast|setNumber/);
  });
});

describe('U1023: the look right after the network returns gets no answer (run 50742140778)', () => {
  const screen = read('onboarding/components/JoinQuiet.tsx');
  const askBody = screen.slice(screen.indexOf('const ask = useCallback'), screen.indexOf('}, [code, back?.gymName]);'));

  it('the reported case: back online, the first look gets no answer: it asks again by itself after 3, 6 and 12 seconds', () => {
    expect(JOIN_QUIET_RETRY_MS).toEqual([3_000, 6_000, 12_000]);
    for (const kind of ['offline', 'timeout']) {
      expect([0, 1, 2].map((n) => joinQuietRetryMs(kind, n))).toEqual([3_000, 6_000, 12_000]);
    }
  });

  it('NEGATIVE: it stops after the third look, and never repeats an error that was an answer', () => {
    expect(joinQuietRetryMs('offline', 3)).toBeNull();
    expect(joinQuietRetryMs('timeout', 9)).toBeNull();
    expect(joinQuietRetryMs('other', 0)).toBeNull();
    expect(gotNoAnswer('other')).toBe(false);
  });

  it('an online event asks once more while the no-answer card is up; offline still wins', () => {
    expect(joinQuietNetStep(false, ON, true)).toBe('again');
    expect(joinQuietNetStep(false, UNKNOWN, true)).toBe('again');
    expect(joinQuietNetStep(false, OFF, true)).toBe('offline');
    expect(joinQuietNetStep(true, ON, true)).toBe('back');
  });

  it('the card and "Try again" stay up while it asks by itself: only a fresh look shows loading', () => {
    expect(askBody).toMatch(/if \(how === 'fresh'\) \{\s*used\.current = 0;\s*setLook\(\{ state: 'loading' \}\);\s*\}/);
    expect(askBody).toMatch(/timer\.current = setTimeout\(\(\) => void ask\('quiet'\), wait\);/);
    expect(screen).toMatch(/else if \(step === 'again'\) void ask\('quiet'\);/);
  });

  it('a tap or a new look clears the timer; a closed screen drops the late answer', () => {
    expect(askBody).toMatch(/const mine = \+\+run\.current;\s*if \(timer\.current\) clearTimeout\(timer\.current\);/);
    expect(askBody.match(/if \(mine !== run\.current\) return;/g)).toHaveLength(3);
    expect(screen).toMatch(/return \(\) => \{\s*run\.current \+= 1;\s*if \(timer\.current\) clearTimeout\(timer\.current\);/);
  });
});
