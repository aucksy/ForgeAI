/**
 * Settings → Your gym → "What my gym can see" (R-1277, audit D-32): which parts the row and the page show. PURE.
 *
 * The page was made for the leaderboard (R-133), and each later switch hung on it: a gym with no leaderboard, or a phone
 * that was offline, had no way to a switch that is on. Now each switch has its own condition, and a switch that is on
 * always shows.
 */
import { BOARD_WORDS } from './boardWords';

/** The leaderboard: not asked to the end, it answered, the gym has none, or no answer (offline, an error). */
export type BoardState = 'waiting' | 'live' | 'hidden' | 'none';

export interface GymSeesInput {
  board: BoardState;
  /** The gym's server can hold shared workouts. */
  matesLive: boolean;
  /** The member's switches: on now, or on when the page opened (so a switch stays on the page after the tap). */
  nameOn: boolean;
  sharing: boolean;
  trainersOn: boolean;
  machinesOn: boolean;
  /** Has the gym Busy machines on? null: no answer. */
  machines: boolean | null;
  /** The gym's server has the trainer view, and it answered. */
  trainer: boolean;
  /** The questions about the trainers and the machines have ended, with an answer or without. */
  ended: boolean;
}

export interface GymSeesParts {
  intro: boolean;
  name: boolean;
  mates: boolean;
  machines: boolean;
  trainers: boolean;
  /** "Your gym's leaderboard is not switched on yet." */
  notLive: boolean;
  /** "There is nothing to switch on or off here right now." */
  nothing: boolean;
  /** "Asking your gym…" */
  asking: boolean;
}

export function gymSeesParts(i: GymSeesInput): GymSeesParts {
  // STUB for the red proof: the rule of before R-1277.
  const live = i.board === 'live';
  return {
    intro: live,
    name: live,
    mates: live && (i.matesLive || i.sharing),
    machines: live && i.machines === true,
    trainers: i.trainer,
    notLive: !live,
    nothing: false,
    asking: false,
  };
}

/** The line under the row "What my gym can see". PURE. */
export function gymSeesSub(_boardLive: boolean, showName: boolean): string {
  // STUB for the red proof.
  return showName ? BOARD_WORDS.seesRowSubOn : BOARD_WORDS.seesRowSub;
}
