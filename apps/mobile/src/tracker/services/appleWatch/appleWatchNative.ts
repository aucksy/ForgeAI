/**
 * R-1166: the door to the native Apple Watch link (`ForgeAppleWatch` in modules/forge-rest/ios). iPhone only, and only in
 * a build that carries the link: everywhere else there is no native part and nothing here does anything.
 *
 * `settle` and `clearAll` throw when they could not write: the caller must know, because the set then still waits.
 */
import { Platform } from 'react-native';

import { parseWaitingSets, type PhoneState, type SetAnswer, type WatchSet } from './linkTypes';

interface NativeLink {
  /** This build carries the link. */
  linkOn(): boolean;
  /** The app's newest `PhoneState`, as JSON. */
  publish(json: string): void;
  /** The sets in the inbox with no answer yet, as JSON. */
  waitingSets(): string;
  /** The answer for one set: a `SetAnswer` as JSON. */
  settle(json: string): void | Promise<void>;
  /** "Erase all data": empty inbox, a new install id, and the watch hears that no workout is open. */
  clearAll(): void | Promise<void>;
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

export function publishToAppleWatch(state: PhoneState): void {
  try {
    N()?.publish(JSON.stringify(state));
  } catch (e) {
    console.warn('[ForgeErr] the workout was not handed to the Apple Watch', e);
  }
}

/**
 * The sets that wait for an answer, in the native order: watch by watch, each in the order they were logged. Never sorted
 * here: two watches each count their own `n`.
 */
export function waitingWatchSets(): WatchSet[] {
  try {
    return parseWaitingSets(N()?.waitingSets() ?? '[]');
  } catch (e) {
    console.warn('[ForgeErr] the waiting Apple Watch sets were not read; they stay in the inbox', e);
    return [];
  }
}

export async function settleWatchSet(answer: SetAnswer): Promise<void> {
  await N()?.settle(JSON.stringify(answer));
}

export async function clearAppleWatch(): Promise<void> {
  await N()?.clearAll();
}

/** New sets from the watch are in the inbox. Returns "stop listening". */
export function onAppleWatchSets(cb: () => void): () => void {
  try {
    const sub = N()?.addListener('onWatchSets', () => cb());
    return () => sub?.remove();
  } catch (e) {
    console.warn('[ForgeErr] the app cannot hear new Apple Watch sets; it looks for them when it comes to the front', e);
    return () => undefined;
  }
}
