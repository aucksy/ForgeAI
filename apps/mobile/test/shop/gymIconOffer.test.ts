/**
 * onboarding-signup-fixes task 1.11 (design D7, F423): the gym logo pop-up comes after the first workout finished since
 * this phone first saw the gym link, never during sign-up or right after joining.
 * Pure rule (gymIconOfferRule) + workoutDone with a mocked database + source reads (no React Native render here).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const state = { maxEnded: null as number | null };
  return {
    state,
    meta: new Map<string, string>(),
    getFirstAsync: vi.fn(async (_sql: string) => ({ t: state.maxEnded })),
  };
});
vi.mock('@/db', () => ({
  initDb: vi.fn(async () => ({ getFirstAsync: h.getFirstAsync })),
  getMeta: vi.fn(async (k: string) => h.meta.get(k) ?? null),
  setMeta: vi.fn(async (k: string, v: string) => {
    h.meta.set(k, v);
  }),
}));
const meta = h.meta;
const getFirstAsync = h.getFirstAsync;

import { linkSeenKey, parseLinkSeen, shouldOfferGymIcon } from '@/shop/gymIconOfferRule';
import { lastFinishedAt, linkSeenAt, useWorkoutDone } from '@/shop/workoutDone';

const read = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

const JOINED = Date.UTC(2026, 11, 17, 10, 0, 0);

beforeEach(() => {
  meta.clear();
  h.state.maxEnded = null;
  getFirstAsync.mockClear();
});

describe('the rule (scenario "no pop-up during sign-up", owner case F423)', () => {
  it('a new link with no workout since sets nothing', () => {
    expect(shouldOfferGymIcon({ linkSeen: JOINED, lastFinished: null })).toBe(false);
  });
  it('a workout that ended BEFORE the link was seen does not offer (workouts from before joining)', () => {
    expect(shouldOfferGymIcon({ linkSeen: JOINED, lastFinished: JOINED - 60_000 })).toBe(false);
    expect(shouldOfferGymIcon({ linkSeen: JOINED, lastFinished: JOINED })).toBe(false);
  });
  it('a workout that ended AFTER the link was seen offers (phone or watch, scenario "after the first finished workout")', () => {
    expect(shouldOfferGymIcon({ linkSeen: JOINED, lastFinished: JOINED + 1 })).toBe(true);
  });
  it('no saved "first seen" time never offers', () => {
    expect(shouldOfferGymIcon({ linkSeen: null, lastFinished: JOINED + 1 })).toBe(false);
  });
  it('the meta key and its value', () => {
    expect(linkSeenKey('ABC123')).toBe('gym_icon_link_seen:ABC123');
    expect(parseLinkSeen(String(JOINED))).toBe(JOINED);
    expect(parseLinkSeen(null)).toBeNull();
    expect(parseLinkSeen('nope')).toBeNull();
  });
});

describe('workoutDone', () => {
  it('lastFinishedAt reads MAX(ended_at) of finished workouts; null when none', async () => {
    expect(await lastFinishedAt()).toBeNull();
    h.state.maxEnded = JOINED + 5;
    expect(await lastFinishedAt()).toBe(JOINED + 5);
    expect(getFirstAsync.mock.calls[0]?.[0]).toBe('SELECT MAX(ended_at) AS t FROM workout_sessions WHERE ended_at IS NOT NULL');
  });
  it('linkSeenAt saves the first time and is never overwritten', async () => {
    expect(await linkSeenAt('ABC123', JOINED)).toBe(JOINED);
    expect(meta.get('gym_icon_link_seen:ABC123')).toBe(String(JOINED));
    expect(await linkSeenAt('ABC123', JOINED + 99_000)).toBe(JOINED);
    expect(meta.get('gym_icon_link_seen:ABC123')).toBe(String(JOINED));
  });
  it('joining, then finishing a workout: no offer at the join, an offer after the workout', async () => {
    h.state.maxEnded = JOINED - 86_400_000; // yesterday's workout, before joining
    const seen = await linkSeenAt('GYM1', JOINED);
    expect(shouldOfferGymIcon({ linkSeen: seen, lastFinished: await lastFinishedAt() })).toBe(false);
    h.state.maxEnded = JOINED + 3_600_000; // the first workout in the gym
    expect(shouldOfferGymIcon({ linkSeen: await linkSeenAt('GYM1', JOINED + 7_200_000), lastFinished: await lastFinishedAt() })).toBe(true);
  });
  it('bump() raises count', () => {
    const before = useWorkoutDone.getState().count;
    useWorkoutDone.getState().bump();
    expect(useWorkoutDone.getState().count).toBe(before + 1);
  });
});

describe('[source-text check] the wiring', () => {
  const offer = read('shop/GymIconOffer.tsx');
  const finish = read('app/session/finish.tsx');
  it('a NEW gym link no longer sets pending; the unlink notice stays', () => {
    expect(offer).not.toMatch(/set(Pending|Queued)\(s\.link\)/);
    expect(offer).toMatch(/if \(prev\.link && s\.notice\) void tell\(UNLINKED_TITLE\(prev\.link\.gymName\), s\.notice\)/);
  });
  it('saves gym_icon_link_seen and offers only through the rule', () => {
    expect(offer).toContain('linkSeenAt(linkCode)');
    expect(read('shop/workoutDone.ts')).toContain('linkSeenKey(joinCode)');
    expect(offer).toContain('shouldOfferGymIcon({ linkSeen: seen, lastFinished: last })');
  });
  it('looks again on app-to-front, a finished workout and a link change', () => {
    expect(offer).toMatch(/if \(s === 'active'\) setToFront\(\(n\) => n \+ 1\)/);
    expect(offer).toContain('useWorkoutDone((s) => s.count)');
    expect(offer).toContain('}, [linkCode, workoutsDone, toFront, quiet]);');
  });
  it('R-801: never in a workout or on its summary; the "first seen" time is still saved first', () => {
    expect(offer).toContain('const quiet = onTabs && !workout;');
    expect(offer).toMatch(/const seen = await linkSeenAt\(linkCode\);\s*if \(!live \|\| !quiet\) return;/);
    expect(offer).toContain('if (!queued || opening || !quiet) return undefined;');
    expect(offer).toContain('}, [queued, opening, quiet]);');
  });
  it('everything after pending stays (canAddGymShortcut, shortcutOffered, the 500 ms wait, the verify prompt hold)', () => {
    expect(offer).toContain('const AFTER_OPENING_MS = 500;');
    expect(offer).toMatch(/if \(!canAddGymShortcut\(queued\)\)/);
    expect(offer).toMatch(/void shortcutOffered\(queued\.joinCode\)/);
    expect(offer).toMatch(/useVerifyPrompt\.getState\(\)\.hold\(Boolean\(queued \|\| shown\)\)/);
  });
  it('the workout summary bumps on unmount when it had a saved workout', () => {
    expect(finish).toContain("import { useWorkoutDone } from '@/shop/workoutDone';");
    expect(finish).toContain('if (data != null) hadWorkout.current = true;');
    expect(finish).toMatch(/\(\) => \(\) => \{\s*if \(hadWorkout\.current\) useWorkoutDone\.getState\(\)\.bump\(\);\s*\}/);
  });
});
