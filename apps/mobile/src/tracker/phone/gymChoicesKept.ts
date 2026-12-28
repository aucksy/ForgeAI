/**
 * R-1278: which gym settings stay when the phone's settings start again (phonePrefs.ts reset). PURE.
 *
 * The end of the set-up and the demo load clean the phone as an erase does, but the phone can be in a gym then. An
 * erase ends the link to the gym, so it keeps nothing.
 */
import type { PhonePrefsState } from './phonePrefs';

type Kept = Partial<PhonePrefsState>;

/**
 * The end of the set-up. A gym joined on the first pages: what its join page saved stays (joinSharing.ts
 * applyJoinSharing writes all of them at each join). No join page sets the name on the leaderboard and the workouts for
 * gym mates: they go off, and a gym that may still show them is told. In no gym: nothing stays, so no choice of the
 * person before is left.
 */
export function keptAfterSetUp(p: PhonePrefsState, inGym: boolean): Kept {
  if (!inGym) return {};
  return {
    shareWithTrainers: p.shareWithTrainers,
    trainerSharePending: p.trainerSharePending,
    shareMachineUse: p.shareMachineUse,
    gymMessagesOn: p.gymMessagesOn,
    boardNamePending: p.showNameOnBoard || p.boardNamePending,
    mateSharePending: p.shareWorkoutsWithGym || p.mateSharePending,
  };
}

/**
 * The demo load. The phone stays in the gym, so every gym setting stays as it is and says what the gym has. Nothing of
 * the demo goes out: each sender looks at the demo mark itself.
 */
export function keptWithDemo(p: PhonePrefsState, inGym: boolean): Kept {
  if (!inGym) return {};
  return {
    ...keptAfterSetUp(p, true),
    gymRemindersOn: p.gymRemindersOn,
    showNameOnBoard: p.showNameOnBoard,
    boardNamePending: p.boardNamePending,
    shareWorkoutsWithGym: p.shareWorkoutsWithGym,
    mateSharePending: p.mateSharePending,
  };
}
