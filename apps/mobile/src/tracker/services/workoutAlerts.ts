/**
 * Workout alerts on the phone's notification shade and lock screen (Phase 1).
 *
 *  - "Rest is over" — scheduled for the moment the rest timer ends, so it sounds and
 *    vibrates even when the screen is off or the app is in the background. When the
 *    app is open the banner is suppressed (the in-app timer plays its own sound).
 *  - "Workout in progress" — a quiet, non-swipeable card for as long as a workout is
 *    open. Tapping either one brings the member back to the workout.
 *
 * Every call is fire-and-forget and never throws: a phone that refused notification
 * permission, the web build and the test runner all simply get no notification.
 * The native module is loaded lazily so the web bundle and the unit tests never
 * touch it.
 *
 * R-720 (30 Nov 2026, owner: "The app need to make the sound even when it's not in foreground"):
 * on iPhone, "Rest is over" is ONE scheduled local notification per rest (the system delivers it
 * with the app in the background, closed by the system, or the phone locked), with the member's
 * rest sound, marked Time Sensitive. It has its own loader (NI) used ONLY by the rest functions,
 * so nothing else here (the "Workout in progress" card, reminders, gym asks) wakes up on iPhone.
 * Android never reaches the iPhone path. Design: docs/designs/R-720.md.
 *
 * R-775 (D-66): "Time's up" at the end of a plank or other timed-set countdown. The countdown's JS
 * timer stops when the phone locks or another app is in front, so the end is ONE scheduled system
 * alert on both phones (Android: N(); iPhone: NI(), the same way as its rest alert), shown only
 * when MettleUp is not fully open. Design: docs/designs/R-775.md.
 */
import { AppState, Platform } from 'react-native';

import { onIphone } from '@/lib/onIphone';
import { frontPushPost, gymPopupPlan } from '@/shop/gymPopup';
import { iphoneGymAlertsOn } from '@/shop/iphoneGymAlerts';
import { planRequestPushArrived } from '@/shop/planRequestNews';
import { color } from '@/theme/tokens';

import { liveWorkout } from '../phone/liveWorkout';
import { useTrackerPrefs } from '../store/trackerPrefsStore';
import { ALL_DONE_TEXT, clearRestCard, hasRestCard, restEndsWorkout, showRestCard } from './restCard';
import type { CardDone } from './restDone';
import { iphoneRestSoundFile, overSoundChannel, type RestSoundId } from './restSounds';

type NotificationsModule = typeof import('expo-notifications');

const REST_ID = 'forgeai-rest-end';
/** R-775: the end of a timed-set countdown. */
export const HOLD_ID = 'forgeai-hold-end';
const ONGOING_ID = 'forgeai-workout-ongoing';
const REST_CHANNEL = 'rest-timer';
const ONGOING_CHANNEL = 'workout-ongoing';
export const WORKOUT_ROUTE = '/session/active';

let mod: NotificationsModule | null | undefined;
function N(): NotificationsModule | null {
  if (mod !== undefined) return mod;
  if (Platform.OS !== 'android') {
    mod = null;
    return mod;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-notifications') as NotificationsModule;
  } catch {
    mod = null;
  }
  return mod;
}

let iphoneMod: NotificationsModule | null | undefined;
/** R-720: the iPhone's loader. Null on Android, the web and the tests (unless a test hands one in). */
function NI(): NotificationsModule | null {
  if (!onIphone()) return null;
  if (iphoneMod !== undefined) return iphoneMod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    iphoneMod = require('expo-notifications') as NotificationsModule;
  } catch (e) {
    console.warn('[ForgeErr] rest alert: loading iPhone notifications', e);
    iphoneMod = null;
  }
  return iphoneMod;
}

/** Tests only: the iPhone notifications module to use. */
export function setIphoneNotificationsForTests(m: unknown): void {
  iphoneMod = m as NotificationsModule | null;
}

/** Tests only: the Android notifications module to use. */
export function setNotificationsForTests(m: unknown): void {
  mod = m as NotificationsModule | null;
}

/**
 * R-775: the Android channel for "Time's up": the member's own rest-over sound (its channel is made
 * by the native rest card), buzz only when Workout sounds are off, and the old rest channel on a
 * build without the rest card. PURE.
 */
export function holdChannel(o: { hasCard: boolean; quiet: boolean; restSound: RestSoundId }): string {
  if (!o.hasCard) return REST_CHANNEL;
  return o.quiet ? 'rest-over-open' : overSoundChannel(o.restSound);
}

/** R-775: the words of the countdown's end, the same on both phones. PURE. */
export function holdAlertWords(name: string, goalSec: number): { title: string; body: string } {
  return { title: "Time's up", body: `${name}: your ${goalSec} s hold is over.` };
}

/** R-775 (G2 A4): the sheet whose countdown the scheduled alert belongs to. */
let holdOwner: object | null = null;
/** Each schedule or cancel takes a number; an older call that wakes up late does nothing. */
let holdSeq = 0;

/** The module that posts on this phone: the iPhone's loader or Android's. */
function holdModule(): NotificationsModule | null {
  return onIphone() ? NI() : N();
}

/**
 * R-775: schedule "Time's up" at the countdown's end, for this sheet (`owner`). A new countdown
 * replaces the last one. Nothing while a past workout is being edited or logged (no countdown
 * runs live there), and nothing for an end under a second away (the sheet rings itself).
 */
export async function scheduleHoldEnd(owner: object, endsAt: number, name: string, goalSec: number): Promise<void> {
  const n = holdModule();
  if (!n) return;
  const seq = ++holdSeq;
  holdOwner = owner;
  try {
    const store = await import('../store/activeWorkoutStore');
    if (store.isCorrecting(store.useActiveWorkout.getState())) return;
  } catch (e) {
    console.warn('[ForgeErr] hold alert: reading the workout', e);
  }
  try {
    await setupWorkoutAlerts();
    if (seq !== holdSeq) return;
    await n.cancelScheduledNotificationAsync(HOLD_ID);
    if (seq !== holdSeq) return;
    if (endsAt - Date.now() < 1000) return;
    await n.scheduleNotificationAsync(holdRequest(n, endsAt, name, goalSec, false));
  } catch (e) {
    console.warn('[ForgeErr] hold alert: scheduling', e);
  }
}

/** The "Time's up" request: at `endsAt`, or at once (`now`). The same id, so one replaces the other. */
function holdRequest(
  n: NotificationsModule,
  endsAt: number,
  name: string,
  goalSec: number,
  now: boolean,
): Parameters<NotificationsModule['scheduleNotificationAsync']>[0] {
  const prefs = useTrackerPrefs.getState();
  const quiet = !prefs.sounds;
  const words = holdAlertWords(name, goalSec);
  const data = { kind: 'hold', route: WORKOUT_ROUTE, endsAt };
  if (onIphone()) {
    return {
      identifier: HOLD_ID,
      content: {
        ...words,
        data,
        sound: iphoneRestSoundFile(prefs.restSound, quiet),
        // A timer the member started, as the rest alert (R-720).
        interruptionLevel: 'timeSensitive',
      },
      trigger: now ? null : { type: n.SchedulableTriggerInputTypes.DATE, date: endsAt },
    };
  }
  const channelId = holdChannel({ hasCard: hasRestCard(), quiet, restSound: prefs.restSound });
  return {
    identifier: HOLD_ID,
    content: { ...words, data, sound: quiet ? false : 'default', priority: 'max', color: color.accent },
    // Android: a trigger with only the channel posts at once, on that channel.
    trigger: now ? { channelId } : { type: n.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId },
  };
}

/**
 * R-775 (G5 review, finding 1): the sheet's own clock reached zero while MettleUp was not open
 * (Android can keep it ticking with the phone locked). Saving the set must not call off a "Time's
 * up" whose alarm runs late (an inexact alarm without "Alarms & reminders"): this sheet lets go of
 * it at once, so the save's cancel passes it by, and it rings now unless it already rang.
 */
export async function ringHoldEndNow(owner: object, endsAt: number, name: string, goalSec: number): Promise<void> {
  if (holdOwner !== owner) return;
  const n = holdModule();
  if (!n) return;
  const seq = ++holdSeq;
  holdOwner = null;
  try {
    const shown = await n.getPresentedNotificationsAsync();
    if (shown.some((x) => x.request.identifier === HOLD_ID)) return;
    // A new countdown scheduled meanwhile owns the id now: leave it.
    if (seq !== holdSeq) return;
    await n.scheduleNotificationAsync(holdRequest(n, endsAt, name, goalSec, true));
  } catch (e) {
    console.warn('[ForgeErr] hold alert: ringing at the end', e);
  }
}

/**
 * R-775: cancel this sheet's "Time's up" and clear a shown one (paused, saved, closed, or the
 * countdown ended in the app). Another sheet's alert is left alone. `dismiss` false keeps a shown
 * one: Android can still run the sheet's clock with the phone locked, and saving the set there must
 * not pull the alert away a moment after it rang.
 */
export async function cancelHoldEnd(owner: object, dismiss = true): Promise<void> {
  if (holdOwner !== owner) return;
  const n = holdModule();
  if (!n) return;
  ++holdSeq;
  holdOwner = null;
  try {
    await n.cancelScheduledNotificationAsync(HOLD_ID);
    if (dismiss) await n.dismissNotificationAsync(HOLD_ID);
  } catch (e) {
    console.warn('[ForgeErr] hold alert: cancelling', e);
  }
}

/** R-775 (G2 A2): a "Time's up" left from an app the system closed would ring later for nothing. */
async function cancelLeftoverHold(n: NotificationsModule): Promise<void> {
  try {
    await n.cancelScheduledNotificationAsync(HOLD_ID);
  } catch (e) {
    console.warn('[ForgeErr] hold alert: clearing a leftover one', e);
  }
}

/** R-775: "Time's up" shows (and sounds) whenever MettleUp is not fully open. */
function holdBehaviour(): { shouldShowBanner: boolean; shouldShowList: boolean; shouldPlaySound: boolean; shouldSetBadge: boolean } {
  const on = AppState.currentState !== 'active';
  return { shouldShowBanner: on, shouldShowList: on, shouldPlaySound: on, shouldSetBadge: false };
}

/**
 * The words under "Rest is over", the same on both phones: the next set, or after the last set
 * "All sets done · Finish when ready" (v0.37.1, C9), or "Time for your next set". PURE.
 */
export function restOverText(nextLabel: string | null, done?: CardDone | null): string {
  return nextLabel ? `Next: ${nextLabel}` : restEndsWorkout(nextLabel, done) ? ALL_DONE_TEXT : 'Time for your next set';
}

/**
 * R-720: should the iPhone show (and sound) a "Rest is over" that arrives while the app is in
 * front? Hidden only when the app is fully open ("active") AND its own timer rings for this same
 * rest (the timer's end, or the rest that just ended): then the in-app sound and buzz are the
 * alert (R-715), never two. Control Centre pulled down ("inactive", the in-app bell stays
 * silent) or a timer lost when the system closed the app: the banner is the only alert. PURE.
 */
export function iphoneRestBanner(
  alertEndsAt: unknown,
  appState: string,
  rest: { endsAt: number | null; overFrom: number | null },
): boolean {
  if (appState !== 'active') return true;
  const at = typeof alertEndsAt === 'number' ? alertEndsAt : Number(alertEndsAt);
  if (!Number.isFinite(at)) return true;
  const same = (v: number | null): boolean => v != null && Math.abs(v - at) < 1000;
  // G5 review: +15 tapped a moment before the end, so the old alert fired before it was moved. The
  // timer on screen still runs to a later end: hidden (the moved alert is the one that counts).
  if (rest.endsAt != null && rest.endsAt - at >= 1000) return false;
  return !(same(rest.endsAt) || same(rest.overFrom));
}

/** The rest the iPhone alert was last scheduled for (to move it on -15/+15 or a sound change). */
let iphoneLast: { endsAt: number; nextLabel: string | null; startedAt: number; done: CardDone | null | undefined } | null = null;
/** G2 A3: each schedule or cancel takes a number; an older call that wakes up late does nothing. */
let iphoneSeq = 0;

function tapRecord(v: unknown): Record<string, unknown> | null {
  if (typeof v === 'string') {
    try {
      return tapRecord(JSON.parse(v) as unknown);
    } catch {
      return null;
    }
  }
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/**
 * F444 (D9): the page a tapped or arrived notification names. Android's data holds `route` itself (the library
 * parses the push's `body` string into it); an iPhone push from the gym server (deploy/hq/apns.js) may hand over
 * Apple's whole payload, where `route` sits in the top-level `body` dictionary. Reads all three shapes. PURE.
 */
export function alertRouteOf(data: unknown): string | null {
  const r = tapRecord(data);
  if (!r) return null;
  if (typeof r.route === 'string') return r.route;
  const body = tapRecord(r.body);
  return body && typeof body.route === 'string' ? body.route : null;
}

/** F444: the notification's `kind`, from the data itself or its `body` (iPhone push). PURE. */
export function alertKindOf(data: unknown): string | undefined {
  const r = tapRecord(data);
  if (!r) return undefined;
  if (typeof r.kind === 'string') return r.kind;
  const body = tapRecord(r.body);
  return body && typeof body.kind === 'string' ? body.kind : undefined;
}

/**
 * F444 (D8, R9): what the iPhone shows for a gym pop-up (a message, offer, note or the MettleUp team's reply) that
 * arrives with the app open: a banner and the list, no app badge, and no sound during a live workout (as Android,
 * shop/gymPopup.ts). Null = not a gym pop-up. PURE.
 */
export function iphoneGymBanner(
  data: unknown,
  workoutOpen: boolean,
): { shouldShowBanner: boolean; shouldShowList: boolean; shouldPlaySound: boolean; shouldSetBadge: boolean } | null {
  if (alertKindOf(data) !== 'gym-message') return null;
  return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: !workoutOpen, shouldSetBadge: false };
}

/** F444: is this pop-up from the gym this phone is in, with "Messages from my gym" on? Not known (starting up): yes. */
async function iphoneGymWanted(data: unknown): Promise<boolean> {
  try {
    const [{ useGymShop }, { usePhonePrefs }, { gymPushWanted }] = await Promise.all([
      import('@/shop/gymStore'),
      import('../phone/phonePrefs'),
      import('@/shop/pushPlan'),
    ]);
    if (!useGymShop.persist.hasHydrated() || !usePhonePrefs.persist.hasHydrated()) return true;
    return gymPushWanted(data, { gymId: useGymShop.getState().link?.gymId ?? null, switchOn: usePhonePrefs.getState().gymMessagesOn });
  } catch (e) {
    console.warn('[ForgeErr] gym push: reading the gym and the switch', e);
    return true;
  }
}

async function setupIphoneAlerts(): Promise<void> {
  const n = NI();
  if (!n) return;
  await cancelLeftoverHold(n);
  try {
    n.setNotificationHandler({
      handleNotification: async (notification) => {
        const data = notification.request.content.data as { kind?: string; endsAt?: unknown } | null;
        const none = { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };
        if (data?.kind === 'hold') return holdBehaviour();
        // F444: a pop-up from the gym shows with the app open too (Android does the same).
        const gym = iphoneGymAlertsOn() ? iphoneGymBanner(data, liveWorkout() != null) : null;
        if (gym) {
          if (!(await iphoneGymWanted(data))) return none;
          // R-1136: a changed plan or new measurements: the page that shows them reads the gym again, as on Android
          // (noticeAlertsRun.onPushArrived, which an iPhone does not run).
          void import('@/shop/gymFresh')
            .then((m) => m.gymSaidChanged(data, false))
            .catch((e: unknown) => console.warn('[ForgeErr] gym push: telling the open page', e));
          // One line per gym pop-up that lands with MettleUp in front: the iPhone run (ios.yml, F444) reads it, since
          // a test runner cannot see the iPhone's banner over the app.
          console.log(`[ForgeGymPush] gym pop-up with the app in front: shown${gym.shouldPlaySound ? '' : ' quietly'}`);
          return gym;
        }
        if (data?.kind !== 'rest') return none;
        let show = true;
        try {
          const { useRestTimer } = await import('../store/restTimerStore');
          const s = useRestTimer.getState();
          show = iphoneRestBanner(data.endsAt, AppState.currentState, { endsAt: s.endsAt, overFrom: s.overFrom });
        } catch (e) {
          console.warn('[ForgeErr] rest alert: reading the timer on iPhone', e);
        }
        // One line per alert that lands with MettleUp in front: the iPhone run (ios.yml, R-720) reads
        // it to prove "never two alerts for one rest" (a test runner cannot see the iPhone's banner).
        console.log(`[ForgeRest] rest alert with the app in front: ${show ? 'shown' : 'hidden'}`);
        return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
      },
    });
  } catch (e) {
    console.warn('[ForgeErr] rest alert: iPhone handler', e);
  }
  try {
    // Back in the app: an old "Rest is over" left in Notification Centre is cleared (the scheduled
    // one of a rest still running is not touched: only a delivered one is dismissed).
    AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      void Promise.resolve(n.dismissNotificationAsync(REST_ID)).catch((e: unknown) =>
        console.warn('[ForgeErr] rest alert: clearing an old one on iPhone', e),
      );
    });
  } catch (e) {
    console.warn('[ForgeErr] rest alert: iPhone app-state listener', e);
  }
  try {
    // G2 A6: Workout sounds or the rest sound changed mid-rest: the alert gets the new sound.
    useTrackerPrefs.subscribe((p, prev) => {
      if (p.sounds === prev.sounds && p.restSound === prev.restSound) return;
      const last = iphoneLast;
      if (last && last.endsAt - Date.now() >= 1000) void scheduleIphoneRest(last.endsAt, last.nextLabel, last.startedAt, last.done);
    });
  } catch (e) {
    console.warn('[ForgeErr] rest alert: iPhone sound changes', e);
  }
}

async function scheduleIphoneRest(
  endsAt: number,
  nextLabel: string | null,
  startedAt: number,
  done: CardDone | null | undefined,
): Promise<void> {
  const n = NI();
  if (!n) return;
  const seq = ++iphoneSeq;
  // -15/+15 send no "done": the same rest keeps the one it had ("All sets done" stays).
  const keep = done !== undefined ? done : iphoneLast && iphoneLast.startedAt === startedAt ? iphoneLast.done : undefined;
  iphoneLast = { endsAt, nextLabel, startedAt, done: keep };
  try {
    await setupWorkoutAlerts();
    if (seq !== iphoneSeq) return;
    await n.cancelScheduledNotificationAsync(REST_ID);
    if (seq !== iphoneSeq) return;
    if (endsAt - Date.now() < 1000) return;
    const prefs = useTrackerPrefs.getState();
    await n.scheduleNotificationAsync({
      identifier: REST_ID,
      content: {
        title: 'Rest is over',
        body: restOverText(nextLabel, keep),
        data: { kind: 'rest', route: WORKOUT_ROUTE, endsAt },
        sound: iphoneRestSoundFile(prefs.restSound, !prefs.sounds),
        // A timer the member set: Apple allows Time Sensitive here; it shows through a Focus only
        // if the member lets it. Critical Alerts are never asked for.
        interruptionLevel: 'timeSensitive',
      },
      trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: endsAt },
    });
  } catch (e) {
    console.warn('[ForgeErr] rest alert: scheduling on iPhone', e);
  }
}

/**
 * R-720: cancel the iPhone "Rest is over" and clear a shown one. Does nothing on Android (the
 * native rest card has its own). G2 A2: also called after a tick with no rest after it.
 */
export async function cancelIphoneRestAlert(): Promise<void> {
  const n = NI();
  if (!n) return;
  ++iphoneSeq;
  iphoneLast = null;
  try {
    await n.cancelScheduledNotificationAsync(REST_ID);
    await n.dismissNotificationAsync(REST_ID);
  } catch (e) {
    console.warn('[ForgeErr] rest alert: cancelling on iPhone', e);
  }
}

let iphoneAsked = false;

/**
 * The workout's ask for rest alerts. iPhone (R-720): Apple's "Allow notifications" pop-up, once per
 * app run and only while the iPhone can still show it; alerts and sound, no badge. Android: the
 * same ask as before (ensureAlertPermission).
 */
export async function ensureRestAlertPermission(): Promise<void> {
  if (!onIphone()) return ensureAlertPermission();
  const n = NI();
  if (!n || iphoneAsked) return;
  iphoneAsked = true;
  try {
    await setupWorkoutAlerts();
    const cur = await n.getPermissionsAsync();
    if (!cur.granted && cur.canAskAgain) {
      await n.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
    }
  } catch (e) {
    console.warn('[ForgeErr] rest alert: asking on iPhone', e);
  }
}

/** An iPhone that may have gym pop-ups (the switch, shop/iphoneGymAlerts.ts). */
const iphoneGymPopups = (): boolean => onIphone() && iphoneGymAlertsOn();

/**
 * F444 (D6): the ask for gym pop-ups ("Messages from my gym"). Android: ensureAlertPermission, unchanged. iPhone:
 * Apple's pop-up, the same ask as the rest alerts' and sharing their once-per-run flag, so one app run never asks
 * twice; a member who allowed rest alerts before is not asked again. Then the push address is saved (syncPushToken).
 * While the switch in shop/iphoneGymAlerts.ts is off, all three below go Android's way, which asks and says nothing on
 * an iPhone (as before F444).
 */
export async function ensureGymNoticePermission(): Promise<void> {
  if (!iphoneGymPopups()) return ensureAlertPermission();
  await ensureRestAlertPermission();
  try {
    const { syncPushToken } = await import('@/shop/pushToken');
    await syncPushToken();
  } catch (e) {
    console.warn('[ForgeErr] gym push: saving after the iPhone ask', e);
  }
}

/**
 * F444 (F450 on iPhone): would the gym ask show Apple's or Android's question now? Not asked yet in this app run, not
 * allowed, and the phone will still show it. Never asks; false when unknown.
 */
export async function canAskForGymNotices(): Promise<boolean> {
  if (!iphoneGymPopups()) return canAskForAlerts();
  const n = NI();
  if (!n || iphoneAsked) return false;
  try {
    const cur = await n.getPermissionsAsync();
    return !cur.granted && cur.canAskAgain === true;
  } catch (e) {
    console.warn('[ForgeErr] notifications: reading whether the iPhone can still ask', e);
    return false;
  }
}

/**
 * F444 (R6): can no gym pop-up show on this phone now (the row under the switch)? iPhone: Apple's answer was no, or the
 * member was never asked (review 24 Dec 2026: a join asks nothing, so without the row she never learns of it; the row
 * then says "tap", canAskForGymNotices). Android: notificationsGranted. Null = unknown.
 */
export async function gymNoticesBlocked(): Promise<boolean | null> {
  if (!iphoneGymPopups()) {
    const g = await notificationsGranted();
    return g == null ? null : !g;
  }
  const p = await iphoneAlertPermission();
  return p == null ? null : p.granted !== true;
}

/**
 * R-720: rest alerts as the iPhone allows them now. Null = not an iPhone or unknown. `silenced` =
 * MettleUp's sounds are switched off in iPhone Settings. `granted` null = never asked yet (not
 * "blocked": the workout asks first). Never asks — only reads.
 */
export async function iphoneAlertPermission(): Promise<{ granted: boolean | null; silenced: boolean } | null> {
  const n = NI();
  if (!n) return null;
  try {
    const cur = await n.getPermissionsAsync();
    const granted = cur.granted === true ? true : String(cur.status) === 'undetermined' ? null : false;
    return { granted, silenced: granted === true && cur.ios?.allowsSound === false };
  } catch (e) {
    console.warn('[ForgeErr] rest alert: reading iPhone permission', e);
    return null;
  }
}

let setupDone: Promise<void> | null = null;

/** Channels + foreground behaviour. Idempotent; safe to call often. */
export function setupWorkoutAlerts(): Promise<void> {
  if (setupDone) return setupDone;
  if (onIphone()) {
    setupDone = setupIphoneAlerts();
    return setupDone;
  }
  setupDone = (async () => {
    const n = N();
    if (!n) return;
    await cancelLeftoverHold(n);
    try {
      n.setNotificationHandler({
        handleNotification: async (notification) => {
          const kind = (notification.request.content.data as { kind?: string } | null)?.kind;
          // R-775: the countdown's own bell rings when the app is open; otherwise this is the alert.
          if (kind === 'hold') return holdBehaviour();
          const open = AppState.currentState === 'active';
          if (kind === 'rest' && !open) {
            // Screen off / app in the background: this IS the alert.
            return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false };
          }
          // R-153 step 2: a gym message or offer pushed by the gym pops up even with the app open
          // (the 15-minute check never posts one while the app is in front). No sound over a workout:
          // R-501, it is posted again on a quiet channel, since a "no sound" answer never pops up.
          const gym = gymPopupPlan(kind, liveWorkout() != null);
          if (gym) {
            if (gym.repostQuietly) {
              void import('@/shop/noticeAlertsRun')
                .then((m) => m.repostGymMessageQuietly(notification.request))
                .catch((e: unknown) => console.warn('[ForgeErr] gym notices: the quiet pop-up', e));
            }
            return gym.behavior;
          }
          if (kind === 'gym') {
            // R-86: a reminder from the gym (9:30 am) is shown even with the app open; it is the
            // gym's news, not a sound the app already plays. Its channel decides the sound — but
            // none while a workout is open (review NIT 6: never a ping over the rest timer).
            return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: liveWorkout() == null, shouldSetBadge: false };
          }
          // App open: the on-screen timer already rings — no banner, no sound.
          // The ongoing card still lists in the shade.
          return {
            shouldShowBanner: false,
            shouldShowList: kind === 'workout',
            shouldPlaySound: false,
            shouldSetBadge: false,
          };
        },
      });
      // R-501 follow-up: a gym push (data-only) that arrives with the app open in front is never posted by
      // the library and never reaches the handler above; the app posts it itself (gymPopup.frontPushPost).
      // This listener only hears pushes while the app is in front, so a push in the background is not doubled.
      try {
        n.addNotificationReceivedListener((notification) => {
          // R-1206: the membership card that is open reads the plan again (one note counts once, planRequestNews).
          planRequestPushArrived(notification);
          const post = frontPushPost(notification.request, liveWorkout() != null);
          if (!post) return;
          void import('@/shop/noticeAlertsRun')
            .then((m) => m.postPushInFront(post))
            .catch((e: unknown) => console.warn('[ForgeErr] gym push: showing it with the app open', e));
        });
      } catch (e) {
        console.warn('[ForgeErr] gym push: listening with the app open', e);
      }
      // 15 Oct 2026: with the native rest card, "Rest is over" is posted natively on its own channel
      // with the app's rest sound (RestCard.kt); this old JS channel ("rest-timer", the phone's
      // default tone) is then not made at all, so it cannot come back after the card deletes it.
      if (!hasRestCard()) await n.setNotificationChannelAsync(REST_CHANNEL, {
        name: 'Rest timer',
        description: 'Tells you when your rest is over',
        importance: n.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 150, 250],
        enableVibrate: true,
        lockscreenVisibility: n.AndroidNotificationVisibility.PUBLIC,
        showBadge: false,
      });
      await n.setNotificationChannelAsync(ONGOING_CHANNEL, {
        name: 'Workout in progress',
        description: 'Shows your open workout so you can jump back in',
        importance: n.AndroidImportance.LOW,
        sound: null,
        enableVibrate: false,
        lockscreenVisibility: n.AndroidNotificationVisibility.PUBLIC,
        showBadge: false,
      });
    } catch {
      // Notifications unavailable — the in-app timer still works.
    }
  })();
  return setupDone;
}

let askedThisRun = false;

/** Ask once per app run, and only if Android will still show the prompt. */
export async function ensureAlertPermission(): Promise<void> {
  const n = N();
  if (!n || askedThisRun) return;
  askedThisRun = true;
  try {
    await setupWorkoutAlerts();
    const cur = await n.getPermissionsAsync();
    if (!cur.granted && cur.canAskAgain) await n.requestPermissionsAsync();
  } catch {
    // ignore
  }
}

/**
 * F450 (R-1103): would `ensureAlertPermission` show Android's question now? Not asked yet in this app run, not
 * granted, and Android will still show it. Never asks; false when unknown.
 */
export async function canAskForAlerts(): Promise<boolean> {
  const n = N();
  if (!n || askedThisRun) return false;
  try {
    const cur = await n.getPermissionsAsync();
    return !cur.granted && cur.canAskAgain === true;
  } catch (e) {
    console.warn('[ForgeErr] notifications: reading whether Android can still ask', e);
    return false;
  }
}

/**
 * Phase 2 (RT-02): are notifications on for ForgeAI? Null = unknown (web, tests, no module).
 * Never asks — only reads.
 */
export async function notificationsGranted(): Promise<boolean | null> {
  const n = N();
  if (!n) return null;
  try {
    const cur = await n.getPermissionsAsync();
    return cur.granted === true;
  } catch {
    return null;
  }
}

/**
 * Schedule (or move) the "Rest is over" alert. v0.26.1: on a build with the native rest card
 * (`restCard.ts`) the card shows the rest — also on the watch — and posts "Rest is over" itself,
 * so the old scheduled alert is only cancelled. Without it, the Phase 1 alert as before.
 */
export async function scheduleRestEnd(
  endsAt: number,
  nextLabel: string | null,
  startedAt: number = Date.now(),
  /** Phase 6: the row the card's "Done" ticks (left out: the card keeps the one it has). */
  done?: CardDone | null,
): Promise<void> {
  if (onIphone()) return scheduleIphoneRest(endsAt, nextLabel, startedAt, done);
  const quiet = !useTrackerPrefs.getState().sounds;
  const onCard = showRestCard(startedAt, endsAt, nextLabel, quiet, done);
  const n = N();
  if (!n) return;
  try {
    if (onCard) {
      await n.cancelScheduledNotificationAsync(REST_ID);
      await n.dismissNotificationAsync(REST_ID);
      return;
    }
    await setupWorkoutAlerts();
    await n.cancelScheduledNotificationAsync(REST_ID);
    if (endsAt - Date.now() < 1000) return;
    await n.scheduleNotificationAsync({
      identifier: REST_ID,
      content: {
        title: 'Rest is over',
        // v0.37.1 (C9): after the last set nothing is next.
        body: restOverText(nextLabel, done),
        data: { kind: 'rest', route: WORKOUT_ROUTE },
        sound: quiet ? false : 'default',
        priority: 'max',
        color: color.accent,
      },
      // Review: with the native card in the build, its sound channel (the old one is deleted).
      // R-55 (review): the member's own rest-over sound (its channel, made by the native piece's setSound).
      trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: hasRestCard() ? overSoundChannel(useTrackerPrefs.getState().restSound) : REST_CHANNEL },
    });
  } catch {
    // ignore
  }
}

export async function cancelRestEnd(): Promise<void> {
  if (onIphone()) return cancelIphoneRestAlert();
  clearRestCard(true);
  const n = N();
  if (!n) return;
  try {
    await n.cancelScheduledNotificationAsync(REST_ID);
    await n.dismissNotificationAsync(REST_ID);
  } catch {
    // ignore
  }
}

/** Show or update the quiet "Workout in progress" card. */
export async function showWorkoutOngoing(title: string, body: string): Promise<void> {
  const n = N();
  if (!n) return;
  try {
    await setupWorkoutAlerts();
    await n.scheduleNotificationAsync({
      identifier: ONGOING_ID,
      content: {
        title,
        body,
        data: { kind: 'workout', route: WORKOUT_ROUTE },
        sticky: true,
        autoDismiss: false,
        sound: false,
        priority: 'low',
        color: color.accent,
      },
      trigger: { channelId: ONGOING_CHANNEL },
    });
  } catch {
    // ignore
  }
}

export async function clearWorkoutOngoing(): Promise<void> {
  const n = N();
  if (!n) return;
  try {
    await n.dismissNotificationAsync(ONGOING_ID);
  } catch {
    // ignore
  }
}

/**
 * Tap on either notification → `onRoute(route)`. Also handles the tap that
 * cold-started the app. Returns an unsubscribe function.
 */
/**
 * R-1099 F445 (design W5): `onRoute` also gets the tap's whole data, so the host can read the note kind
 * (shop/pushPlan.noteKindFromTap) and land a "you are verified" note on the Workout tab.
 */
export function listenForAlertTaps(onRoute: (route: string, data: unknown) => void): () => void {
  // R-720: on iPhone a tap on "Rest is over" (the only alert it posts) opens the workout too.
  const n = onIphone() ? NI() : N();
  if (!n) return () => undefined;
  const routeOf = alertRouteOf;
  let sub: { remove: () => void } | null = null;
  try {
    // A handled tap is forgotten at once, so a later re-mount of the app's screens
    // can't replay it and jump back into the workout on its own.
    const handle = (data: unknown): void => {
      const r = routeOf(data);
      try {
        n.clearLastNotificationResponse();
      } catch {
        // ignore
      }
      if (r) onRoute(r, data);
    };
    sub = n.addNotificationResponseReceivedListener((resp) => handle(resp.notification.request.content.data));
    void n
      .getLastNotificationResponseAsync()
      .then((resp) => {
        if (resp) handle(resp.notification.request.content.data);
      })
      .catch(() => undefined);
  } catch {
    // ignore
  }
  return () => sub?.remove();
}
