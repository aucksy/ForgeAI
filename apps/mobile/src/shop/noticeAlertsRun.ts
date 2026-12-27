/**
 * Gym notices that pop up on the phone (step 1, no Firebase): the native half. The phone asks the
 * gym for its messages about every 15 minutes in the background (noticeTask.ts) and shows ONE
 * pop-up per new notice; the rules are in noticeAlerts.ts, the words in noticeAlertWords.ts.
 *
 *  - The messages are read with the app's own refreshInbox (gymActions.ts), so the bell is right
 *    when the app opens.
 *  - With the app open in front nothing pops up; the notices are only remembered
 *    (afterInboxRefresh), so the background job never pops them later.
 *  - The first look after joining or after this update remembers every old notice and shows none.
 *  - Off with the "Messages from my gym" switch, in no gym, on demo data, or with Android's
 *    notifications off for the app: nothing pops up. Quiet on every failure.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';

import { color } from '@/theme/tokens';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

import { refreshInbox } from './gymActions';
import { lastGymRing, ringGymMessage } from './gymAlertRing';
import { gymSaidChanged } from './gymFresh';
import { planRequestPushArrived } from './planRequestNews';
import {
  type FrontPushPost,
  GYM_MESSAGES_CHANNEL,
  GYM_QUIET_CHANNEL,
  GYM_QUIET_CHANNEL_DESCRIPTION,
  GYM_QUIET_CHANNEL_NAME,
  gymPopupsNote,
  quietCopyData,
} from './gymPopup';
import { useGymShop } from './gymStore';
import type { InboxMessage } from './inbox';
import { inboxFor, useGymInbox } from './inboxStore';
import { ALERTED_CAP, alertedFromSaved, NOTICE_ROUTE, planNoticeAlerts } from './noticeAlerts';
import { NOTICE_CHANNEL_DESCRIPTION, NOTICE_CHANNEL_NAME, noticeLine, noticePopups, type NoticePopup } from './noticeAlertWords';
import { pushFromData } from './pushPlan';
import type { GymLink } from './types';

type NotificationsModule = typeof import('expo-notifications');

/** { memberId, ids }: the notices this phone has alerted for the member it is linked as. */
export const GYM_NOTICE_ALERTS_KEY = 'forgeai-gym-notice-alerts';
export const GYM_NOTICE_CHANNEL = GYM_MESSAGES_CHANNEL;

let mod: NotificationsModule | null | undefined;
function N(): NotificationsModule | null {
  if (mod !== undefined) return mod;
  mod = null;
  if (Platform.OS !== 'android') return mod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-notifications') as NotificationsModule;
  } catch (e) {
    console.warn('[ForgeErr] gym notices: no notifications module', e);
    mod = null;
  }
  return mod;
}

/** Tests only: a stand-in for expo-notifications (null: none). */
export function setNoticeNotificationsForTest(n: unknown): void {
  mod = n as NotificationsModule | null;
}

/** Tests only: pretend the app is in front (true) or not (false); null = ask Android. */
let frontForTest: boolean | null = null;
export function setNoticeAppInFrontForTest(v: boolean | null): void {
  frontForTest = v;
}
function appInFront(): boolean {
  return frontForTest ?? AppState.currentState === 'active';
}

/**
 * R-590: a gym message was just shown on `channelId` ("Messages from your gym" unless said): the app rings it
 * itself when the phone took that channel's sound (OPPO / ColorOS). Not with the app open over a workout
 * (R-501: the quiet copy). Never throws.
 */
export async function ringShownGymMessage(channelId: string = GYM_MESSAGES_CHANNEL): Promise<void> {
  try {
    const inFront = appInFront();
    const workoutOpen = inFront ? (await import('@/tracker/phone/liveWorkout')).liveWorkout() != null : false;
    ringGymMessage({ inFront, workoutOpen, channelId });
  } catch (e) {
    console.warn('[ForgeErr] gym ring: after showing a message', e);
  }
}

/** The background job is running: a refresh it starts is its own to judge, not "the app in front". */
let taskBusy = false;

let chain: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn);
  chain = run.catch(() => undefined);
  return run;
}

/** The saved stores, read back (a background start asks before they are). Waits 5 s at most each. */
async function storesReady(): Promise<void> {
  const stores = [useGymShop.persist, usePhonePrefs.persist, useGymInbox.persist];
  await Promise.all(
    stores.map(async (p) => {
      if (p.hasHydrated()) return;
      await new Promise<void>((resolve) => {
        let unsub: () => void = () => undefined;
        const timer = setTimeout(() => {
          unsub();
          resolve();
        }, 5000);
        unsub = p.onFinishHydration(() => {
          clearTimeout(timer);
          unsub();
          resolve();
        });
      });
    }),
  );
}

async function readAlerted(memberId: string): Promise<string[] | null> {
  try {
    const raw = await AsyncStorage.getItem(GYM_NOTICE_ALERTS_KEY);
    return alertedFromSaved(raw ? (JSON.parse(raw) as unknown) : null, memberId);
  } catch (e) {
    console.warn('[ForgeErr] gym notices: reading what was alerted', e);
    return null;
  }
}

/** Forget what was alerted (left the gym, erase, the switch went off): the next look is a first look. */
export async function forgetNoticeAlerts(): Promise<void> {
  try {
    await serial(() => AsyncStorage.removeItem(GYM_NOTICE_ALERTS_KEY));
  } catch (e) {
    console.warn('[ForgeErr] gym notices: forgetting what was alerted', e);
  }
}

/**
 * The "Messages from your gym" channel. A push (step 2) is shown by Android on it with the app
 * closed, so it must exist before the first push comes: made when the push address is saved too.
 */
export async function ensureNoticeChannel(): Promise<void> {
  const n = N();
  if (!n) return;
  await n.setNotificationChannelAsync(GYM_NOTICE_CHANNEL, {
    name: NOTICE_CHANNEL_NAME,
    description: NOTICE_CHANNEL_DESCRIPTION,
    importance: n.AndroidImportance.HIGH,
    showBadge: false,
  });
  // R-501: the same messages while a workout is open, popped up with no sound and no buzz (gymPopup.ts).
  await n.setNotificationChannelAsync(GYM_QUIET_CHANNEL, {
    name: GYM_QUIET_CHANNEL_NAME,
    description: GYM_QUIET_CHANNEL_DESCRIPTION,
    importance: n.AndroidImportance.HIGH,
    sound: null,
    enableVibrate: false,
    showBadge: false,
  });
}

/**
 * R-501: a gym message arrived with the app in front while a workout is open. The library was told to
 * show nothing (a "no sound" answer would have posted it silently, which never pops up); post it again
 * under the same id, words and tap on the quiet channel, so it pops up without a sound. Never throws.
 */
export async function repostGymMessageQuietly(request: {
  identifier: string;
  content: { title?: string | null; body?: string | null; data?: unknown };
}): Promise<void> {
  const n = N();
  if (!n) return;
  try {
    await ensureNoticeChannel();
    await n.scheduleNotificationAsync({
      identifier: request.identifier,
      content: {
        title: request.content.title ?? '',
        body: request.content.body ?? '',
        data: quietCopyData(request.content.data),
        color: color.accent,
      },
      trigger: { channelId: GYM_QUIET_CHANNEL },
    });
  } catch (e) {
    console.warn('[ForgeErr] gym notices: the quiet pop-up during a workout', e);
  }
}

/**
 * R-501 follow-up: a gym push arrived with the app open in front, where the library posts nothing for a
 * data-only push (gymPopup.frontPushPost says why and what). Post it here, unless it is one this phone
 * should not show (the same test onPushArrived uses to take one away in the background: left the gym,
 * another gym, the switch off). Never throws.
 */
export async function postPushInFront(post: FrontPushPost): Promise<void> {
  const n = N();
  if (!n) return;
  try {
    const p = pushFromData(post.data);
    if (p) {
      await storesReady();
      const link = useGymShop.getState().link;
      const wanted = !!link && (!p.gymId || p.gymId === link.gymId) && usePhonePrefs.getState().gymMessagesOn;
      if (!wanted) return;
    }
    await ensureNoticeChannel();
    await n.scheduleNotificationAsync({
      identifier: post.identifier,
      content: { title: post.title, body: post.body, data: post.data, color: color.accent },
      trigger: { channelId: post.channelId },
    });
    await ringShownGymMessage(post.channelId);
  } catch (e) {
    console.warn('[ForgeErr] gym push: showing it with the app open', e);
  }
}

/** R-501: this phone's gym message channel, as Android set it up (the feedback box's device line). Never throws. */
export async function gymPopupsLine(): Promise<string> {
  const n = N();
  if (!n) return '';
  try {
    const allowed = (await n.getPermissionsAsync()).granted;
    const ch = await n.getNotificationChannelAsync(GYM_NOTICE_CHANNEL);
    return gymPopupsNote(allowed, ch ? ch.importance : null, ch ? ch.sound : undefined, lastGymRing());
  } catch (e) {
    console.warn('[ForgeErr] gym notices: reading the channel', e);
    return '';
  }
}

async function showPopups(popups: readonly NoticePopup[]): Promise<void> {
  const n = N();
  if (!n || popups.length === 0) return;
  const cur = await n.getPermissionsAsync();
  if (!cur.granted) return;
  await ensureNoticeChannel();
  for (const p of popups) {
    await n.scheduleNotificationAsync({
      identifier: p.id,
      content: { title: p.title, body: p.body, data: { kind: 'gym-message', route: NOTICE_ROUTE }, color: color.accent },
      // Right now, on the messages channel.
      trigger: { channelId: GYM_NOTICE_CHANNEL },
    });
  }
  await ringShownGymMessage();
}

/** Remember these notices and (not in front) pop up the new ones. */
function take(link: GymLink, messages: readonly InboxMessage[], inFront: boolean): Promise<void> {
  return serial(async () => {
    const plan = planNoticeAlerts({ messages, alerted: await readAlerted(link.memberId), inFront });
    // Kept first: a crash after this can only lose a pop-up, never repeat one.
    await AsyncStorage.setItem(GYM_NOTICE_ALERTS_KEY, JSON.stringify({ memberId: link.memberId, ids: plan.alerted }));
    if (plan.notify.length > 0) await showPopups(noticePopups(link.gymName, plan.notify));
  });
}

/**
 * The app asked the gym for the inbox (gymActions.refreshInbox) with it open in front: remember
 * what is there, pop nothing up. Never throws.
 */
export async function afterInboxRefresh(memberId: string, messages: readonly InboxMessage[]): Promise<void> {
  try {
    if (taskBusy || !appInFront()) return;
    const link = useGymShop.getState().link;
    if (!link || link.memberId !== memberId || !usePhonePrefs.getState().gymMessagesOn) return;
    await take(link, messages, true);
  } catch (e) {
    console.warn('[ForgeErr] gym notices: remembering what the inbox showed', e);
  }
}

/** Demo workouts on the phone: the sample app, not a member's own. A database that will not open counts as not demo. */
async function onDemoData(): Promise<boolean> {
  try {
    const { initDb } = await import('@/db');
    await initDb();
    const { isDemoData } = await import('@/onboarding/db/dataActions');
    return await isDemoData();
  } catch (e) {
    console.warn('[ForgeErr] gym notices: could not tell demo data', e);
    return false;
  }
}

/** The member app's "Ask about your workout" page (deploy/hq/push.js ASK_ROUTE): a reply's tap opens it. */
export const ASK_REPLY_ROUTE = '/shop/ask';

/**
 * R-533: the replies the push missed, popped up once (askReplySync.checkReplyAlerts decides and remembers), with the
 * push's own id, words and tap (deploy/hq/push.js fcmMessage), so a late push only replaces it. Never throws.
 */
async function popReplies(link: GymLink, inFront: boolean): Promise<void> {
  try {
    const { checkReplyAlerts } = await import('./askReplySync');
    const notify = await checkReplyAlerts(link, inFront);
    const n = N();
    if (!n || notify.length === 0) return;
    if (!(await n.getPermissionsAsync()).granted) return;
    await ensureNoticeChannel();
    const { ASK_WORDS } = await import('./askTrainer');
    for (const q of notify) {
      await n.scheduleNotificationAsync({
        identifier: `trainer-reply-${q.id}`,
        content: {
          title: link.gymName.trim() || 'Your gym',
          body: noticeLine(ASK_WORDS.popup(q.answeredBy, q.answer ?? '')),
          data: { kind: 'gym-message', route: ASK_REPLY_ROUTE, push: 'reply', noticeId: q.id, gymId: link.gymId },
          color: color.accent,
        },
        trigger: { channelId: GYM_NOTICE_CHANNEL },
      });
    }
    await ringShownGymMessage();
  } catch (e) {
    console.warn('[ForgeErr] gym notices: popping up a reply', e);
  }
}

/** R-764 (D-46): the second way for a gym reply in "Message your gym" (talkReplyAlerts.ts decides). Never throws. */
async function popTalkReply(link: GymLink, inFront: boolean): Promise<void> {
  try {
    const { checkTalkAlert } = await import('./talkReplyAlerts');
    const pop = await checkTalkAlert(link, inFront);
    const n = N();
    if (!pop || !n) return;
    if (!(await n.getPermissionsAsync()).granted) return;
    await ensureNoticeChannel();
    await n.scheduleNotificationAsync({
      identifier: `gym-talk-reply-${link.memberId}`,
      content: { title: pop.title, body: pop.body, data: { kind: 'gym-message', route: pop.route }, color: color.accent },
      trigger: { channelId: GYM_NOTICE_CHANNEL },
    });
    await ringShownGymMessage();
  } catch (e) {
    console.warn('[ForgeErr] gym notices: popping up a gym reply', e);
  }
}

/**
 * The background job's work: ask the gym, keep the inbox, pop up what is new. true = done (also
 * when there was nothing to do), false = the gym could not be reached (the system tries again).
 * Never throws.
 */
export async function runNoticeCheck(): Promise<boolean> {
  taskBusy = true;
  try {
    await storesReady();
    const link = useGymShop.getState().link;
    if (!link) return true;
    if (await onDemoData()) return true;
    // R-763: the reminders' kept plan and dates, read again when old (a desk renewal changes them).
    if (usePhonePrefs.getState().gymRemindersOn) await (await import('./gymReminders')).refreshGymRemindersIfOld();
    if (!usePhonePrefs.getState().gymMessagesOn) return true;
    if (await refreshInbox()) return false;
    const now = useGymShop.getState().link;
    if (!now || now.memberKey !== link.memberKey) return true;
    await take(now, inboxFor(useGymInbox.getState(), now.memberId), appInFront());
    // R-533: a reply in "Ask about your workout" the push missed pops up here (it had no second way before).
    await popReplies(now, appInFront());
    // R-764 (D-46): a gym reply in "Message your gym" the push missed pops up here (talkReplyAlerts.ts).
    await popTalkReply(now, appInFront());
    return true;
  } catch (e) {
    console.warn('[ForgeErr] gym notices: the check', e);
    return false;
  } finally {
    taskBusy = false;
  }
}

/**
 * R-153 step 2: a push from the gym arrived (the push task in noticeTask.ts runs for every push, the
 * app open or not; Android shows the pop-up itself from the push). Here:
 *  - a message is remembered as shown, so the 15-minute check never pops it up again (the two use the
 *    same pop-up id, so even a race only replaces it, never stacks);
 *  - a push this phone should not show (left the gym, another gym, the switch off) is taken away;
 *  - the inbox is read again, so the bell is right.
 * Never throws.
 */
export async function onPushArrived(raw: unknown): Promise<void> {
  try {
    // R-1136: a changed plan or new measurements: the page that shows them reads the gym again, with no tap.
    gymSaidChanged(raw, false);
    // R-1206: the desk answered a pause or a renewal: the membership card that is open reads the plan again.
    planRequestPushArrived(raw);
    const { pushFromData, pushOnGymChannel } = await import('./pushPlan');
    const p = pushFromData(raw);
    if (!p) {
      // R-590: a member's own note (the gym's reply, a pause answered...) or the MettleUp team's reply: nothing to
      // remember, but the library showed it on "Messages from your gym", so it rings like a message.
      if (!appInFront() && pushOnGymChannel(raw)) await ringShownGymMessage();
      // R-764 (D-46): the gym's reply in "Message your gym": move the talkReplyAlerts mark, so the background
      // check never pops the same reply up a second time.
      const talk = await import('./talkReplyAlerts');
      if (talk.isTalkReplyPush(raw)) {
        await storesReady();
        const link = useGymShop.getState().link;
        if (link && usePhonePrefs.getState().gymMessagesOn) await talk.afterTalkReplyPush(link);
      }
      return;
    }
    await storesReady();
    const link = useGymShop.getState().link;
    const wanted = !!link && (!p.gymId || p.gymId === link.gymId) && usePhonePrefs.getState().gymMessagesOn;
    if (!link || !wanted) {
      await N()?.dismissNotificationAsync(p.tag).catch(() => undefined);
      return;
    }
    // R-590: the library showed it (app closed or in the background); ring it if the phone took the sound.
    // With the app in front the app posts it itself (postPushInFront) and rings there.
    if (!appInFront()) await ringShownGymMessage();
    if (p.push === 'reply') {
      // R-533: remembered, so the 15-minute check never pops it up again; the red count on the Gym tab at once.
      const m = await import('./askReplySync');
      await m.rememberReplyAlerted(link.memberId, p.noticeId);
      await m.refreshAskUnread(link, { force: true });
      return;
    }
    if (p.push !== 'message') return;
    await serial(async () => {
      let alerted = await readAlerted(link.memberId);
      if (alerted === null) {
        // The first look on this phone: remember what the inbox already holds (no flood of old ones later).
        const { apiMessages } = await import('./gymApi');
        const r = await apiMessages(link.memberKey);
        // Inbox not read (offline, slow): save nothing, so the next check is still a first look. Saving
        // only this one message would make the next check pop up every older unread one (0.59.0 review).
        if (!r.ok) return;
        alerted = planNoticeAlerts({ messages: r.data, alerted: null, inFront: true }).alerted;
      }
      const ids = alerted.includes(p.noticeId) ? alerted : [...alerted, p.noticeId];
      await AsyncStorage.setItem(GYM_NOTICE_ALERTS_KEY, JSON.stringify({ memberId: link.memberId, ids: ids.slice(-ALERTED_CAP) }));
    });
    // The bell: read the inbox now (quiet on failure; the app reads it again when opened).
    await refreshInbox();
  } catch (e) {
    console.warn('[ForgeErr] gym notices: a push arrived', e);
  }
}
