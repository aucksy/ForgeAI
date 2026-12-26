/**
 * R-1097 change 1b (desk-adds-missing-member, E22 and E23; F434): the admin device keeps its alert address.
 *
 * A browser's push address can be dropped or changed by the browser itself (a key change, a cleared site, an update),
 * and the gym server then has nowhere to send the desk's alerts, although the person once turned alerts on here. So,
 * on start and each time the panel comes back to the front, this checks the address quietly and saves it again
 * through the existing save call (owner_save_web_push, 0076), never with a prompt or a message.
 *
 * It saves on a device where THIS sign-in turned alerts on (and for the next person of the same gym, see R-1315): a marker `mu.push.on` = { sign-in key tag, gym id,
 * endpoint }, set by every successful turn-on (shop/webPushApi.ts turnOnPush: the alerts card switch, the bell card
 * and "Needs you") and removed by "Turn off on this device" (turnOffPush) and by sign-out (auth/AuthProvider.tsx).
 * With a marker of another sign-in or another gym (a branch switch signs in with a new key) it does nothing: an
 * address is never moved to another gym (0076 saves by address, so a save would move it). A person who turned alerts
 * off keeps them off.
 *
 * R-1200: alerts turned on before the marker existed have an address and no marker. The gym server is then asked whose
 * alerts they are (this sign-in, or a branch whose key this device keeps), and the marker is written; nothing is saved.
 * Two more keys: `mu.push.device`, the gyms whose alerts were on here when the last person left, and `mu.push.off`,
 * the sign-ins (and their people) that turned alerts off here. A check that ends after its sign-in ended writes nothing.
 *
 * R-1315: on a shared computer alerts start again by themselves for the next person of the SAME gym (`mu.push.device`
 * holds it), as long as the browser still allows them and this person did not turn them off here: "off" is kept for the
 * person (`who`, the staff id), so it still counts at their next sign-in, also after a colleague turned alerts on. The
 * gym server then sends that person only what their own role may see (0076).
 *
 * E23: the marker also counts the starts in a row whose save failed; with "Needs you" it shows a line when a device
 * that was on is now off (permission now 'denied', or 2 failed starts in a row). Existing words only (PUSH_WORDS).
 *
 * The rules are PURE (keepPushAlive takes the browser and the server as `env`); the browser parts are at the end.
 */
import { useEffect, useSyncExternalStore } from 'react';

import { isDemoLocked } from '../../lib/demoLock';
import { readBranchKeys } from '../branches/logic';
import type { KeyValueStore } from '../data/local';
import { call } from '../shop/api';
import { readCloudGym } from '../shop/cloudGym';
import { keyBytes, pushSupport, subscriptionParts, type PushSupport } from './webPush';
import { isNoSuchFunction } from './workoutOffer';

export const PUSH_MARKER_KEY = 'mu.push.on';
/** R-1200: the gyms whose alerts were on here when the last person left (a list of gym ids, the newest last). */
export const PUSH_DEVICE_KEY = 'mu.push.device';
/** R-1200: who turned alerts off here (a list of { gym, key tag, staff id }, the newest last). */
export const PUSH_OFF_KEY = 'mu.push.off';
/** Each of the two lists keeps at most this many. */
const LIST_MAX = 10;

export interface PushMarker {
  /** keyTag of the sign-in key that turned alerts on (never the key itself). */
  key: string;
  gym: string;
  /** The push address saved at that turn-on (or by the last keep-alive save). */
  endpoint: string;
  /** Starts in a row whose save failed (E23: 2 shows the "Needs you" line). */
  fails: number;
}

/** A short tag of a sign-in key (FNV-1a, 2 x 32 bits): tells two keys apart without keeping the key twice. PURE. */
export function keyTag(key: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ key.length;
  for (let i = 0; i < key.length; i += 1) {
    const c = key.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c ^ (i & 0xff), 0x5bd1e995) >>> 0;
  }
  return `${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}

function storeOf(s?: KeyValueStore): KeyValueStore | null {
  if (s) return s;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- the small store "Needs you" reads (E23)
let version = 0;
const listeners = new Set<() => void>();

function changed(): void {
  version += 1;
  for (const fn of [...listeners]) fn();
}

export function subscribePushState(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function pushStateVersion(): number {
  return version;
}

// ---------------------------------------------------------------- the marker

/** The marker, checked; null when there is none or it is not one. */
export function readPushMarker(s?: KeyValueStore): PushMarker | null {
  const st = storeOf(s);
  if (!st) return null;
  try {
    const raw = st.getItem(PUSH_MARKER_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Record<string, unknown> | null;
    if (!v || typeof v !== 'object') return null;
    if (typeof v.key !== 'string' || typeof v.gym !== 'string' || typeof v.endpoint !== 'string') return null;
    const fails = Number(v.fails);
    return { key: v.key, gym: v.gym, endpoint: v.endpoint, fails: Number.isFinite(fails) && fails > 0 ? Math.floor(fails) : 0 };
  } catch {
    return null;
  }
}

function writeMarker(m: PushMarker, s?: KeyValueStore): void {
  const st = storeOf(s);
  if (!st) return;
  try {
    st.setItem(PUSH_MARKER_KEY, JSON.stringify(m));
  } catch {
    // quiet: a browser that keeps nothing simply has no keep-alive
  }
  changed();
}

/** A successful turn-on by this sign-in (shop/webPushApi.ts turnOnPush). */
export function setPushMarker(signInKey: string, gymId: string, endpoint: string, s?: KeyValueStore): void {
  writeMarker({ key: keyTag(signInKey), gym: gymId, endpoint, fails: 0 }, s);
  forgetDevice(gymId, s);
}

/** "Turn off on this device" and sign-out: the keep-alive stops here. */
export function clearPushMarker(s?: KeyValueStore): void {
  const st = storeOf(s);
  try {
    st?.removeItem(PUSH_MARKER_KEY);
  } catch (e) {
    console.warn('[web push] could not clear the alerts marker', e);
  }
  changed();
}

/** Is the marker this sign-in's, at this gym? PURE. */
export function markerFits(m: PushMarker | null, signInKey: string, gymId: string): boolean {
  return m !== null && m.key === keyTag(signInKey) && m.gym === gymId;
}

/** A sign-in that ended for good (removed, or signed out elsewhere): its marker goes, another sign-in's stays. */
export function releaseAlertsOf(signInKey: string, s?: KeyValueStore): void {
  if (readPushMarker(s)?.key === keyTag(signInKey)) clearPushMarker(s);
}

// ---------------------------------------------------------------- R-1200: the device list and the "off" list

function readList<T>(name: string, is: (v: unknown) => v is T, s?: KeyValueStore): T[] {
  try {
    const v = JSON.parse(storeOf(s)?.getItem(name) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter(is) : [];
  } catch {
    return []; // a blocked store or a damaged value: nothing is remembered
  }
}

function writeList(name: string, list: readonly unknown[], s?: KeyValueStore): void {
  try {
    const st = storeOf(s);
    if (list.length === 0) st?.removeItem(name);
    else st?.setItem(name, JSON.stringify(list.slice(-LIST_MAX)));
  } catch {
    // quiet: a browser that keeps nothing simply remembers nothing
  }
}

interface OffEntry {
  gym: string;
  /** keyTag of the sign-in that tapped (never the key itself). */
  key: string;
  /** The person's staff id. A new sign-in has a new key, the person stays. Missing: an old owner key, or before R-1315. */
  who?: string;
}

const isText = (v: unknown): v is string => typeof v === 'string';
const isOff = (v: unknown): v is OffEntry => typeof v === 'object' && v !== null && isText((v as OffEntry).gym) && isText((v as OffEntry).key);

/** Were alerts on here for this gym when the last person left? */
export function deviceWants(gymId: string, s?: KeyValueStore): boolean {
  return readList(PUSH_DEVICE_KEY, isText, s).includes(gymId);
}

/** A person leaves: `was` is the marker as it stood just before it was cleared. No address: nothing to remember. */
export function rememberDevice(was: PushMarker | null, s?: KeyValueStore): void {
  if (!was || was.endpoint === '') return;
  writeList(PUSH_DEVICE_KEY, [...readList(PUSH_DEVICE_KEY, isText, s).filter((g) => g !== was.gym), was.gym], s);
}

export function forgetDevice(gymId: string, s?: KeyValueStore): void {
  const list = readList(PUSH_DEVICE_KEY, isText, s);
  if (list.includes(gymId)) writeList(PUSH_DEVICE_KEY, list.filter((g) => g !== gymId), s);
}

/** Did THIS sign-in turn alerts off here? Then the open page is quiet for this person. */
export function alertsOffHere(gymId: string, signInKey: string, s?: KeyValueStore): boolean {
  const tag = keyTag(signInKey);
  return readList(PUSH_OFF_KEY, isOff, s).some((o) => o.gym === gymId && o.key === tag);
}

/** An entry that speaks for this person: their sign-in, their staff id, or an entry that does not say whose it is. */
const speaksFor = (o: OffEntry, key: string, who?: string | null) => o.key === key || !isText(o.who) || o.who === who;

/** R-1315: did THIS person turn alerts off here, now or at an earlier sign-in? Then they do not start by themselves. */
export function personOffHere(gymId: string, signInKey: string, who?: string | null, s?: KeyValueStore): boolean {
  const key = keyTag(signInKey);
  return readList(PUSH_OFF_KEY, isOff, s).some((o) => o.gym === gymId && speaksFor(o, key, who));
}

/** Did anybody of this gym turn alerts off here? Then the sign-out question does not promise that they start again. */
export function gymOffHere(gymId: string, s?: KeyValueStore): boolean {
  return readList(PUSH_OFF_KEY, isOff, s).some((o) => o.gym === gymId);
}

/** R-1315: will alerts start again here by themselves when this person signs out and somebody of the gym signs in? */
export function startsAgainHere(signInKey: string, gymId: string, env: Pick<KeepAliveEnv, 'support' | 'permission' | 'store'> = BROWSER): boolean {
  const m = readPushMarker(env.store);
  if (env.support() !== 'yes' || env.permission() !== 'granted') return false;
  if (!markerFits(m, signInKey, gymId) || gymOffHere(gymId, env.store)) return false;
  return m?.endpoint !== '' || deviceWants(gymId, env.store);
}

export function setAlertsOff(gymId: string, signInKey: string, who?: string | null, s?: KeyValueStore): void {
  const key = keyTag(signInKey);
  const rest = readList(PUSH_OFF_KEY, isOff, s).filter((o) => o.gym !== gymId || (o.key !== key && (!isText(who) || o.who !== who)));
  writeList(PUSH_OFF_KEY, [...rest, isText(who) ? { gym: gymId, key, who } : { gym: gymId, key }], s);
}

/** This person turned alerts on here: their own "off" goes. A colleague's "off" stays (R-1315). */
export function clearAlertsOff(gymId: string, signInKey: string, who?: string | null, s?: KeyValueStore): void {
  const key = keyTag(signInKey);
  const list = readList(PUSH_OFF_KEY, isOff, s);
  const rest = list.filter((o) => o.gym !== gymId || !speaksFor(o, key, who));
  if (rest.length < list.length) writeList(PUSH_OFF_KEY, rest, s);
}

/** The keys this device keeps for the person's OTHER branches (branches/logic.ts), without the open gym. */
export function otherSignIns(): { gymId: string; key: string }[] {
  try {
    const gym = readCloudGym();
    return Object.entries(readBranchKeys(localStorage, gym?.person?.phone ?? ''))
      .filter(([gymId]) => gymId !== gym?.gymId)
      .map(([gymId, key]) => ({ gymId, key }));
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- the keep-alive (PURE over env)

/** A browser push subscription, as much as the keep-alive needs. */
export interface PushSub {
  toJSON(): unknown;
  /** The public key it was made with (applicationServerKey), when the browser says. */
  serverKey: Uint8Array | null;
  unsubscribe(): Promise<unknown>;
}

export interface KeepAliveEnv {
  support(): PushSupport;
  /** Notification.permission: 'granted' | 'denied' | 'default'. */
  permission(): string;
  /** Our Worker's public key (/api/push/web-key); null when it could not be read. */
  webKey(): Promise<string | null>;
  current(): Promise<PushSub | null>;
  subscribe(webKey: string): Promise<PushSub>;
  /** owner_web_push_on: does the server have this address for this sign-in? */
  isOn(signInKey: string, endpoint: string): Promise<boolean>;
  /** owner_save_web_push (0076), the call the turn-on uses. */
  save(signInKey: string, parts: { endpoint: string; p256dh: string; auth: string }): Promise<void>;
  store?: KeyValueStore;
  /** navigator.onLine; false: a failure is not counted (review fix). Missing: treated as online. */
  online?(): boolean;
  /** R-1200: is this sign-in still the one on this device? Missing: yes. */
  stillIn?(signInKey: string): boolean;
  /** R-1200: the kept keys of the person's other branches. Missing: none. */
  otherSignIns?(): { gymId: string; key: string }[];
}

/**
 * 'skip': nothing to do here (no support, no alerts, another sign-in or gym, never asked, no 0076, signed out meanwhile);
 * 'blocked': the marker is set but the browser now blocks alerts; 'kept': the server has this address;
 * 'saved': saved again; 'failed': it went wrong (quietly; tried again at the next start).
 */
export type KeepAliveResult = 'skip' | 'blocked' | 'kept' | 'saved' | 'failed';

function sameKey(a: Uint8Array | null, b: Uint8Array): boolean {
  if (!a) return true; // the browser does not say: never churn the address on a guess
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * R-1200: this browser may have an address and no marker (alerts turned on before the marker existed). Ask the gym
 * server whose alerts they are and write the marker; nothing is saved or moved. An error for the open gym goes up to
 * keepPushAlive ('failed', tried again); a kept branch key that is refused is passed over.
 */
async function findUnmarked(signIn: { key: string; gymId: string }, env: KeepAliveEnv, stillIn: () => boolean): Promise<KeepAliveResult> {
  const sub = await env.current();
  const endpoint = sub ? subscriptionParts(sub.toJSON())?.endpoint : undefined;
  if (!endpoint) return 'skip';
  const off = () => alertsOffHere(signIn.gymId, signIn.key, env.store);
  // A turn-on, a turn-off or a sign-out during the wait decides, never this older answer.
  const free = () => stillIn() && readPushMarker(env.store) === null;
  if (!off() && (await env.isOn(signIn.key, endpoint))) {
    if (!free() || off()) return 'skip';
    writeMarker({ key: keyTag(signIn.key), gym: signIn.gymId, endpoint, fails: 0 }, env.store);
    return 'kept';
  }
  for (const other of env.otherSignIns?.() ?? []) {
    let on = false;
    try {
      on = await env.isOn(other.key, endpoint);
    } catch (e) {
      console.warn('[web push] a kept branch key was not answered', e);
    }
    if (!on) continue;
    if (free()) writeMarker({ key: keyTag(other.key), gym: other.gymId, endpoint, fails: 0 }, env.store);
    return 'skip';
  }
  return 'skip';
}

/**
 * One quiet check (E22). `countFail`: a failure counts toward E23's "2 starts in a row" (the hook counts one per
 * page load, so coming back to the front does not count again). Never throws, never asks, never shows anything.
 */
export async function keepPushAlive(signIn: { key: string; gymId: string; who?: string | null }, env: KeepAliveEnv, countFail = true): Promise<KeepAliveResult> {
  let marker: PushMarker | null = null;
  const stillIn = () => env.stillIn?.(signIn.key) !== false;
  // Asked after every wait, before anything is made, saved or written: the person is still signed in, did not turn
  // alerts off meanwhile, and did not turn them on again with another address.
  const goesOn = (read: PushMarker) => {
    const now = readPushMarker(env.store);
    return stillIn() && markerFits(now, signIn.key, signIn.gymId) && now?.endpoint === read.endpoint && !alertsOffHere(signIn.gymId, signIn.key, env.store);
  };
  try {
    if (env.support() !== 'yes') return 'skip';
    if (!stillIn()) return 'skip';
    let mine = readPushMarker(env.store);
    if (!mine) {
      if (env.permission() !== 'granted') return 'skip';
      const found = await findUnmarked(signIn, env, stillIn);
      // A marker now: the alerts of another branch, or a turn-on during the wait. That one stands.
      if (found !== 'skip' || !stillIn() || readPushMarker(env.store)) return found;
    }
    if (!mine || !markerFits(mine, signIn.key, signIn.gymId)) {
      // Another gym: alerts are never moved.
      if (mine && mine.gym !== signIn.gymId) return 'skip';
      // R-1315: the next person of this gym. Not when this person turned alerts off here.
      if (env.permission() !== 'granted' || personOffHere(signIn.gymId, signIn.key, signIn.who, env.store) || !deviceWants(signIn.gymId, env.store)) return 'skip';
      // `fails: 1`: the first refusal already shows "Alerts are off for this device." The gym leaves the device list only
      // after a good save, so a start that failed is not forgotten at the next sign-out.
      mine = { key: keyTag(signIn.key), gym: signIn.gymId, endpoint: '', fails: 1 };
      writeMarker(mine, env.store);
    }
    marker = mine;
    const perm = env.permission();
    if (perm === 'denied') {
      changed();
      return 'blocked';
    }
    if (perm !== 'granted') return 'skip';

    const webKey = await env.webKey();
    let sub = await env.current();
    let fresh = false;
    if (!goesOn(mine)) return 'skip';
    if (sub && webKey && !sameKey(sub.serverKey, keyBytes(webKey))) {
      // Made with an old key: the push company would refuse our sends. A fresh one with today's key.
      await sub.unsubscribe();
      sub = null;
    }
    if (!sub) {
      if (!webKey) throw new Error('no push key to make a new address with');
      if (!goesOn(mine)) return 'skip';
      sub = await env.subscribe(webKey);
      fresh = true;
    }
    const parts = subscriptionParts(sub.toJSON());
    if (!parts) throw new Error('the browser gave no usable push address');
    const on = await env.isOn(signIn.key, parts.endpoint);
    // Before every write below: a check that ends after a sign-out or a turn-off must not bring the marker back.
    if (!goesOn(mine)) return 'skip';
    if (on && !fresh && parts.endpoint === mine.endpoint) {
      if (mine.fails > 0) writeMarker({ ...mine, fails: 0 }, env.store);
      return 'kept';
    }
    await env.save(signIn.key, parts);
    if (!goesOn(mine)) return 'skip';
    writeMarker({ key: keyTag(signIn.key), gym: signIn.gymId, endpoint: parts.endpoint, fails: 0 }, env.store);
    forgetDevice(signIn.gymId, env.store);
    return 'saved';
  } catch (e) {
    if (marker ? !goesOn(marker) : !stillIn()) return 'skip';
    if (isNoSuchFunction(e)) return 'skip'; // a gym server without 0076: nothing to keep
    console.warn('[web push] keeping this device\'s alerts', e);
    const now = marker && readPushMarker(env.store); // no marker at the start: nothing to count
    // Review fix: an offline open (or a network error) says nothing about this device's alerts: never counted, so two
    // offline opens do not show "Alerts are off for this device."
    const offline = env.online?.() === false || isNetworkError(e);
    if (now && countFail && !offline) writeMarker({ ...now, fails: now.fails + 1 }, env.store);
    return 'failed';
  }
}

/** A failure from the network, not from the alerts: fetch's TypeError, or its "Failed to fetch" / "NetworkError" words. PURE. */
export function isNetworkError(e: unknown): boolean {
  const message = e instanceof Error ? e.message : typeof e === 'string' ? e : String((e as { message?: unknown } | null)?.message ?? '');
  // fetch() rejects with a TypeError when the network is down: Chrome "Failed to fetch", Firefox "NetworkError when
  // attempting to fetch resource.", Safari "Load failed". A TypeError from a code bug does not match these words.
  return /failed to fetch|networkerror|network request failed|^load failed$|err_internet_disconnected/i.test(message.trim());
}

/** E23: the "Needs you" line for a device that was on and is now off; null: nothing to say. PURE. */
export type PushLost = 'blocked' | 'off' | null;

export function pushLostLine(p: { support: PushSupport; marker: PushMarker | null; fits: boolean; permission: string }): PushLost {
  if (p.support !== 'yes' || !p.marker || !p.fits) return null;
  if (p.permission === 'denied') return 'blocked';
  if (p.permission === 'granted' && p.marker.fails >= 2) return 'off';
  return null;
}

// ---------------------------------------------------------------- the browser

function browserSupport(): PushSupport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'no';
  const ua = navigator.userAgent || '';
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as unknown as { standalone?: boolean }).standalone === true;
  return pushSupport({ serviceWorker: 'serviceWorker' in navigator, pushManager: 'PushManager' in window, notification: 'Notification' in window, apple, standalone });
}

function browserPermission(): string {
  return typeof Notification === 'undefined' ? 'default' : Notification.permission;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const now = await navigator.serviceWorker.getRegistration();
  if (now) return now;
  const ready = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((done) => window.setTimeout(() => done(null), 8000))]);
  if (!ready) throw new Error('no service worker');
  return ready;
}

function wrap(s: PushSubscription): PushSub {
  const k = s.options?.applicationServerKey ?? null;
  return { toJSON: () => s.toJSON(), serverKey: k ? new Uint8Array(k) : null, unsubscribe: () => s.unsubscribe() };
}

const BROWSER: KeepAliveEnv = {
  support: browserSupport,
  permission: browserPermission,
  online: () => typeof navigator === 'undefined' || navigator.onLine !== false,
  webKey: async () => {
    const res = await fetch('/api/push/web-key', { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const body = (await res.json().catch((e: unknown) => {
      console.warn('[web push] the web key answer was not JSON', e);
      return null;
    })) as { key?: unknown } | null;
    return typeof body?.key === 'string' ? body.key : null;
  },
  current: async () => {
    const s = await (await registration()).pushManager.getSubscription();
    return s ? wrap(s) : null;
  },
  subscribe: async (webKey) => wrap(await (await registration()).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(webKey) as BufferSource })),
  isOn: async (signInKey, endpoint) => (await call<{ on?: boolean }>('owner_web_push_on', { p_key: signInKey, p_endpoint: endpoint }))?.on === true,
  save: async (signInKey, p) => {
    await call<unknown>('owner_save_web_push', { p_key: signInKey, p_endpoint: p.endpoint, p_p256dh: p.p256dh, p_auth: p.auth });
  },
  stillIn: (signInKey) => readCloudGym()?.ownerKey === signInKey,
  otherSignIns,
};

/** Did this failed check add to the marker's count? Not without a marker, and not with no internet. PURE. */
export function countedFail(before: PushMarker | null, after: PushMarker | null): boolean {
  return (after?.fails ?? 0) > (before?.fails ?? 0);
}

let failCountedThisLoad = false;
/** The sign-in that `failCountedThisLoad` speaks of: a new person starts afresh. */
let countedSignIn: string | null = null;

/** The sign-ins (key tags) whose first check has ended. A set: a late check of the old sign-in never undoes the new. */
const firstRunDone = new Set<string>();

/** R-1200: has the first check for this sign-in ended, with any answer? The count of devices is right only after it. */
export function pushFirstRunDone(signInKey: string): boolean {
  return firstRunDone.has(keyTag(signInKey));
}

/** One check, and the word that the first one of this sign-in has ended. */
export async function keepAliveRun(signIn: { key: string; gymId: string; who?: string | null }, env: KeepAliveEnv, countFail = true): Promise<KeepAliveResult> {
  try {
    return await keepPushAlive(signIn, env, countFail);
  } finally {
    const tag = keyTag(signIn.key);
    if (!firstRunDone.has(tag)) {
      firstRunDone.add(tag);
      changed();
    }
  }
}

/**
 * Called once from CrmApp.tsx (SessionRoot): on start and each time the panel comes back to the front. `signInKey`:
 * the online session key (null when signed out, offline-only or the demo gym).
 */
export function usePushKeepAlive(signInKey: string | null, gymId: string | null): void {
  useEffect(() => {
    if (!signInKey || !gymId || isDemoLocked()) return undefined;
    if (countedSignIn !== signInKey) {
      countedSignIn = signInKey;
      failCountedThisLoad = false;
    }
    let busy = false;
    let live = true;
    const run = () => {
      if (busy || !live) return;
      busy = true;
      const count = !failCountedThisLoad;
      const before = readPushMarker();
      void keepAliveRun({ key: signInKey, gymId, who: readCloudGym()?.person?.staffId }, BROWSER, count)
        .then((r) => {
          if (r === 'failed' && countedSignIn === signInKey && countedFail(before, readPushMarker())) failCountedThisLoad = true;
        })
        .finally(() => {
          busy = false;
        });
    };
    run();
    const onFront = () => {
      if (document.visibilityState === 'visible') run();
    };
    document.addEventListener('visibilitychange', onFront);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onFront);
    };
  }, [signInKey, gymId]);
}

/** E23 for "Needs you": the line to show for this sign-in, kept current as the keep-alive learns. */
export function usePushLost(signInKey: string | null, gymId: string | null): PushLost {
  useSyncExternalStore(subscribePushState, pushStateVersion, pushStateVersion);
  if (!signInKey || !gymId) return null;
  const marker = readPushMarker();
  return pushLostLine({ support: browserSupport(), marker, fits: markerFits(marker, signInKey, gymId), permission: browserPermission() });
}
