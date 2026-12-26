/**
 * F444 (openspec/changes/iphone-gym-alerts, design R22 "The switch"): gym pop-ups on iPhone are in the code, switched
 * OFF in every normal build. While off, an iPhone works as before F444: the gym's messages ask nothing, no "Reminders"
 * row, no push address read or saved, and no "messages" choice in the joins and the terms sheet. A choice that is not
 * shown is saved off, as before.
 *
 * To open it: OPEN = true. Only with task 5.10 of that change: after the owner's yes to the TestFlight preview, and not
 * before 12 January 2027 (the day that the gym owners were told).
 *
 * The iPhone trial ios-f444 opens it in its own test build: ios.yml (TRIAL_SWITCHES) writes 'iphoneGymAlerts' into
 * extra.qaStandIns. Store, TestFlight and GitHub builds have no stand-in. Android never asks this file.
 */
import Constants from 'expo-constants';

const OPEN = false;

/** Does this build carry the trial's stand-in? PURE. */
export function hasIphoneGymAlertsStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('iphoneGymAlerts');
}

let forTests: boolean | null = null;

/** Tests only: open or close the switch; null = as the build says. */
export function setIphoneGymAlertsForTests(on: boolean | null): void {
  forTests = on;
}

/** May this iPhone have gym pop-ups? Ask only on the iPhone path: the answer says nothing about Android. */
export function iphoneGymAlertsOn(): boolean {
  return forTests ?? (OPEN || hasIphoneGymAlertsStandIn(Constants.expoConfig?.extra));
}
