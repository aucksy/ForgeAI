/**
 * Gym messages and offers that pop up at once (R-153 step 2, Firebase push): this phone's push
 * address, kept with the gym. The rules are in pushPlan.ts; this file asks Android and the server.
 *
 *  - Saved (member_save_push_token, 0038) while the phone is in a gym, "Messages from my gym" is on
 *    and the phone's notifications are allowed; again when Firebase gives the phone a new address,
 *    and once a week.
 *  - Cleared on the server when the switch or the phone's notifications go off; only forgotten here
 *    when the member leaves the gym or erases (member_leave deletes it on the server).
 *  - Checked again whenever the app comes to the front (notifications may have been turned on or
 *    off in the phone's settings meanwhile).
 *  - The step-1 background check (noticeTask.ts, every ~15 minutes) stays as the fallback.
 * Quiet on every failure: a phone without push still gets its pop-ups from the 15-minute check.
 *
 * F444 (iphone-gym-alerts, design D7, R2): the iPhone saves its address too (Apple's 64-hex address, saved as 'ios';
 * the gym server sends it through Apple, deploy/hq/apns.js). Same save rules on both phones. Android's channel and
 * its background push task stay Android-only; the iPhone has no background check, the app reads fresh data on open.
 * While the switch in iphoneGymAlerts.ts is off (every normal build), nothing here runs on an iPhone, as before F444.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';

import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

import { apiClearPushToken, apiSavePushToken } from './gymApi';
import { termsPaused } from './termsReask';
import { useGymShop } from './gymStore';
import { iphoneGymAlertsOn } from './iphoneGymAlerts';
import { planPushToken, savedPushFrom, type SavedPush } from './pushPlan';

type NotificationsModule = typeof import('expo-notifications');

export const PUSH_TOKEN_KEY = 'forgeai-gym-push-token';

let mod: NotificationsModule | null | undefined;
function N(): NotificationsModule | null {
  if (Platform.OS === 'ios' && !iphoneGymAlertsOn()) return null;
  if (mod !== undefined) return mod;
  mod = null;
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return mod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-notifications') as NotificationsModule;
  } catch (e) {
    console.warn('[ForgeErr] gym push: no notifications module', e);
  }
  return mod;
}

/** Tests only: the notifications module to use. */
export function setPushNotificationsForTests(m: unknown): void {
  mod = m as NotificationsModule | null;
}

/** The iPhone's own module behind expo-notifications, null when it is not there. */
interface AddressModule {
  getDevicePushTokenAsync: () => Promise<string>;
}
let addressMod: AddressModule | null | undefined;
function addressModule(): AddressModule | null {
  if (addressMod !== undefined) return addressMod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const core = require('expo-modules-core') as { requireOptionalNativeModule: (n: string) => unknown };
    addressMod = (core.requireOptionalNativeModule('ExpoPushTokenManager') as AddressModule | null) ?? null;
  } catch (e) {
    console.warn('[ForgeErr] gym push: no address module', e);
    addressMod = null;
  }
  return addressMod;
}

/** Tests only: the iPhone's address module to use. */
export function setAddressModuleForTests(m: unknown): void {
  addressMod = m as AddressModule | null;
}

/**
 * The library keeps a failed read and hands the same failure back on every later call, until the app restarts. So after
 * Apple refused once in this run, the iPhone asks its own module. (No answer yet is no failure: the library waits on.)
 */
let libraryFailed = false;
async function readAddress(n: NotificationsModule): Promise<unknown> {
  const own = Platform.OS === 'ios' && libraryFailed ? addressModule() : null;
  if (own) return own.getDevicePushTokenAsync();
  try {
    return (await n.getDevicePushTokenAsync()).data;
  } catch (e) {
    libraryFailed = true;
    throw e;
  }
}

/** The platform the server stores with the address: Apple's or Google's (0038 accepts both). */
function platformNow(): 'android' | 'ios' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

async function readSaved(): Promise<SavedPush | null> {
  try {
    const raw = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    return savedPushFrom(raw ? (JSON.parse(raw) as unknown) : null);
  } catch {
    return null;
  }
}

let taskRegistered = false;
/** The push task (noticeTask.ts) and the channel the pushes are shown on, once per run. */
async function getReady(n: NotificationsModule): Promise<void> {
  // F444 R2: the channel and the background push task are Android's; Apple shows the pop-up itself.
  if (Platform.OS !== 'android') return;
  const { ensureNoticeChannel } = await import('./noticeAlertsRun');
  await ensureNoticeChannel();
  if (taskRegistered) return;
  const { PUSH_TASK } = await import('./noticeTask');
  await n.registerTaskAsync(PUSH_TASK);
  taskRegistered = true;
}

/**
 * F444: this iPhone stops taking pop-ups from any server, also without internet; the next read of the address starts them
 * again. Used while the gym server cannot be told: the switch went off, or the member left the gym (gymActions.leaveGym).
 * Android does nothing here: its own code decides about each pop-up. Never throws.
 */
export async function stopIphonePopups(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    await N()?.unregisterForNotificationsAsync();
  } catch (e) {
    console.warn('[ForgeErr] gym push: the iPhone did not stop taking pop-ups', e);
  }
}

/** The server has no 0038 yet: asked once per run, not on every sync. */
let serverMissing = false;

let chain: Promise<unknown> = Promise.resolve();

/** Save, clear or forget this phone's push address to match the phone now. Never rejects. */
export function syncPushToken(): Promise<void> {
  const run = chain.then(async () => {
    const n = N();
    if (!n) return;
    const link = useGymShop.getState().link;
    const switchOn = usePhonePrefs.getState().gymMessagesOn;
    // R-630 3d: until the member ticks the new terms, no pop-up code is saved or renewed; switching off still clears it.
    if (link && switchOn && termsPaused()) return;
    // iPhone (D7): "allowed" is Apple's answer, read without asking (the same reading as iphoneAlertPermission).
    const allowed = link && switchOn ? (await n.getPermissionsAsync()).granted === true : false;
    const saved = await readSaved();
    // F444 (review 24 Dec 2026): Apple shows a pop-up without asking the app, so without internet the switch would stop
    // nothing until the server hears of it. The iPhone itself stops taking pop-ups at once; switching on reads the
    // address again, and that read registers the iPhone again.
    if (link && !switchOn && saved) await stopIphonePopups();
    let token: string | null = null;
    if (link && switchOn && allowed) {
      await getReady(n).catch((e: unknown) => console.warn('[ForgeErr] gym push: getting ready', e));
      try {
        // Review fix: Apple may never answer without a network; never hold the sync chain (and a later clear) for it.
        const address = await Promise.race([
          readAddress(n),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('no push address in 15 s')), 15_000)),
        ]);
        token = typeof address === 'string' && address ? address : null;
      } catch (e) {
        console.warn('[ForgeErr] gym push: no push address from Firebase or Apple', e);
      }
    }
    const step = planPushToken({ linkKey: link?.memberKey ?? null, switchOn, allowed, token, saved, now: Date.now() });
    if (step.kind === 'none') return;
    if (step.kind === 'forget') {
      await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
      return;
    }
    if (step.kind === 'save') {
      if (serverMissing) return;
      const r = await apiSavePushToken(step.key, step.token, platformNow());
      if (r.ok) {
        await AsyncStorage.setItem(PUSH_TOKEN_KEY, JSON.stringify({ memberKey: step.key, token: step.token, savedAt: Date.now() }));
      } else if ('missing' in r && r.missing) {
        serverMissing = true;
      } else {
        console.warn('[ForgeErr] gym push: saving the push address', r.error);
      }
      return;
    }
    // clear
    const r = await apiClearPushToken(step.key, step.token);
    const gone = r.ok || ('missing' in r && r.missing) || ('error' in r && r.error?.kind === 'BAD_KEY');
    if (gone) await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
    else console.warn('[ForgeErr] gym push: clearing the push address (tried again later)', r.error);
  });
  chain = run.catch(() => undefined);
  return run.catch((e: unknown) => console.warn('[ForgeErr] gym push: the sync', e));
}

/**
 * The newest address the iPhone told the listener. On iPhone each read of the address (getDevicePushTokenAsync) also
 * calls the listener, so a listener that always syncs, and so reads, never ends. Only an address it has not heard yet
 * starts a sync. Android calls the listener only for a new address.
 */
let heardOnIphone: string | null = null;
function onNewAddress(t: { data?: unknown } | null | undefined): void {
  if (Platform.OS === 'ios') {
    const address = typeof t?.data === 'string' ? t.data : null;
    if (address === null || address === heardOnIphone) return;
    heardOnIphone = address;
  }
  void syncPushToken();
}

let started = false;
/**
 * Once, from noticeTaskSync.startNoticeTaskSync (after the saved stores are read): follow the gym link,
 * the switch, Firebase's new addresses and the app coming to the front.
 */
export function startPushTokenSync(): void {
  if (started || (Platform.OS !== 'android' && !(Platform.OS === 'ios' && iphoneGymAlertsOn()))) return;
  started = true;
  void syncPushToken();
  useGymShop.subscribe((s, prev) => {
    if (s.link?.memberKey !== prev.link?.memberKey) void syncPushToken();
  });
  usePhonePrefs.subscribe((s, prev) => {
    if (s.gymMessagesOn !== prev.gymMessagesOn) void syncPushToken();
  });
  AppState.addEventListener('change', (st) => {
    if (st === 'active') void syncPushToken();
  });
  try {
    N()?.addPushTokenListener(onNewAddress);
  } catch (e) {
    console.warn('[ForgeErr] gym push: listening for a new address', e);
  }
}
