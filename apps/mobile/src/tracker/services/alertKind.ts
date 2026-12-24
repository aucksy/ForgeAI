/**
 * R-1136 (24 Dec 2026): what the phone allows for ONE kind of alert. Android has a switch for each kind ("Messages
 * from your gym", "Gym reminders", "Workout reminders"); the app read only the switch for all of them, so a member
 * with one kind off was told that everything is on. An iPhone has one switch for the whole app: the answer is null.
 *
 * OPPO, OnePlus and realme take the sound off most apps' alerts (AlertRing.kt). For a gym message the app rings
 * itself; for a reminder that comes with the app closed it cannot, so the Reminders page says so.
 *
 * Read from the phone each time, never kept. It never asks a question.
 */
import { Platform } from 'react-native';

import { NOTICE_SWITCH_TITLE } from '@/shop/noticeAlertWords';

import { nativeNotificationsEnabled, phoneTakesSound } from './restCard';
import { notificationsGranted } from './workoutAlerts';

type NotificationsModule = typeof import('expo-notifications');

/** The kinds this page speaks about: each is the id of its Android channel. */
export type AlertKind = 'gym-messages' | 'gym-reminders' | 'workout-reminders';

/** null: not known, or an iPhone. */
export type AlertKindState = 'ok' | 'all-off' | 'kind-off' | 'silent' | 'app-rings' | null;

/**
 * PURE. `ch` null: the kind is not made yet (it is made with its first alert). `imp`: the library's own numbers for
 * "none" and "default", which are not Android's. `appRings`: the app rings for this kind itself when the phone took
 * the sound. `takesSound`: this phone takes the sound (OPPO, OnePlus, realme).
 */
export function alertKindFrom(
  granted: boolean | null,
  ch: { importance: number; hasSound: boolean; vibrates: boolean } | null,
  imp: { NONE: number; DEFAULT: number },
  appRings: boolean,
  takesSound: boolean,
): AlertKindState {
  if (granted === false) return 'all-off';
  if (granted === null) return null;
  if (!ch) return 'ok';
  if (ch.importance === imp.NONE) return 'kind-off';
  if (ch.importance < imp.DEFAULT) return 'silent';
  if (ch.hasSound) return 'ok';
  if (appRings) return takesSound ? 'app-rings' : 'ok';
  return ch.vibrates ? 'ok' : 'silent';
}

let mod: NotificationsModule | null | undefined;
function N(): NotificationsModule | null {
  if (mod !== undefined) return mod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-notifications') as NotificationsModule;
  } catch (e) {
    console.warn('[ForgeErr] one kind of alert: loading notifications', e);
    mod = null;
  }
  return mod;
}

/** Tests only: a stand-in for expo-notifications (null: none; undefined: look again). */
export function setAlertKindModuleForTest(m: unknown): void {
  mod = m as NotificationsModule | null | undefined;
}

/** What the phone allows for this kind now. Android only; never throws. */
export async function readAlertKind(channelId: string, appRings: boolean): Promise<AlertKindState> {
  if (Platform.OS !== 'android') return null;
  const n = N();
  if (!n) return null;
  try {
    // The same two readings as remindersBlocked(), so the row and the caption beside it never disagree.
    const granted = nativeNotificationsEnabled() === false ? false : await notificationsGranted();
    const ch = await n.getNotificationChannelAsync(channelId);
    return alertKindFrom(
      granted,
      ch ? { importance: ch.importance, hasSound: ch.sound !== null, vibrates: ch.enableVibrate } : null,
      n.AndroidImportance,
      appRings,
      phoneTakesSound(),
    );
  } catch (e) {
    console.warn('[ForgeErr] one kind of alert: reading it', channelId, e);
    return null;
  }
}

const KIND_NAME: Record<AlertKind, string> = {
  'gym-messages': 'Messages from your gym',
  'gym-reminders': 'Reminders from your gym',
  'workout-reminders': 'Workout reminders',
};

/** What the Reminders page shows for a kind: a row that opens the phone's setting, one text, or nothing. */
export type AlertKindNote = { row: { title: string; sub: string } } | { text: string } | null;

/** PURE. `on`: the member's own switch in MettleUp; switched off, nothing is said. */
export function alertKindNote(kind: AlertKind, on: boolean, state: AlertKindState): AlertKindNote {
  if (!on) return null;
  if (state === 'kind-off') return { row: { title: `${KIND_NAME[kind]} are off in your phone's settings`, sub: 'Tap to turn them on.' } };
  if (state === 'silent') return { row: { title: `${KIND_NAME[kind]} make no sound on this phone`, sub: 'Tap to turn the sound on.' } };
  if (state === 'app-rings') {
    return {
      text: `MettleUp can play the sound for these messages itself, even if you choose "None" in your phone's settings. To stop the sound and the pop-ups, turn off "${NOTICE_SWITCH_TITLE}".`,
    };
  }
  return null;
}
