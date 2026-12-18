/**
 * R-1099 F445 (design W7): the Workout tab's one-time card after a verify that completed, or after the desk added the
 * member (a note tap, design W5; the next open, design W6): "Your {gym} membership is verified." with "See your
 * membership" (the Gym tab's "My gym") and "Got it". The card is shop/VerifiedNoteCard.tsx, notice kind 'verified'
 * (lib/workoutNotices.ts).
 *
 * Memory only: never saved, so an app restart drops it (a one-time fact). Never in the demo. At most once per app run
 * per gym (critic A3: the note tap, the next-open read and the verify screen can all ask for it in one run).
 */
import { create } from 'zustand';

import { useOnboarding } from '@/onboarding/store/onboardingStore';

import { requestGymSection } from './gymSectionRequest';
import { useGymShop } from './gymStore';
import { noteKindFromTap } from './pushPlan';

/** Words (member-words with Gemini, 18 Dec 2026; design "Words (F445)"). Final. */
export const VERIFIED_NOTE = {
  line: (gym: string) => `Your ${gym} membership is verified.`,
  see: 'See your membership',
  close: 'Got it',
} as const;

export const useVerifiedNote = create<{ gymName: string | null }>(() => ({ gymName: null }));

/** Gyms whose card was asked for in this app run (lower case, trimmed). */
const shownThisRun = new Set<string>();

/**
 * Ask for the card. An empty name falls back to the gym this phone is linked to, then to "gym" ("Your gym membership
 * is verified."). Returns true when the card is now asked for; false in the demo or when this gym's card was already
 * asked for in this run.
 */
export function showVerifiedNote(gym: string): boolean {
  if (useOnboarding.getState().demo) return false;
  const name = gym.trim() || useGymShop.getState().link?.gymName?.trim() || 'gym';
  const key = name.toLowerCase();
  if (shownThisRun.has(key)) return false;
  shownThisRun.add(key);
  useVerifiedNote.setState({ gymName: name });
  return true;
}

export function clearVerifiedNote(): void {
  useVerifiedNote.setState({ gymName: null });
}

/** "See your membership": the card goes; the Gym tab opens on "My gym", where the plan is. */
export function seeVerifiedMembership(navigate: (path: string) => void): void {
  clearVerifiedNote();
  requestGymSection('gym');
  navigate('/shop');
}

/** "Got it": the card goes; the Workout tab picks its next notice (onDone). */
export function closeVerifiedNote(onDone?: () => void): void {
  clearVerifiedNote();
  onDone?.();
}

/** The note kinds that mean "you are a member now" (0147 'joined', 1b 'desk_added'). */
export const VERIFIED_TAP_KINDS: ReadonlySet<string> = new Set(['joined', 'desk_added']);

/** A tap that starts a closed app waits at most this long for the gym link to be read back from the phone. */
export const TAP_WAIT_MS = 2000;

/** Resolves once the saved gym link has been read back (the same ready signal shop/shopSource.ts waits for), or after `ms`. */
function gymLinkRead(ms: number): Promise<void> {
  const p = useGymShop.persist;
  if (p.hasHydrated()) return Promise.resolve();
  return new Promise((done) => {
    let unsub: (() => void) | null = null;
    const t = setTimeout(() => {
      unsub?.();
      done();
    }, ms);
    unsub = p.onFinishHydration(() => {
      clearTimeout(t);
      unsub?.();
      done();
    });
    if (p.hasHydrated()) {
      clearTimeout(t);
      unsub();
      done();
    }
  });
}

/**
 * R-1099 F445 (design W5): where a tapped notification with route '/shop' lands. The 'joined' or 'desk_added' note
 * (noteKindFromTap) with a gym link on the phone: the Workout tab with "Your {gym} membership is verified." Every other
 * '/shop' tap (gym reminders, R-86), or no gym link: the Gym tab. A cold start first waits for the gym link's read
 * (at most TAP_WAIT_MS, critic A3). Never throws.
 */
export async function shopTapLanding(data: unknown, waitMs: number = TAP_WAIT_MS): Promise<'workout' | 'gym'> {
  const kind = noteKindFromTap(data);
  if (kind == null || !VERIFIED_TAP_KINDS.has(kind)) return 'gym';
  try {
    await gymLinkRead(waitMs);
  } catch (e) {
    console.warn('[verified note] could not wait for the gym link', e);
  }
  const link = useGymShop.getState().link;
  if (!link) return 'gym';
  showVerifiedNote(link.gymName);
  return 'workout';
}

/**
 * R-1099 F445 (design W3): the app's verify screen after a join with no Find my gym proof. Opened from the Gym tab's
 * remembered-gym card (1a's `from=door`): `from=gym`, so a verify that completes goes back to the Gym tab. The
 * check-in poster's `then=checkin` rides along. PURE.
 */
export function verifyPathAfterJoin(o: { checkIn: boolean; fromDoor: boolean }): string {
  if (o.fromDoor) return o.checkIn ? '/verify-gym?from=gym&then=checkin' : '/verify-gym?from=gym';
  return o.checkIn ? '/verify-gym?then=checkin' : '/verify-gym';
}

/** Tests only: a fresh app run. */
export function resetVerifiedNoteForTests(): void {
  shownThisRun.clear();
  clearVerifiedNote();
}
