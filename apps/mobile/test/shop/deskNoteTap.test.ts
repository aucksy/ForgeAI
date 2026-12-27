// 1b R-1082 (task 2.7, design E4, E5, E6, E13, W5, W8): the two new member notes, 'desk_added' (the desk added her
// number) and 'desk_ask' (the desk could not find her membership). The server sends both with route '/shop'
// (supabase 0167); the app has no list of note kinds (any `push` kind of lowercase letters is read), so both are
// accepted as they are. A tap: 'desk_added' lands on the Workout tab with "Your {gym} membership is verified." (W5,
// task 7.5, test/tracker/f445TapRoute.test.ts); 'desk_ask' opens the Gym tab, where the declined card is (E11).
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/onboarding/store/onboardingStore', () => ({ useOnboarding: { getState: () => ({ demo: false }) } }));
vi.mock('@/shop/gymStore', () => ({
  useGymShop: {
    getState: () => ({ link: { gymName: 'Crispy Curves' } }), subscribe: () => () => undefined,
    persist: { hasHydrated: () => true, onFinishHydration: () => () => undefined },
  },
}));

import { alertTapPath } from '@/lib/alertRoute';
import { noteKindFromTap } from '@/shop/pushPlan';
import { resetVerifiedNoteForTests, shopTapLanding, useVerifiedNote } from '@/shop/verifiedNote';

const ROOT = path.join(__dirname, '../../../..');
const read = (rel: string): string => readFileSync(path.join(ROOT, rel), 'utf8');

/** A member note's data as deploy/hq/push.js sends it (the data map, and the same inside a `body` JSON string). */
const note = (kind: string) => ({ kind: 'gym-message', route: '/shop', push: kind, noteId: 'n-1', gymId: 'g-1' });

beforeEach(() => {
  resetVerifiedNoteForTests();
});

describe('2.7 the desk notes reach the app', () => {
  it("both notes carry route '/shop', which the tap accepts as it is", () => {
    expect(alertTapPath(note('desk_added').route)).toBe('/shop');
    expect(alertTapPath(note('desk_ask').route)).toBe('/shop');
  });

  it('the server sends both with /shop and allows both kinds (0167)', () => {
    const m = read('supabase/migrations/0167_desk_ask.sql');
    // Room for the note's words between the kind and the route (they may be reworded, W8).
    expect(m).toMatch(/_push_note\(new\.gym_id, am\.member_id, 'desk_added',[\s\S]{0,400}'\/shop'\);/);
    expect(m).toMatch(/_push_note\(new\.gym_id, am::uuid, 'desk_ask',[\s\S]{0,400}'\/shop'\);/);
    expect(m).toContain("more := more || 'desk_added'::text");
    expect(m).toContain("more := more || 'desk_ask'::text");
  });

  it('the app reads both kinds from the data map and from a body JSON string', () => {
    expect(noteKindFromTap(note('desk_added'))).toBe('desk_added');
    expect(noteKindFromTap(note('desk_ask'))).toBe('desk_ask');
    expect(noteKindFromTap({ body: JSON.stringify(note('desk_ask')) })).toBe('desk_ask');
  });

  it("a 'desk_ask' tap (declined) opens the Gym tab, where the declined card is; no verified card", async () => {
    expect(await shopTapLanding(note('desk_ask'))).toBe('gym');
    expect(useVerifiedNote.getState().gymName).toBeNull();
  });

  it("a 'desk_added' tap lands on the Workout tab with the verified card (W5)", async () => {
    expect(await shopTapLanding(note('desk_added'))).toBe('workout');
    expect(useVerifiedNote.getState().gymName).toBe('Crispy Curves');
  });

  it('the tap listener passes the route and the whole data to the host, which decides the landing', () => {
    const alerts = read('apps/mobile/src/tracker/services/workoutAlerts.ts');
    expect(alerts).toContain('if (r) onRoute(r, data);');
    const host = read('apps/mobile/src/tracker/components/WorkoutPresenceHost.tsx');
    expect(host).toMatch(/if \(route === '\/shop'\) \{\s*void shopTapLanding\(data\)/);
  });
});
