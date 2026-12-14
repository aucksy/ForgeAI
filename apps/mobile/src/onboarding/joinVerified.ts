/** R-1059: a verified number before every gym join. TESTS FIRST: not built yet. */
import type { HeldJoin } from './joinQuiet';

export const JOIN_VERIFIED_WORDS = {} as {
  later: string;
  laterToast: (gym: string) => string;
  phoneError: string;
};

export const VERIFY_LINES = {} as { gym: (gym: string) => string; find: string };

export interface LaterPlan {
  join: false;
  dropHeld: boolean;
  pending: { code: string; gymName: string };
  toast: string;
}

export function laterPlan(_i: { held: HeldJoin | null; code: string; gymName: string }): LaterPlan {
  throw new Error('R-1059: not built yet');
}

export type SwitchStep = 'askOrders' | 'verify' | 'join' | 'leaveOld';

export function switchSteps(_i: { openOrders: boolean }): SwitchStep[] {
  throw new Error('R-1059: not built yet');
}

export function inviteJoinView(_mode: 'fresh' | 'other'): { view: 'quiet' | 'switch'; host: 'app' } {
  throw new Error('R-1059: not built yet');
}
