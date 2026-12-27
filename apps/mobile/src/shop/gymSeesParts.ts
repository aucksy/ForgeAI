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
  /** The question about the machines has ended, with an answer or without. */
  machinesAsked: boolean;
  /** The gym's server has the trainer view, and it answered. */
  trainer: boolean;
  /** The questions about the trainers and the machines have ended, with an answer or without. */
  ended: boolean;
}

export interface GymSeesParts {
  /** The first card: it holds the name, gym mates and machines switches. */
  card: boolean;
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
  const live = i.board === 'live';
  const mates = (live && i.matesLive) || i.sharing;
  // The line under the gym mates switch names the name switch, so the two show together.
  const name = live || i.nameOn || mates;
  // "On" is the default for every member, also at a gym with no Busy machines. So it waits for the end of the question; with
  // no answer it shows, whatever the leaderboard said: the phone sends as soon as the gym says yes.
  const machines = i.machines === true || (i.machines === null && i.machinesAsked && i.machinesOn);
  const trainers = i.trainer || i.trainersOn;
  // Only the gym can say this; a failed question is not an answer.
  const notLive = i.board === 'hidden';
  const quiet = !name && !mates && !machines && !trainers && !notLive;
  const nothing = quiet && i.ended && i.board !== 'waiting';
  return { card: name || mates || machines, name, mates, machines, trainers, notLive, nothing, asking: quiet && !nothing };
}

/** The line under the row "What my gym can see": the leaderboard's words only once it answered. PURE. */
export function gymSeesSub(boardLive: boolean, showName: boolean): string {
  if (!boardLive) return BOARD_WORDS.seesRowSubShare;
  return showName ? BOARD_WORDS.seesRowSubOn : BOARD_WORDS.seesRowSub;
}
