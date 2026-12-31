/**
 * R-1424 (F664): what this browser knows about check-in by location, for the step in "Set up your gym" (logic/spotStep.ts).
 * It is kept for each gym, so the list and the menu stand still at the next opening. Every answer comes from
 * shop/checkinSpotApi.ts, also those that the card in Settings or the workout offer asked for. A gym without a spot gets the
 * step only when the new member app is out (gympage/pagesOpen.ts `newApp`); that answer can come before or after the gym's.
 */
import { onSwitches, switchesNow } from '../gympage/pagesOpen';
import type { CheckinSpotAnswer } from '../logic/checkinSpot';
import { keptSpotStep, nextShown, spotStepOf, type SpotStep } from '../logic/spotStep';
import { getCheckinSpot, onSpotAnswer } from '../shop/checkinSpotApi';

const ASK_GAP_MS = 60_000;

/** Which gym a sign-in belongs to: an answer for a key that is not here is not ours. */
const gymOf = new Map<string, string>();
const shown = new Map<string, SpotStep | null>();
/** What each gym's server said last in this visit. */
const answers = new Map<string, CheckinSpotAnswer | 'missing'>();
/** The newest answer of this visit, as a step: it can wait for the owner to open the list. */
const latest = new Map<string, SpotStep>();
/** The gyms whose "Set up your gym" is open now. */
const opened = new Set<string>();
const askedAt = new Map<string, number>();
const listeners = new Set<() => void>();

function kept(gymId: string): SpotStep | null {
  try {
    return keptSpotStep(localStorage.getItem(`mettleup.spotStep.v1.${gymId}`));
  } catch (e) {
    console.warn('[spot step] what this browser kept is unreadable', e);
    return null;
  }
}

export function subscribeSpotStep(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function shownSpotStep(gymId: string): SpotStep | null {
  if (!shown.has(gymId)) shown.set(gymId, kept(gymId));
  return shown.get(gymId) ?? null;
}

function show(gymId: string, now: SpotStep | null) {
  if (shownSpotStep(gymId) === now) return;
  shown.set(gymId, now);
  for (const fn of listeners) fn();
}

/** Draws the gym's last answer again, with what is known now about the app. */
function look(gymId: string, answer: CheckinSpotAnswer | 'missing') {
  const was = shownSpotStep(gymId);
  // The app never goes back: a step that this browser knew stays, also when HQ gives no answer this time.
  const newApp = switchesNow()?.newApp === true || was === 'open' || latest.get(gymId) === 'open';
  const now = spotStepOf(answer, newApp);
  latest.set(gymId, now);
  try {
    localStorage.setItem(`mettleup.spotStep.v1.${gymId}`, now);
  } catch (e) {
    console.warn('[spot step] could not keep the answer', e);
  }
  show(gymId, nextShown(was, now, opened.has(gymId)));
}

onSpotAnswer((key, answer) => {
  const gymId = gymOf.get(key);
  if (!gymId) return;
  answers.set(gymId, answer);
  look(gymId, answer);
});

let follows = false;
/** The switches can answer after the gym's server, or change while the panel is open. */
function followSwitches() {
  if (follows) return;
  follows = true;
  onSwitches(() => answers.forEach((answer, gymId) => look(gymId, answer)));
}

/**
 * The owner looks at the list (or at the page of the step): a step that waited shows now. Returns "closed": a yes about the app
 * that comes later, on another page, does not move the menu under a finger.
 */
export function openedSetup(gymId: string): () => void {
  opened.add(gymId);
  const now = latest.get(gymId);
  if (now) show(gymId, nextShown(shownSpotStep(gymId), now, true));
  return () => {
    opened.delete(gymId);
  };
}

/**
 * Asks the gym's server: one time in each opening of the panel, and again (`back`: the tab is in front again) while no spot
 * is saved, at most once a minute. A failed read changes nothing.
 */
export function askSpotStep(gymId: string, key: string, back = false): void {
  gymOf.set(key, gymId);
  followSwitches();
  const at = askedAt.get(key);
  if (at !== undefined && (!back || latest.get(gymId) === 'saved' || Date.now() - at < ASK_GAP_MS)) return;
  askedAt.set(key, Date.now());
  getCheckinSpot(key).catch((e) => console.warn('[spot step] reading the spot', e));
}

/** Tests only: back to a fresh page. */
export function resetSpotStepForTests(): void {
  gymOf.clear();
  shown.clear();
  answers.clear();
  latest.clear();
  opened.clear();
  askedAt.clear();
}
