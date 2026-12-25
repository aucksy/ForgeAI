/**
 * F56 MettleUp Plus (R-461): keeps the plan in step with the rest of the app, from the root layout.
 *  - starts the free month on its first day with the plan switched on;
 *  - the gym unlock follows the gym link: Leave gym (or another gym) drops it; a kept "My membership" answer
 *    for the joined gym fills it at once (later answers come through membershipKept.keepMembership);
 *  - the watch follows the plan: on the free part the phone tells the watch "needs MettleUp Plus" in place of
 *    the workout and sends no rest (restCard.setWatchLock; Android only, the watch app is Wear OS). R-721 item 20:
 *    a lock never lands in the middle of an open workout: it waits until the workout is finished or thrown away
 *    (watchLockMove); an unlock goes at once;
 *  - with payments live, asks Google Play and our server what this account owns (playBilling.checkOwned): once a
 *    launch, again when the app comes back to the front (at most once an hour), and at once when Google Play sends
 *    a late purchase answer (a slow payment approved later). R-633.
 *  - asks the server's India day once a launch (plan clock, A11) and keeps the account's free-month first day.
 * Never throws; every step only logs.
 */
import { MEMBER_PAYMENTS_LIVE } from '@forgeai/theme';
import Constants from 'expo-constants';
import { AppState } from 'react-native';

import { onIphone } from '@/lib/onIphone';
import { useGymShop } from '@/shop/gymStore';
import { startQaDesk } from '@/shop/membershipQa';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';

import { hasQaJoinProofStandIn, hasQaPlanStandIn, watchLockMove } from './memberPlan';
import {
  forgetGym,
  isQaPlanBuild,
  memberAccessNow,
  noteGymLock,
  noteMembership,
  noteServerDay,
  noteServerTrialStart,
  setQaJoinProofBuild,
  setQaPlanBuild,
  startTrialIfDue,
  useMemberPlan,
} from './memberPlanStore';
import { WATCH_LOCKED } from './planWords';

let started = false;

function whenHydrated(store: { persist: { hasHydrated: () => boolean; onFinishHydration: (cb: () => void) => () => void } }): Promise<void> {
  if (store.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const off = store.persist.onFinishHydration(() => {
      off();
      resolve();
    });
  });
}

async function followGym(): Promise<void> {
  const link = useGymShop.getState().link;
  const gym = useMemberPlan.getState().gym;
  // The device UAT's made-up gym (mettleup://qa-plan?gym=...) is not tied to a link.
  if (gym && gym.memberId === 'qa' && isQaPlanBuild()) return;
  if (!link) {
    forgetGym();
    return;
  }
  if (gym && gym.memberId !== link.memberId) forgetGym();
  if (!useMemberPlan.getState().gym) {
    const { readKeptMembership } = await import('@/shop/membershipKept');
    const kept = await readKeptMembership(link.memberId);
    if (kept) noteMembership(link.memberId, kept.answer);
  }
}

/**
 * The gym owner's switch (0070) for the joined gym, once a launch and only while the plan is switched on and the
 * gym unlock is in use (a switched-off app asks the server nothing new). Unknown = the default (ON).
 */
let lockAsked: string | null = null;
async function followGymLock(): Promise<void> {
  const link = useGymShop.getState().link;
  const gym = useMemberPlan.getState().gym;
  if (!link || !gym || gym.memberId !== link.memberId || memberAccessNow().why === 'off') return;
  if (lockAsked === link.memberId) return;
  lockAsked = link.memberId;
  const { apiPlusLock } = await import('@/shop/gymApi');
  const lock = await apiPlusLock(link.memberKey);
  if (lock !== null) noteGymLock(link.memberId, lock);
}

let lastWatch: 'locked' | 'open' | null = null;
async function followWatch(): Promise<void> {
  // A workout not read back yet counts as open: a lock waits for it rather than cut into a set.
  const w = useActiveWorkout.getState();
  const move = watchLockMove(!memberAccessNow().all, lastWatch, w.active || !w.hydrated);
  if (!move) return;
  lastWatch = move === 'lock' ? 'locked' : 'open';
  const { setWatchLock } = await import('@/tracker/services/restCard');
  setWatchLock(move === 'lock' ? WATCH_LOCKED : null);
}

/**
 * R-633 (A11): the server's India day and the account's free-month first day, once a launch (asked again when the
 * app comes back if no answer came). Only while the plan is switched on; a phone with no account asks nothing.
 */
let dayState: 'ask' | 'asking' | 'done' = 'ask';
async function followPlanDay(): Promise<void> {
  if (dayState !== 'ask' || memberAccessNow().why === 'off') return;
  dayState = 'asking';
  try {
    const { askPlanDay } = await import('./plusServer');
    const a = await askPlanDay(useMemberPlan.getState().trialStartedOn);
    if (a) {
      noteServerDay(a.today);
      noteServerTrialStart(a.trialStartedOn);
    }
    dayState = a ? 'done' : 'ask';
  } catch (e) {
    dayState = 'ask';
    throw e;
  }
}

/**
 * R-1058 S17 (15 Dec 2026): at a sign-in (the forced sign-in of an app used with no account too), the free month's
 * first day on this phone goes to the account at once, not at the next launch: the privacy notice says it is saved to
 * the account when she signs in. The server keeps the earlier day (member_plan_day: least of the two), so a reinstall
 * never starts a new free month. Called by cloud/account.ts adoptSignIn. Never throws.
 */
export async function followPlanDayAfterSignIn(): Promise<void> {
  if (dayState === 'asking') return;
  dayState = 'ask';
  try {
    await followPlanDay();
  } catch (e) {
    console.warn('[plan] server day after sign-in failed', e);
  }
}

/** R-633: what this account owns, with payments live: at most once an hour unless `now` (a late purchase answer). */
const OWNED_EVERY_MS = 60 * 60 * 1000;
/** R-1132 (F462): after "could not tell", the app's next return asks again once this long has passed. */
const OWNED_RETRY_MS = 60_000;
/** An app that stays open asks by itself too: one timer at a time, at most this many in a row. */
const OWNED_RETRY_TIMER_MS = 61_000;
const OWNED_RETRIES = 5;
let ownedAt = 0;
let ownedRetries = 0;
let ownedTimer: ReturnType<typeof setTimeout> | null = null;
let lateFollowed = false;

function clearOwnedTimer(): void {
  if (ownedTimer) clearTimeout(ownedTimer);
  ownedTimer = null;
}

function retryOwnedLater(): void {
  clearOwnedTimer();
  if (ownedRetries >= OWNED_RETRIES) return;
  ownedTimer = setTimeout(() => {
    ownedTimer = null;
    ownedRetries += 1;
    void followOwned(false).catch((e: unknown) => console.warn('[plan] Plus check failed', e));
  }, OWNED_RETRY_TIMER_MS);
}

async function followOwned(now: boolean): Promise<void> {
  // Android exactly as before: nothing is asked while MEMBER_PAYMENTS_LIVE is off.
  if ((!onIphone() && !MEMBER_PAYMENTS_LIVE) || memberAccessNow().why === 'off') return;
  const pb = await import('./playBilling');
  // R-899: Android reads MEMBER_PAYMENTS_LIVE, iPhone only its own switch (planOnThisPhone), as before per phone.
  if (!pb.buyingLiveHere()) return;
  if (!now && ownedAt > 0 && Date.now() - ownedAt < OWNED_EVERY_MS) return;
  ownedAt = Date.now();
  if (!lateFollowed) {
    lateFollowed = true;
    pb.onLatePurchase((state) => {
      console.log('[plan] late Google Play answer', state);
      void followOwned(true).catch((e: unknown) => console.warn('[plan] Plus check failed', e));
    });
  }
  const r = await pb.checkOwned(now);
  if (r === 'unknown') {
    ownedAt = Date.now() - OWNED_EVERY_MS + OWNED_RETRY_MS;
    retryOwnedLater();
    return;
  }
  ownedRetries = 0;
  clearOwnedTimer();
}

/**
 * R-1132 (F462): somebody signed in or out: ask at once, not at the next hourly check, so the Plus record of an account
 * that is no longer signed in goes now. A check that runs already began before the change, so this one asks after it
 * (`true`). Called by cloud/account.ts adoptSignIn and store/accountStore.ts. Never throws.
 */
export async function followOwnedAfterAccountChange(): Promise<void> {
  ownedAt = 0;
  ownedRetries = 0;
  try {
    await followOwned(true);
  } catch (e) {
    console.warn('[plan] Plus check after an account change failed', e);
  }
}

/** Once, from the root layout. */
export function startPlanSync(): void {
  if (started) return;
  started = true;
  // First, before any screen draws: is this a QA build with the plan's test switch (app.json extra)?
  try {
    setQaPlanBuild(hasQaPlanStandIn(Constants.expoConfig?.extra));
    setQaJoinProofBuild(hasQaJoinProofStandIn(Constants.expoConfig?.extra));
    startQaDesk(isQaPlanBuild());
  } catch {
    setQaPlanBuild(false);
    setQaJoinProofBuild(false);
  }
  void (async () => {
    try {
      await Promise.all([whenHydrated(useMemberPlan), whenHydrated(useGymShop)]);
      startTrialIfDue();
      await followGym();
      await followWatch();
      void followGymLock().catch((e: unknown) => console.warn('[plan] gym switch follow failed', e));
      useGymShop.subscribe((s, prev) => {
        if (s.link?.memberId === prev.link?.memberId) return;
        void followGym()
          // "Find my gym with my number": a found gym was just joined; the same proof links the gym's list now.
          .then(async () => (await import('@/shop/findGymApi')).claimIfJoined(s.link))
          .catch((e: unknown) => console.warn('[plan] gym follow failed', e));
      });
      const follow = (): void => {
        startTrialIfDue();
        void followGymLock().catch((e: unknown) => console.warn('[plan] gym switch follow failed', e));
        void followWatch().catch((e: unknown) => console.warn('[plan] watch follow failed', e));
      };
      useMemberPlan.subscribe(follow);
      // R-721 item 20: a lock that waited for the workout goes when it ends (finished or thrown away).
      useActiveWorkout.subscribe((s, prev) => {
        if (s.active === prev.active && s.hydrated === prev.hydrated) return;
        void followWatch().catch((e: unknown) => console.warn('[plan] watch follow failed', e));
      });
      // The free month can end overnight: look again whenever the app comes back.
      AppState.addEventListener('change', (st) => {
        if (st !== 'active') return;
        follow();
        void followPlanDay().catch((e: unknown) => console.warn('[plan] server day failed', e));
        void followOwned(false).catch((e: unknown) => console.warn('[plan] Plus check failed', e));
      });
      void followPlanDay().catch((e: unknown) => console.warn('[plan] server day failed', e));
      await followOwned(false);
    } catch (e) {
      console.warn('[plan] start failed; everything stays open', e);
    }
  })();
}
