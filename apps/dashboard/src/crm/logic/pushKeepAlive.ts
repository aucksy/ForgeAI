/**
 * R-1097 change 1b (desk-adds-missing-member, E22 and E23; F434): the admin device keeps its alert address.
 *
 * A browser's push address can be dropped or changed by the browser itself (a key change, a cleared site, an update),
 * and the gym server then has nowhere to send the desk's alerts, although the person once turned alerts on here. So,
 * on start and each time the panel comes back to the front, this checks the address quietly and saves it again
 * through the existing save call (owner_save_web_push, 0076), never with a prompt or a message.
 *
 * It runs ONLY on a device where THIS sign-in turned alerts on: a marker `mu.push.on` = { sign-in key tag, gym id,
 * endpoint }, set by every successful turn-on (shop/webPushApi.ts turnOnPush: the alerts card switch, the bell card
 * and "Needs you") and removed by "Turn off on this device" (turnOffPush) and by sign-out (auth/AuthProvider.tsx).
 * With no marker, or a marker of another sign-in or another gym (a branch switch signs in with a new key), it does
 * nothing: a person who turned alerts off keeps them off, and an address is never moved to another gym (0076 saves
 * by address, so a save would move it).
 *
 * E23: the marker also counts the starts in a row whose save failed; with "Needs you" it shows a line when a device
 * that was on is now off (permission now 'denied', or 2 failed starts in a row). Existing words only (PUSH_WORDS).
 *
 * The rules are PURE (keepPushAlive takes the browser and the server as `env`); the browser parts are at the end.
 */
import { useEffect, useSyncExternalStore } from 'react';

import { isDemoLocked } from '../../lib/demoLock';
import type { KeyValueStore } from '../data/local';
import { call } from '../shop/api';
import { keyBytes, pushSupport, subscriptionParts, type PushSupport } from './webPush';
import { isNoSuchFunction } from './workoutOffer';

export const PUSH_MARKER_KEY = 'mu.push.on';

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
}

/**
 * 'skip': nothing to do here (no support, no marker, another sign-in or gym, never asked, no 0076);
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
 * One quiet check (E22). `countFail`: a failure counts toward E23's "2 starts in a row" (the hook counts one per
 * page load, so coming back to the front does not count again). Never throws, never asks, never shows anything.
 */
export async function keepPushAlive(signIn: { key: string; gymId: string }, env: KeepAliveEnv, countFail = true): Promise<KeepAliveResult> {
  let marker: PushMarker | null = null;
  try {
    if (env.support() !== 'yes') return 'skip';
    const mine = readPushMarker(env.store);
    if (!mine || !markerFits(mine, signIn.key, signIn.gymId)) return 'skip';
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
    if (sub && webKey && !sameKey(sub.serverKey, keyBytes(webKey))) {
      // Made with an old key: the push company would refuse our sends. A fresh one with today's key.
      await sub.unsubscribe();
      sub = null;
    }
    if (!sub) {
      if (!webKey) throw new Error('no push key to make a new address with');
      sub = await env.subscribe(webKey);
      fresh = true;
    }
    const parts = subscriptionParts(sub.toJSON());
    if (!parts) throw new Error('the browser gave no usable push address');
    const on = await env.isOn(signIn.key, parts.endpoint);
    if (on && !fresh && parts.endpoint === mine.endpoint) {
      if (mine.fails > 0) writeMarker({ ...mine, fails: 0 }, env.store);
      return 'kept';
    }
    await env.save(signIn.key, parts);
    writeMarker({ key: keyTag(signIn.key), gym: signIn.gymId, endpoint: parts.endpoint, fails: 0 }, env.store);
    return 'saved';
  } catch (e) {
    if (isNoSuchFunction(e)) return 'skip'; // a gym server without 0076: nothing to keep
    console.warn('[web push] keeping this device\'s alerts', e);
    const now = readPushMarker(env.store) ?? marker;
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
};

let failCountedThisLoad = false;

/**
 * Called once from CrmApp.tsx (SessionRoot): on start and each time the panel comes back to the front. `signInKey`:
 * the online session key (null when signed out, offline-only or the demo gym).
 */
export function usePushKeepAlive(signInKey: string | null, gymId: string | null): void {
  useEffect(() => {
    if (!signInKey || !gymId || isDemoLocked()) return undefined;
    let busy = false;
    let live = true;
    const run = () => {
      if (busy || !live) return;
      busy = true;
      const count = !failCountedThisLoad;
      void keepPushAlive({ key: signInKey, gymId }, BROWSER, count)
        .then((r) => {
          if (r === 'failed') failCountedThisLoad = true;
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
