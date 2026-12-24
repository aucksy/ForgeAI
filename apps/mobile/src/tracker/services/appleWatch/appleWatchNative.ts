/**
 * R-1166: the door to the native Apple Watch link (`ForgeAppleWatch` in modules/forge-rest/ios). iPhone only, and only in
 * a build that carries the link: everywhere else there is no native part and nothing here does anything.
 *
 * `settle` and `clearAll` throw when they could not write: the caller must know, because the set then still waits.
 */
import { Platform } from 'react-native';

import { parseRestAsk, parseWaitingSets, type PhoneState, type RestAsk, type SetAnswer, type WatchSet } from './linkTypes';

interface NativeLink {
  /** This build carries the link. */
  linkOn(): boolean;
  /** The app's newest `PhoneState`, as JSON. */
  publish(json: string): void;
  /** The sets in the inbox with no answer yet, as JSON. */
  waitingSets(): string;
  /** The answer for one set: a `SetAnswer` as JSON. */
  settle(json: string): void | Promise<void>;
  /** The newest rest button of the watch, as JSON; null = none. It stays readable until a newer one. */
  restAsk(): string | null;
  /** "Erase all data": empty inbox, a new install id, and the watch hears that no workout is open. */
  clearAll(): void | Promise<void>;
  /** What Apple says now. `installed` counts only when `active` is true. */
  watchInfo(): { active?: boolean; paired?: boolean; installed?: boolean; reachable?: boolean };
  /** New sets, a rest button, or another state of the watch app (installed, removed, another watch). */
  addListener(event: 'onWatchSets', cb: () => void): { remove: () => void };
}

let mod: NativeLink | null | undefined;
function N(): NativeLink | null {
  if (mod !== undefined) return mod;
  mod = null;
  try {
    if (Platform.OS !== 'ios') return mod;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const core = require('expo-modules-core') as { requireOptionalNativeModule: (n: string) => unknown };
    mod = (core.requireOptionalNativeModule('ForgeAppleWatch') as NativeLink | null) ?? null;
  } catch {
    mod = null;
  }
  return mod;
}

/** Tests only: a stand-in for the native part (null: none). */
export function setAppleWatchNativeForTest(n: unknown): void {
  mod = n as NativeLink | null;
}

/** An iPhone build with the link in it. Never throws. */
export function appleWatchLinkOn(): boolean {
  try {
    return Platform.OS === 'ios' && N()?.linkOn() === true;
  } catch (e) {
    console.warn('[ForgeErr] the Apple Watch link did not answer', e);
    return false;
  }
}

/** Apple clearly says that no watch app is installed for this iPhone. No answer yet, or an error = false. Never throws. */
export function noAppleWatchApp(): boolean {
  try {
    const info = N()?.watchInfo();
    return info?.active === true && info.installed === false;
  } catch (e) {
    console.warn('[ForgeErr] the state of the Apple Watch app is not known; the link goes on', e);
    return false;
  }
}

export function publishToAppleWatch(state: PhoneState): void {
  try {
    N()?.publish(JSON.stringify(state));
  } catch (e) {
    console.warn('[ForgeErr] the workout was not handed to the Apple Watch', e);
  }
}

/**
 * The sets that wait for an answer, in the native order: watch by watch, each in the order they were logged. Never sorted
 * here: two watches each count their own `n`. Throws when the inbox cannot be read: that is not an empty inbox.
 */
export function waitingWatchSets(): WatchSet[] {
  return parseWaitingSets(JSON.parse(N()?.waitingSets() ?? '[]') as unknown);
}

/** R-1167: the newest rest button of the watch. Never throws: the sets go on without it, and the next look reads it again. */
export function appleWatchRestAsk(): RestAsk | null {
  try {
    return parseRestAsk(JSON.parse(N()?.restAsk() ?? 'null') as unknown);
  } catch (e) {
    console.warn('[ForgeErr] the rest button of the Apple Watch was not read; it is read again at the next look', e);
    return null;
  }
}

export async function settleWatchSet(answer: SetAnswer): Promise<void> {
  await N()?.settle(JSON.stringify(answer));
}

export async function clearAppleWatch(): Promise<void> {
  await N()?.clearAll();
}

/** New sets are in the inbox, a rest button came, or the watch app was installed or removed. Returns "stop listening". */
export function onAppleWatchSets(cb: () => void): () => void {
  try {
    const sub = N()?.addListener('onWatchSets', () => cb());
    return () => sub?.remove();
  } catch (e) {
    console.warn('[ForgeErr] the app cannot hear new Apple Watch sets; it looks for them when it comes to the front', e);
    return () => undefined;
  }
}
