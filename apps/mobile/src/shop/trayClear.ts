/**
 * R-1136 (D7): a gym message or a reply that the member READ in the app takes its pop-up out of the phone's list, as
 * a tap on the pop-up does. Called only by the two pages that show the words (InboxScreen, GymTalkScreen), never by a
 * background job: a pop-up that nobody read stays. Never throws: a phone that refuses only keeps its pop-up.
 */
import { Platform } from 'react-native';

type NotificationsModule = typeof import('expo-notifications');

export type ReadKind = 'news' | 'trainer' | 'gym';

/** The one pop-up for more than three new messages (noticeAlertWords.ts noticePopups). */
const MANY_NEWS = 'gym-notices-many';
/** A gym reply in "Message your gym": the 15-minute check's id (noticeAlertsRun.ts) and the push's (deploy/hq/push.js). */
const GYM_REPLY = ['gym-talk-reply-', 'gym-gym_reply-'];

/** PURE. Which pop-ups a read takes away. `shown`: the ids in the phone's list before the read. */
export function readPopupIds(kind: ReadKind, ids: readonly string[], shown: readonly string[]): string[] {
  // The page shows every reply of the gym, so every gym reply is read.
  if (kind === 'gym') return shown.filter((id) => GYM_REPLY.some((start) => id.startsWith(start)));
  if (ids.length === 0) return [];
  if (kind === 'trainer') return shown.filter((id) => ids.some((x) => id === `trainer-reply-${x}`));
  return shown.filter((id) => id === MANY_NEWS || ids.some((x) => id === `gym-notice-${x}`));
}

let mod: NotificationsModule | null | undefined;
function N(): NotificationsModule | null {
  if (mod !== undefined) return mod;
  mod = null;
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return mod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-notifications') as NotificationsModule;
  } catch (e) {
    console.warn('[ForgeErr] pop-ups: no notifications module', e);
    mod = null;
  }
  return mod;
}

/** Tests only: a stand-in for expo-notifications (null: none). */
export function setTrayForTest(n: unknown): void {
  mod = n as NotificationsModule | null;
}

/** The ids of the pop-ups in the phone's list now; [] when the phone does not say. Never throws. */
export async function shownPopupIds(): Promise<string[]> {
  const n = N();
  if (!n) return [];
  try {
    return (await n.getPresentedNotificationsAsync()).map((x) => x.request.identifier);
  } catch (e) {
    console.warn('[ForgeErr] pop-ups: reading the phone\'s list', e);
    return [];
  }
}

/** The member read these: their pop-ups go. `shown` is the list from BEFORE the read (shownPopupIds). Never throws. */
export async function clearReadPopups(kind: ReadKind, ids: readonly string[], shown: readonly string[]): Promise<void> {
  const n = N();
  if (!n) return;
  for (const id of readPopupIds(kind, ids, shown)) {
    try {
      await n.dismissNotificationAsync(id);
    } catch (e) {
      console.warn('[ForgeErr] pop-ups: taking one away', e);
    }
  }
}
