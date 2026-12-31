/**
 * R-506 phase 3: this browser's alerts with the admin app closed (logic/webPush.ts), and the gym's choice of when the
 * rest come (supabase/migrations/0076_panel_web_push.sql). Every gym-server call carries the owner's, desk's or
 * trainer's key; each browser is saved for that sign-in only (signing out stops its alerts).
 *
 * Until 0076 is on the server, the first call answers PGRST202 ("no such function"): this page then remembers
 * "not here" for the life of the page and the cards stay hidden (as alertsApi.ts does for 0075). The demo gym never
 * calls. The push company's address is made by the browser itself (pushManager.subscribe); the public key it needs
 * comes from our own Worker (/api/push/web-key, deploy/panel/webKey.js).
 */

import { isDemoLocked } from '../../lib/demoLock';
import {
  alertSettingsFrom,
  keyBytes,
  pushSupport,
  sendTestFrom,
  subscriptionParts,
  testAlertFrom,
  type AlertSettings,
  type PushSupport,
  type SendTestAnswer,
  type StoppedWhen,
  type TestAlertAnswer,
} from '../logic/webPush';
import { isNoSuchFunction } from '../logic/workoutOffer';
import { clearAlertsOff, clearPushMarker, forgetDevice, otherSignIns, readPushMarker, setAlertsOff, setPushMarker } from '../logic/pushKeepAlive';
import { call } from './api';
import { readCloudGym } from './cloudGym';

let missing = false;

/** True once the server said it has no 0076 (or in the demo gym). */
export function webPushMissing(): boolean {
  return missing || isDemoLocked();
}

async function guarded<T>(fn: () => Promise<T>): Promise<T | 'missing'> {
  if (webPushMissing()) return 'missing';
  try {
    return await fn();
  } catch (e) {
    if (isNoSuchFunction(e)) {
      if (!missing) console.info('[web push] this gym server has no alerts with the app closed yet (0076 not applied)');
      missing = true;
      return 'missing';
    }
    throw e;
  }
}

/** The gym's choice. 'missing': no 0076. */
export function getAlertSettings(key: string): Promise<AlertSettings | 'missing'> {
  return guarded(async () => {
    const s = alertSettingsFrom(await call<unknown>('owner_alert_settings', { p_key: key }));
    if (!s) throw new Error('unreadable answer');
    return s;
  });
}

/** The owner changes it. Throws OWNER_ONLY / INVALID as they came. */
export async function saveAlertSettings(key: string, s: Pick<AlertSettings, 'mode' | 'minute' | 'weekday'>): Promise<AlertSettings> {
  const r = await guarded(async () => alertSettingsFrom(await call<unknown>('owner_save_alert_settings', { p_key: key, p_mode: s.mode, p_minute: s.minute, p_weekday: s.weekday })));
  if (r === 'missing' || !r) throw new Error('not saved');
  return r;
}

/** What this browser can do. */
/** F658 (0230): the owner's choice for "Members who stopped coming". The whole settings come back. */
export async function saveStoppedAlert(key: string, when: StoppedWhen): Promise<AlertSettings> {
  const s = alertSettingsFrom(await call<unknown>('owner_save_stopped_alert', { p_key: key, p_when: when }));
  if (s?.stopped !== when) throw new Error('not saved');
  return s;
}

/**
 * F658 (0230): the record ids of the members who were in an alert of the last 7 days ("Just added" on the list). No answer, no
 * internet or an older gym server: nobody, and the list stands as before.
 */
export async function stoppedJustAdded(key: string): Promise<ReadonlySet<string>> {
  if (isDemoLocked()) return new Set();
  try {
    const r = await call<{ ok?: boolean; ids?: unknown }>('owner_stopped_new', { p_key: key });
    return new Set(Array.isArray(r?.ids) ? r.ids.filter((x): x is string => typeof x === 'string') : []);
  } catch (e) {
    if (!isNoSuchFunction(e)) console.warn('[web push] who is new on the list was not answered', e);
    return new Set();
  }
}

export function browserPushSupport(): PushSupport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'no';
  const ua = navigator.userAgent || '';
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as unknown as { standalone?: boolean }).standalone === true;
  return pushSupport({
    serviceWorker: 'serviceWorker' in navigator,
    pushManager: 'PushManager' in window,
    notification: 'Notification' in window,
    apple,
    standalone,
  });
}

/** The page's service worker (public/sw.js), or null within a few seconds when there is none. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const now = await navigator.serviceWorker.getRegistration();
  if (now) return now;
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((done) => window.setTimeout(() => done(null), 8000))]);
}

async function currentSubscription(): Promise<PushSubscription | null> {
  try {
    const reg = await registration();
    return reg ? await reg.pushManager.getSubscription() : null;
  } catch (e) {
    console.warn('[web push] reading this browser', e);
    return null;
  }
}

/** Is this browser saved for this sign-in? 'missing': no 0076. */
export async function pushIsOn(key: string): Promise<boolean | 'missing'> {
  if (webPushMissing()) return 'missing';
  if (browserPushSupport() !== 'yes' || Notification.permission !== 'granted') return false;
  const sub = await currentSubscription();
  const parts = sub ? subscriptionParts(sub.toJSON()) : null;
  if (!parts) return false;
  return guarded(async () => {
    const r = await call<{ ok?: boolean; on?: boolean }>('owner_web_push_on', { p_key: key, p_endpoint: parts.endpoint });
    return r?.on === true;
  });
}

export type TurnOn = 'on' | 'blocked' | 'unsupported' | 'not-ready' | 'missing';

/** Ask the browser once (from a tap), make the push address, save it for this sign-in. */
export async function turnOnPush(key: string): Promise<TurnOn> {
  if (webPushMissing()) return 'missing';
  if (browserPushSupport() !== 'yes') return 'unsupported';
  const answer = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (answer !== 'granted') return 'blocked';
  // R-1200: this person wants alerts here again, so their own "Turn off on this device" is over (R-1315: only theirs).
  const open = readCloudGym();
  if (open?.ownerKey === key) clearAlertsOff(open.gymId, key, open.person?.staffId);
  const reg = await registration();
  if (!reg) return 'unsupported';
  const res = await fetch('/api/push/web-key', { headers: { Accept: 'application/json' } });
  const body = (await res.json().catch((e: unknown) => {
    console.warn('[web push] the key answer was not readable', e);
    return null;
  })) as { key?: unknown } | null;
  if (!res.ok || typeof body?.key !== 'string') return 'not-ready';
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(body.key) as BufferSource });
  const parts = subscriptionParts(sub.toJSON());
  if (!parts) throw new Error('the browser gave no usable push address');
  const r = await guarded(() => call<unknown>('owner_save_web_push', { p_key: key, p_endpoint: parts.endpoint, p_p256dh: parts.p256dh, p_auth: parts.auth }));
  if (r === 'missing') return 'missing';
  // R-1097 1b (E22): this sign-in turned alerts on here, so the keep-alive may keep this device's address saved.
  const gym = readCloudGym();
  if (gym?.ownerKey === key) setPushMarker(key, gym.gymId, parts.endpoint);
  return 'on';
}

/** R-1200: are this browser's alerts the ones of the open gym? 'unknown': no answer, while another branch's key is kept. */
async function alertsAreOf(gymId: string, key: string): Promise<boolean | 'unknown'> {
  const marker = readPushMarker();
  if (marker) return marker.gym === gymId;
  if (otherSignIns().length === 0) return true;
  try {
    return (await pushIsOn(key)) === true;
  } catch (e) {
    console.warn('[web push] whose alerts these are was not answered', e);
    return 'unknown';
  }
}

/**
 * Stop alerts on this browser for this sign-in. R-1200: first the open page goes quiet for this person; the alerts of
 * another branch stay; then the marker, the push address and the gym server's record go. The server comes last and its
 * failure is only logged, so the switch never stays half on. 'unknown': nobody could say whose alerts these are, so
 * they may still come with the admin app closed, and the person must try again.
 */
export async function turnOffPush(key: string): Promise<'off' | 'unknown'> {
  const open = readCloudGym();
  const gymId = open?.gymId;
  if (gymId !== undefined) {
    setAlertsOff(gymId, key, open?.person?.staffId);
    forgetDevice(gymId);
    const his = await alertsAreOf(gymId, key);
    if (his === 'unknown') return 'unknown';
    if (!his) return 'off';
  }
  // R-1097 1b (E22): turned off stays off; the keep-alive never saves this device again.
  clearPushMarker();
  const sub = await currentSubscription();
  if (!sub) return 'off';
  const parts = subscriptionParts(sub.toJSON());
  await sub.unsubscribe().catch((e: unknown) => console.warn('[web push] unsubscribe', e));
  if (!parts) return 'off';
  await guarded(() => call<unknown>('owner_clear_web_push', { p_key: key, p_endpoint: parts.endpoint })).catch((e: unknown) => console.warn('[web push] turning off on the server', e));
  return 'off';
}

// ---------------------------------------------------------------- R-578 "Send a test alert" (0095)
// Its own "not here" flag: a server with 0076 but without 0095 keeps the alerts card and only hides the test button.
let testMissing = false;

/** True once the server said it has no 0095 (or in the demo gym). */
export function testAlertMissing(): boolean {
  return testMissing || webPushMissing();
}

async function testGuarded<T>(fn: () => Promise<T>): Promise<T | 'missing'> {
  if (testAlertMissing()) return 'missing';
  try {
    return await fn();
  } catch (e) {
    if (isNoSuchFunction(e)) {
      if (!testMissing) console.info('[web push] this gym server has no test alert yet (0095 not applied)');
      testMissing = true;
      return 'missing';
    }
    throw e;
  }
}

/** This browser's push address, or null. */
async function thisEndpoint(): Promise<string | null> {
  const sub = await currentSubscription();
  return sub ? (subscriptionParts(sub.toJSON())?.endpoint ?? null) : null;
}

/**
 * R-1200: does this device get the alerts of another gym or branch of this person? Only with a yes of the gym server,
 * asked with that branch's kept key. Looked at from the cheapest side: usually nothing is asked at all.
 */
export async function alertsElsewhere(gymId: string): Promise<boolean> {
  try {
    const marker = readPushMarker();
    if (!marker || marker.gym === gymId || marker.endpoint === '') return false;
    const other = otherSignIns().find((o) => o.gymId === marker.gym);
    if (!other || (await thisEndpoint()) !== marker.endpoint) return false;
    const r = await guarded(() => call<{ on?: boolean }>('owner_web_push_on', { p_key: other.key, p_endpoint: marker.endpoint }));
    return r !== 'missing' && r?.on === true;
  } catch (e) {
    console.warn('[web push] the other branch was not answered', e);
    return false;
  }
}

/** This browser's latest test alert. 'missing': no 0095; null: this browser has no push address. */
export async function readTestAlert(key: string): Promise<TestAlertAnswer | null | 'missing'> {
  if (testAlertMissing()) return 'missing';
  const endpoint = await thisEndpoint();
  if (!endpoint) return null;
  return testGuarded(async () => {
    const r = testAlertFrom(await call<unknown>('owner_test_alert', { p_key: key, p_endpoint: endpoint }));
    if (!r) throw new Error('unreadable answer');
    return r;
  });
}

/** Send a test alert to this browser only. */
export async function sendTestAlert(key: string): Promise<SendTestAnswer | 'missing'> {
  if (testAlertMissing()) return 'missing';
  const endpoint = await thisEndpoint();
  if (!endpoint) return { ok: false, error: 'NOT_ON', wait: 0 };
  return testGuarded(async () => sendTestFrom(await call<unknown>('owner_send_test_alert', { p_key: key, p_endpoint: endpoint })));
}

export function resetWebPushApiForTest(): void {
  missing = false;
  testMissing = false;
}
