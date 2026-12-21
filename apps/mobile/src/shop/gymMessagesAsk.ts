/**
 * F450 / R-1103 #4 (owner, 19 Dec 2026: "I got the default Android system allow notifications pop up right after my
 * Whats App verification was complete"). The phone's "Allow notifications" question waits for the moment it helps:
 * - 'request': the app just said it will tell her (a desk request or a join request was sent);
 * - 'workout': after her first finished workout in a gym (once per install, after the gym icon offer had its turn).
 * Never over the welcome or straight after a join. Only while "Messages from my gym" is on and she is in a gym.
 * Android (ensureAlertPermission) and, since F444, iPhone (Apple's pop-up, ensureGymNoticePermission): at most once per
 * app run and only while the phone can still ask.
 * After the answer the push address is saved (syncPushToken), so the desk's reply reaches her.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { ensureGymNoticePermission } from '@/tracker/services/workoutAlerts';
import { useGymShop } from './gymStore';
import { syncPushToken } from './pushToken';

export type GymMessagesMoment = 'request' | 'workout';

/** Set once the after-workout ask ran, so a later workout never asks again. */
export const ASKED_AFTER_WORKOUT_KEY = 'forgeai-gym-messages-asked';

/** Does this moment ask? PURE. */
export function gymMessagesAskNow(i: { moment: GymMessagesMoment; inGym: boolean; messagesOn: boolean; askedAfterWorkout: boolean }): boolean {
  if (!i.inGym || !i.messagesOn) return false;
  return i.moment === 'request' ? true : !i.askedAfterWorkout;
}

/** Ask now if this moment is one that helps. Never throws. True when the phone's question was asked for. */
export async function askGymMessages(moment: GymMessagesMoment): Promise<boolean> {
  try {
    const askedAfterWorkout = moment === 'workout' ? (await AsyncStorage.getItem(ASKED_AFTER_WORKOUT_KEY)) === '1' : false;
    const ask = gymMessagesAskNow({
      moment,
      inGym: Boolean(useGymShop.getState().link),
      messagesOn: usePhonePrefs.getState().gymMessagesOn,
      askedAfterWorkout,
    });
    if (!ask) return false;
    if (moment === 'workout') await AsyncStorage.setItem(ASKED_AFTER_WORKOUT_KEY, '1');
    await ensureGymNoticePermission();
    await syncPushToken();
    return true;
  } catch (e) {
    console.warn('[ForgeErr] gym messages: asking for notifications', e);
    return false;
  }
}
