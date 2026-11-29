/**
 * R-630 3e (design note docs/designs/R-630.md; owner direction 27 Nov 2026, HIM question 2): what the member shares
 * with the gym is their own choice at joining. One box, empty at first, turns on all three: the weekly summary for
 * trainers, the machines they use, and pop-ups for the gym's messages. "Choose one by one" opens the three switches.
 * Before, joining turned the trainer summary on by itself and the other two were on by default.
 *
 * PURE: the words, the choice and how it is applied. JoinSharingBox.tsx draws it; InviteScreen.tsx applies it after a
 * join. Words finalized by Claude (owner rule 27 Nov 2026: he does not read privacy words; member-words rules).
 */
import { BOARD_WORDS } from './boardWords';
import { NOTICE_SWITCH_TITLE } from './noticeAlertWords';
import { TRAINER_WORDS } from './trainerShare';

export interface SharingChoice {
  /** The weekly workout summary for the gym's trainers (trainerSync.ts). */
  trainers: boolean;
  /** Which machines the member uses, for the gym's "busy" view (machineBusySync.ts). */
  machines: boolean;
  /** A pop-up on the phone when the gym sends news (noticeAlertsRun.ts). */
  messages: boolean;
}

export const SHARING_NONE: SharingChoice = { trainers: false, machines: false, messages: false };

/** The box: ticked turns all three on, empty turns all three off. PURE. */
export function fromBox(ticked: boolean): SharingChoice {
  return { trainers: ticked, machines: ticked, messages: ticked };
}

/** How the box looks for a choice: all on, all off, or some (chosen one by one). PURE. */
export function boxState(c: SharingChoice): 'on' | 'off' | 'some' {
  const n = [c.trainers, c.machines, c.messages].filter(Boolean).length;
  return n === 3 ? 'on' : n === 0 ? 'off' : 'some';
}

/** The line under the box on the "terms changed" sheet: a box that opens ticked says it is on from before. PURE. */
export function reaskOptionalLine(c: SharingChoice): string {
  const s = boxState(c);
  return s === 'on' ? SHARING_WORDS.optionalReaskOn : s === 'some' ? SHARING_WORDS.optionalReaskSome : SHARING_WORDS.optionalReask;
}

/** The setters joining uses (usePhonePrefs has them all). */
export interface SharingPrefs {
  setShareWithTrainers: (on: boolean) => void;
  setTrainerSharePending: (on: boolean) => void;
  setShareMachineUse: (on: boolean) => void;
  setGymMessagesOn: (on: boolean) => void;
}

/**
 * After a join: every switch set to the member's choice, so the old "on by default" never carries over. The trainer
 * switch is set always (G5 code review, 29 Nov 2026: before, it was skipped while the trainer view looked off, so a
 * "no" was lost offline and an old gym's "yes" carried over). It is marked pending so the gym hears it at once
 * (trainerSync.ts deletes a summary when it is off). PURE apart from the setters.
 */
export function applyJoinSharing(c: SharingChoice, prefs: SharingPrefs): void {
  prefs.setShareWithTrainers(c.trainers);
  prefs.setTrainerSharePending(true);
  prefs.setShareMachineUse(c.machines);
  prefs.setGymMessagesOn(c.messages);
}

/** The join screen, when the saved age is under 18 (G5 code review, 29 Nov 2026). Says why, and the way out. */
export const UNDER18_JOIN_WORDS =
  'MettleUp is for people 18 and older, and your profile says you are under 18. If your age is wrong, change it in Settings, then join.';

export const SHARING_WORDS = {
  // member-words, fresh reader 29 Nov 2026: say what is shared, keep "getting news" apart from sharing, and say the
  // box is not needed to join.
  box: 'Share with my gym: a summary of my workouts for my trainers, and the machines I use. Also get news from my gym.',
  optional: 'You can join without ticking this.',
  /** On the "terms changed" sheet: the member is already in the gym (a fresh reader feared losing it). */
  optionalReask: 'This is your choice. You stay in your gym either way.',
  /** G5 feel review 29 Nov 2026: an old member's box opens ticked (their switches as they are); say why. */
  optionalReaskOn: 'This stays on from before. Untick it to stop sharing. You stay in your gym either way.',
  optionalReaskSome: 'Part of this stays on from before. Tap "Choose one by one" to see which. You stay in your gym either way.',
  infoLabel: 'What each one does',
  info: {
    trainers:
      "Workout summary: your trainers see each workout's exercises, your heaviest sets and new best lifts, so they can help when your progress stops. Never your body weight or photos.",
    machines: 'Machines: the app shows when the gym and each machine are busy, so you can pick a quiet time. Nobody sees your name, not even the staff.',
    messages: 'Messages: get news from your gym on your phone, like new opening hours or a holiday.',
  },
  later: 'You can change each one later in Settings, under Your gym.',
  oneByOne: 'Choose one by one',
  switches: {
    trainers: TRAINER_WORDS.shareSwitch,
    machines: BOARD_WORDS.machinesSwitch,
    messages: NOTICE_SWITCH_TITLE,
  },
} as const;
