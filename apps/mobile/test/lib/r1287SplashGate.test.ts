/**
 * R-1287 (task 1.12, design 5.1 and 5.2): when the logo of the start leaves. One case for each row of the table, and the
 * ways a start can go wrong: a page that never says it is ready, a question that hangs, a start-up that never answers.
 * The logo leaves in every one of them: a member is never locked out.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SPLASH_APP_MS, SPLASH_HARD_MS, START_SLOW_MS } from '@/lib/firstView';
import { noteFirstShown, splashMayGo, splashWatch, useFirstShown, type SplashFacts, type SplashNow } from '@/lib/splashGate';

import { fakeClock, type FakeClock } from '../helpers/fakeClock';

const NOW: SplashNow = { ready: true, status: 'ready', signInShown: false, firstShown: false, gymOpening: false };
const facts = (f: Partial<SplashFacts> = {}): SplashFacts => ({ ...NOW, sinceStartMs: 0, sinceReadyMs: 0, sinceAppMs: 0, ...f });

describe('splashMayGo, row by row', () => {
  it('the limits', () => {
    expect([SPLASH_APP_MS, SPLASH_HARD_MS, START_SLOW_MS]).toEqual([800, 9000, 15000]);
  });
  it('start-up not ready: the logo stays until 15 s, also when all else says yes', () => {
    for (const status of ['loading', 'welcome', 'ready', 'error', 'restore'] as const)
      expect(splashMayGo(facts({ ready: false, status, firstShown: true, gymOpening: true, signInShown: true, sinceStartMs: START_SLOW_MS - 1 }))).toBe(false);
  });
  it('start-up not ready after 15 s: it leaves', () => {
    expect(splashMayGo(facts({ ready: false, status: 'loading', sinceStartMs: START_SLOW_MS }))).toBe(true);
  });
  it('9 s after ready: it leaves, whatever still waits', () => {
    expect(splashMayGo(facts({ status: 'restore', sinceReadyMs: SPLASH_HARD_MS }))).toBe(true);
    expect(splashMayGo(facts({ sinceReadyMs: SPLASH_HARD_MS }))).toBe(true);
  });
  it('the welcome and the page of a start that failed: at once', () => {
    expect(splashMayGo(facts({ status: 'welcome' }))).toBe(true);
    expect(splashMayGo(facts({ status: 'error' }))).toBe(true);
  });
  it('a gym with its own look: at ready + 0 ms, as before', () => {
    expect(splashMayGo(facts({ gymOpening: true }))).toBe(true);
    expect(splashMayGo(facts({ gymOpening: true, status: 'restore' }))).toBe(true);
  });
  it('restore: with a sign-in screen up yes, while the phone is asked no', () => {
    expect(splashMayGo(facts({ status: 'restore', signInShown: true }))).toBe(true);
    expect(splashMayGo(facts({ status: 'restore', firstShown: true, sinceReadyMs: SPLASH_HARD_MS - 1, sinceAppMs: SPLASH_APP_MS }))).toBe(false);
  });
  it('the app: with its first page, else 800 ms after the app may show', () => {
    expect(splashMayGo(facts({ firstShown: true }))).toBe(true);
    expect(splashMayGo(facts({ sinceAppMs: SPLASH_APP_MS - 1 }))).toBe(false);
    expect(splashMayGo(facts({ sinceAppMs: SPLASH_APP_MS }))).toBe(true);
  });
});

describe('splashWatch: the logo always leaves, one time', () => {
  let clock: FakeClock;
  let went: number;
  beforeEach(() => {
    clock = fakeClock();
    went = 0;
  });
  afterEach(() => clock.stop());
  const watch = () => splashWatch(() => void (went += 1));

  it('a start-up that never answers: after 15 s', async () => {
    const w = watch();
    w.set({ ...NOW, ready: false, status: 'loading' });
    await clock.advance(START_SLOW_MS - 1);
    expect(went).toBe(0);
    await clock.advance(1);
    expect(went).toBe(1);
  });
  it('a page that never says ready: 800 ms after the app may show, not from the start', async () => {
    const w = watch();
    w.set({ ...NOW, ready: false, status: 'loading' });
    await clock.advance(5000);
    w.set(NOW);
    await clock.advance(SPLASH_APP_MS - 1);
    expect(went).toBe(0);
    await clock.advance(1);
    expect(went).toBe(1);
  });
  it('a restore question that hangs: 9 s after ready', async () => {
    const w = watch();
    w.set({ ...NOW, status: 'restore' });
    await clock.advance(SPLASH_HARD_MS - 1);
    expect(went).toBe(0);
    await clock.advance(1);
    expect(went).toBe(1);
  });
  it('the restore question answers late: the 800 ms begin only then', async () => {
    const w = watch();
    w.set({ ...NOW, status: 'restore' });
    await clock.advance(4000);
    w.set(NOW);
    await clock.advance(SPLASH_APP_MS - 1);
    expect(went).toBe(0);
    await clock.advance(1);
    expect(went).toBe(1);
  });
  it('the first page is there: at once, and never a second time', async () => {
    const w = watch();
    w.set(NOW);
    expect(went).toBe(0);
    w.set({ ...NOW, firstShown: true });
    expect(went).toBe(1);
    w.set({ ...NOW, status: 'welcome' });
    await clock.advance(60_000);
    expect(went).toBe(1);
    expect(clock.waiting()).toBe(0);
  });
  it('a gym with its own look: at ready + 0 ms, without a timer', () => {
    const w = watch();
    w.set({ ...NOW, ready: false, status: 'loading', gymOpening: true });
    expect(went).toBe(0);
    w.set({ ...NOW, gymOpening: true });
    expect(went).toBe(1);
  });
  it('the same facts again and again do not push a limit back; a clock that jumps does not stop it', async () => {
    const w = watch();
    for (let i = 0; i < 8; i++) {
      w.set(NOW);
      Date.now = () => 5;
      await clock.advance(SPLASH_APP_MS / 8);
    }
    expect(went).toBe(1);
  });
  it('stopped and started again (a layout that is drawn anew): the limits still count', async () => {
    const w = watch();
    w.set(NOW);
    w.stop();
    expect(clock.waiting()).toBe(0);
    w.set(NOW);
    await clock.advance(SPLASH_APP_MS);
    expect(went).toBe(1);
  });
});

describe('noteFirstShown', () => {
  it('stays true', () => {
    expect(useFirstShown.getState().shown).toBe(false);
    noteFirstShown();
    noteFirstShown();
    expect(useFirstShown.getState().shown).toBe(true);
  });
});

/** [source-text check] No test draws the root layout; the films c15 and i1 and UAT do. */
describe('who uses it', () => {
  const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
  const layout = src('app/_layout.tsx');
  it('the logo leaves in one effect after the page is drawn, and in the last-resort page', () => {
    expect(layout).toMatch(/useEffect\(\(\) => \{\n {4}if \(splashGone\) SplashScreen\.hideAsync\(\)\.catch\([^\n]*\n {2}\}, \[splashGone\]\);/);
    expect(layout.match(/SplashScreen\.hideAsync\(\)/g)).toHaveLength(2);
    expect(layout).toContain("signInShown: gate === 'signFirst' || (gate === 'open' && upView === 'ask'),");
    expect(layout).toContain('gymOpening: opening != null,');
    expect(layout).toMatch(/if \(!ready\) return;\n {4}[^\n]*\n {4}if \(peekPendingInvite\(\) != null \|\| peekPendingCheckIn\(\) != null\) noteFirstShown\(\);/);
    expect(layout).toContain('{ready && opening ? <BrandOpening key={opening.id} opening={opening} onDone={dismissOpening} /> : null}');
  });
  it('another page than the Workout tab opens first: no extra time for the logo', () => {
    expect(layout).toContain("if (path !== '/' && path !== '/workout') noteFirstShown();");
  });
  it('the Workout tab says it: its first view, or the card of an open workout', () => {
    expect(src('app/(tabs)/workout.tsx')).toMatch(/useEffect\(\(\) => \{\n {4}if \(view\.above\) noteFirstShown\(\);\n {2}\}, \[view\.above\]\);/);
  });
  it('a tap on a notification or the rest card: the first line of openWorkout', () => {
    expect(src('tracker/components/WorkoutPresenceHost.tsx')).toMatch(/const openWorkout = \(route: string, data\?: unknown\): void => \{\n[^\n]*\n {6}noteFirstShown\(\);/);
  });
  it('a waiting check-in is only looked at, never taken', () => {
    expect(src('shop/pendingInvite.ts')).toMatch(/export function peekPendingCheckIn\(\): string \| null \{\n {2}return pendingCheckIn;\n\}/);
  });
});
