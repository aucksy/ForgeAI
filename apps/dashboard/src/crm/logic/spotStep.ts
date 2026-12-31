/**
 * R-1424 (F664): what the gym's server says about check-in by location, for the step in "Set up your gym".
 * PURE. The calls are in shop/checkinSpotApi.ts; what this browser keeps is in ui/spotStepStore.ts.
 */
import type { CheckinSpotAnswer } from './checkinSpot';

/** open = the step waits; saved = a spot is saved, on or off; none = no such step (branches, or a server without it). */
export type SpotStep = 'open' | 'saved' | 'none';

export function spotStepOf(answer: CheckinSpotAnswer | 'missing'): SpotStep {
  if (answer === 'missing' || answer.branches) return 'none';
  return answer.spot ? 'saved' : 'open';
}

/** A kept value of this browser; null when it is nothing that we wrote. */
export function keptSpotStep(raw: string | null): SpotStep | null {
  return raw === 'open' || raw === 'saved' || raw === 'none' ? raw : null;
}

/**
 * What the list and the menu show after an answer. A step that shows already follows each answer. A step that this browser
 * did not know waits until the owner opens "Set up your gym" (`opened`): the menu never moves under a finger.
 */
export function nextShown(shown: SpotStep | null, now: SpotStep, opened: boolean): SpotStep | null {
  if (now === 'none' || opened || shown === 'open' || shown === 'saved') return now;
  return shown;
}
