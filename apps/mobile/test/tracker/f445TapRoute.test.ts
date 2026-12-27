/**
 * R-1099 F445 (design W5, task 7.5): a tapped "you are a member now" note ('joined', 'desk_added', route '/shop') opens
 * the Workout tab with "Your {gym} membership is verified."; every other '/shop' tap (gym reminders, R-86) and a phone
 * with no gym link open the Gym tab. A tap that starts a closed app waits (at most 2 s) for the gym link's read.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  link: null as null | { gymName: string },
  hydrated: true,
  listeners: [] as (() => void)[],
}));
vi.mock('@/onboarding/store/onboardingStore', () => ({ useOnboarding: { getState: () => ({ demo: false }) } }));
// The gym store as the phone reads it back: `hydrated` false = a cold start before the saved link is read.
vi.mock('@/shop/gymStore', () => ({
  useGymShop: {
    getState: () => ({ link: h.link }), subscribe: () => () => undefined,
    persist: {
      hasHydrated: () => h.hydrated,
      onFinishHydration: (fn: () => void) => {
        h.listeners.push(fn);
        return () => {
          h.listeners = h.listeners.filter((f) => f !== fn);
        };
      },
    },
  },
}));

import { noteKindFromTap } from '@/shop/pushPlan';
import { resetVerifiedNoteForTests, shopTapLanding, TAP_WAIT_MS, useVerifiedNote } from '@/shop/verifiedNote';

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');

/** The phone finished reading the saved gym link. */
function linkRead(): void {
  h.hydrated = true;
  for (const fn of [...h.listeners]) fn();
}

beforeEach(() => {
  resetVerifiedNoteForTests();
  h.link = { gymName: 'Iron Paradise' };
  h.hydrated = true;
  h.listeners = [];
});
afterEach(() => {
  vi.useRealTimers();
});

describe('noteKindFromTap (the same walk as pushFromData)', () => {
  it('reads `push` from the data map, its body JSON, or content.data', () => {
    expect(noteKindFromTap({ route: '/shop', push: 'desk_added' })).toBe('desk_added');
    expect(noteKindFromTap({ body: JSON.stringify({ route: '/shop', push: 'joined' }) })).toBe('joined');
    expect(noteKindFromTap({ notification: { request: { content: { data: { push: 'renew_due' } } } } })).toBe('renew_due');
  });
  it('null for no push, or one that is not a plain kind', () => {
    expect(noteKindFromTap({ route: '/shop' })).toBeNull();
    expect(noteKindFromTap(null)).toBeNull();
    expect(noteKindFromTap({ push: 'Desk Added' })).toBeNull();
    expect(noteKindFromTap({ push: 'x'.repeat(31) })).toBeNull();
  });
});

describe('where a /shop tap lands', () => {
  it("'desk_added' (data map) -> the Workout tab and the card", async () => {
    expect(await shopTapLanding({ route: '/shop', push: 'desk_added' })).toBe('workout');
    expect(useVerifiedNote.getState().gymName).toBe('Iron Paradise');
  });
  it("'desk_added' inside a body JSON string -> the same", async () => {
    expect(await shopTapLanding({ body: JSON.stringify({ route: '/shop', push: 'desk_added' }) })).toBe('workout');
    expect(useVerifiedNote.getState().gymName).toBe('Iron Paradise');
  });
  it("'joined' -> the same", async () => {
    expect(await shopTapLanding({ route: '/shop', push: 'joined' })).toBe('workout');
    expect(useVerifiedNote.getState().gymName).toBe('Iron Paradise');
  });
  it("'renew_due' or no push -> the Gym tab (R-86), no card", async () => {
    expect(await shopTapLanding({ route: '/shop', push: 'renew_due' })).toBe('gym');
    expect(await shopTapLanding({ route: '/shop' })).toBe('gym');
    expect(useVerifiedNote.getState().gymName).toBeNull();
  });
  it('no gym link on the phone -> the Gym tab, no card', async () => {
    h.link = null;
    expect(await shopTapLanding({ route: '/shop', push: 'desk_added' })).toBe('gym');
    expect(useVerifiedNote.getState().gymName).toBeNull();
  });
  it('a cold-start tap waits for the gym link\'s first read, then lands on the Workout tab with the card', async () => {
    h.hydrated = false;
    h.link = null;
    const landing = shopTapLanding({ route: '/shop', push: 'desk_added' });
    await Promise.resolve();
    expect(useVerifiedNote.getState().gymName).toBeNull();
    h.link = { gymName: 'Iron Paradise' };
    linkRead();
    expect(await landing).toBe('workout');
    expect(useVerifiedNote.getState().gymName).toBe('Iron Paradise');
  });
  it('waits at most 2 s, then decides with what the phone has', async () => {
    vi.useFakeTimers();
    h.hydrated = false;
    h.link = null;
    const landing = shopTapLanding({ route: '/shop', push: 'desk_added' });
    expect(TAP_WAIT_MS).toBe(2000);
    await vi.advanceTimersByTimeAsync(TAP_WAIT_MS);
    expect(await landing).toBe('gym');
  });
});

describe('the wiring', () => {
  it('listenForAlertTaps hands the whole tap data on', () => {
    const a = read('tracker/services/workoutAlerts.ts');
    expect(a).toContain('export function listenForAlertTaps(onRoute: (route: string, data: unknown) => void): () => void {');
    expect(a).toContain('if (r) onRoute(r, data);');
  });
  it('openWorkout sends /shop taps through shopTapLanding; the Gym tab keeps "My gym" for the rest', () => {
    const host = read('tracker/components/WorkoutPresenceHost.tsx');
    expect(host).toContain('const openWorkout = (route: string, data?: unknown): void => {');
    expect(host).toMatch(
      /if \(route === '\/shop'\) \{\s*void shopTapLanding\(data\)\.then\(\(to\) => \{\s*if \(to === 'workout'\) \{\s*setTimeout\(\(\) => router\.navigate\('\/workout'\), 300\);\s*return;\s*\}\s*requestGymSection\('gym'\);\s*setTimeout\(\(\) => router\.navigate\('\/shop'\), 300\);/,
    );
    expect(host).toContain('listenForAlertTaps(openWorkout)');
  });
});
