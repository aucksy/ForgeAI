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

/**
 * R-917 (owner decision, Sat 5 Dec 2026 ~18:35 IST, his words "On by default"; accepted risk recorded on the card): the
 * optional features on every join screen start switched ON. He was told first that DPDP and Play expect a clear opt-in.
 * Each switch stays visible with "Learn more" before "Join gym", and can be changed later in Settings. One constant.
 */
export const JOIN_FEATURES_START_ON = true;

/** The switches a join screen starts with: only the shown ones may start on; a hidden one is never saved on. PURE. */
export function joinStartChoice(shown: SharingChoice): SharingChoice {
  return {
    trainers: shown.trainers && JOIN_FEATURES_START_ON,
    machines: shown.machines && JOIN_FEATURES_START_ON,
    messages: shown.messages && JOIN_FEATURES_START_ON,
  };
}

/** The box: ticked turns all three on, empty turns all three off. PURE. */
export function fromBox(ticked: boolean): SharingChoice {
  return { trainers: ticked, machines: ticked, messages: ticked };
}

/** How the box looks for a choice: all on, all off, or some (chosen one by one). PURE. */
export function boxState(c: SharingChoice): 'on' | 'off' | 'some' {
  const n = [c.trainers, c.machines, c.messages].filter(Boolean).length;
  return n === 3 ? 'on' : n === 0 ? 'off' : 'some';
}

/** R-908: one feature switch on the "terms changed" sheet changes only its own part of the choice. PURE. */
export function withSwitch(c: SharingChoice, key: keyof SharingChoice, on: boolean): SharingChoice {
  return { ...c, [key]: on };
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
  'You must be 18 or older to join. Your profile says you are under 18. If that is wrong, change your age in Settings → Your profile.';

export const SHARING_WORDS = {
  // member-words, fresh reader 29 Nov 2026: say what is shared, keep "getting news" apart from sharing, and say the
  // box is not needed to join.
  box: 'Share with my gym: a summary of my workouts for my trainers, and the machines I use. Also get news from my gym.',
  optional: 'You can join without ticking this.',
  infoLabel: 'What each one does',
  info: {
    trainers:
      "Workout summary: your trainers see each workout's exercises, your heaviest sets and new best lifts, so they can help when your progress stops. Never your body weight or photos.",
    machines: 'Machines: the app shows when the gym and each machine are busy, so you can pick a quiet time. Nobody sees your name, not even the staff.',
    // F444 R15 (Apple App Review 4.5.4: the consent names offers; member-words with Gemini, 18 Dec 2026).
    messages: "Messages: news and offers from your gym, like new opening hours, a holiday or a discount, and the gym's replies to you pop up on your phone.",
  },
  later: 'You can change each one later in Settings, under Your gym.',
  oneByOne: 'Choose one by one',
  switches: {
    trainers: TRAINER_WORDS.shareSwitch,
    machines: BOARD_WORDS.machinesSwitch,
    messages: NOTICE_SWITCH_TITLE,
  },
} as const;
