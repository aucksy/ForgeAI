/**
 * Settings (Release A, A7, docs/ux/MEMBER-APP-MAP.md §3.3): ONE page in headed groups, like Hevy's.
 * R-284 (2 Nov 2026 UAT): You · Workouts · Your gym · Phone and watch · Your data · Help; one "Backup and
 * restore" row (it was in three places), the rare workout choices behind one row, the watch on one page. Each row is one tap to its own
 * page (the gym's two rows are actions), at most 7 rows in a group, and where it helps a row carries
 * one short grey line saying how that page is set now ("kg, km", "Reminders on, 6:00 pm").
 *
 * Before Release A it was one flat list of 13 rows, and "Workouts" was one page of 14 rows doing four
 * different jobs; those rows are the Workouts group now. PURE (the screen reads the state; these say it).
 */
import type { UnitSystem } from '@/lib/units';
import { iphoneGymAlertsOn } from '@/shop/iphoneGymAlerts';

export type SettingsRowKey =
  | 'profile'
  | 'plus'
  | 'units'
  | 'look'
  | 'coach'
  | 'weeklyGoal'
  | 'rest'
  | 'nextWeight'
  | 'plates'
  | 'lastTime'
  | 'effort'
  | 'muscleTips'
  | 'moreWorkout'
  | 'reminders'
  | 'health'
  | 'widgets'
  | 'watch'
  | 'gymJoin'
  | 'gymLogo'
  | 'gymSees'
  | 'gymLeave'
  | 'saveBackup'
  | 'restoreBackup'
  | 'backup'
  | 'spreadsheet'
  | 'askAi'
  | 'import'
  | 'erase'
  | 'news'
  | 'feedback'
  | 'about';

export interface SettingsRow {
  key: SettingsRowKey;
  title: string;
  /** The page it opens; none for a row that acts on the spot (the gym's logo, Leave). */
  href?: string;
}

export interface SettingsGroup {
  title: string;
  rows: readonly SettingsRow[];
  /** R-339: a plain line under the heading (iPhone: what is not there yet). */
  note?: string;
}

/**
 * R-339 (owner rule: never ship a lookalike stub): on iPhone these are not built yet, so their rows
 * are left out and this line says so in their place.
 */
// R-715: the rest-over sound and buzz now work on iPhone while MettleUp is open; only the alert outside the app is missing.
export const NOT_ON_IPHONE_YET = 'Not on iPhone yet: reminders, your watch, Health apps and widgets. They come in a later update.'; // member-words

/** No more than this many rows in one group (the review's chunking rule). */
export const MAX_ROWS_PER_GROUP = 7;

export interface SettingsContext {
  /** The joined gym's name, or null with no gym. */
  gymName: string | null;
  /** The joined gym has a logo that can go on the home screen. */
  canAddGymLogo: boolean;
  /** This phone has Health Connect (the row is left out otherwise). */
  hasHealth: boolean;
  /** The AI coach or voice is switched on in this build (hidden today, D4). */
  coach: boolean;
  /**
   * F67: a Wear OS watch is connected (Wear OS said "installed" or "missing"): the "Your watch" row
   * shows. Left out with no watch, or when Wear OS cannot say.
   */
  watch?: boolean;
  /** R-339: the iPhone build (reminders, watch, Health and widgets are not built there yet). */
  iphone?: boolean;
  /** R-721: the Plan row shows (Android with the plan switch on; never on iPhone, plusRowShown). */
  plus?: boolean;
}

/** The groups and rows, in order, for this phone. PURE. */
export function settingsGroups(ctx: SettingsContext): SettingsGroup[] {
  // R-284: Reminders sit with You (they are about your week), not in a phone group of their own.
  const you: SettingsRow[] = [
    { key: 'profile', title: 'Your profile', href: '/edit-profile' },
    // R-721 (owner, 30 Nov 2026): "Plan": Basic or MettleUp Plus, which one is active, and how to get Plus.
    ...(ctx.plus ? [{ key: 'plus' as const, title: 'Plan', href: '/plus' }] : []),
    { key: 'units', title: 'Units', href: '/settings/units' },
    // Light mode (owner, 9 Nov 2026): follows the phone unless the member picks Light or Dark.
    { key: 'look', title: 'Light or dark', href: '/settings/look' }, // member-words
  ];
  // F444 (R1): on iPhone for "Messages from my gym", while the switch for gym pop-ups on iPhone is on.
  if (!ctx.iphone || iphoneGymAlertsOn()) you.push({ key: 'reminders', title: 'Reminders', href: '/settings/notifications' });
  if (ctx.coach) you.push({ key: 'coach', title: 'AI coach', href: '/settings/coach' });

  // R-284: the four a member changes; the rarely changed three sit behind "More workout choices".
  const workouts: SettingsRow[] = [
    { key: 'rest', title: 'Rest timer and sounds', href: '/settings/rest' },
    { key: 'weeklyGoal', title: 'Weekly goal', href: '/settings/weekly-goal' },
    { key: 'plates', title: 'Plates and bars', href: '/settings/plates' },
    { key: 'effort', title: 'Rate how hard each set felt', href: '/settings/effort' },
    { key: 'moreWorkout', title: 'More workout choices', href: '/settings/workout-choices' }, // member-words
  ];

  const gym: SettingsRow[] = [];
  if (ctx.gymName) {
    if (ctx.canAddGymLogo) gym.push({ key: 'gymLogo', title: 'Gym logo on my home screen' });
    // R-284: Leave is always the last row of the group, drawn in red.
    gym.push({ key: 'gymLeave', title: `Leave ${ctx.gymName}` });
  } else {
    // The Gym tab's "Join your gym" screen is the one place to join (A2).
    gym.push({ key: 'gymJoin', title: 'Join your gym', href: '/shop' });
  }

  // R-284: everything about the watch is on its own page (install, and opening with a workout).
  const phone: SettingsRow[] = [];
  if (!ctx.iphone) {
    if (ctx.watch) phone.push({ key: 'watch', title: 'Your watch', href: '/settings/watch' }); // member-words
    if (ctx.hasHealth) phone.push({ key: 'health', title: 'Health apps', href: '/settings/health' }); // member-words
    phone.push({ key: 'widgets', title: 'Widgets', href: '/settings/widgets' });
  }

  // R-284: ONE row for every kind of backup (Google, Drive, the backup file); erase is last.
  const data: SettingsRow[] = [
    { key: 'backup', title: 'Backup and restore', href: '/settings/backup' }, // member-words
    { key: 'spreadsheet', title: 'Save as a spreadsheet', href: '/settings/export' },
    // F61: a short text of the last 4 weeks for the member's own AI app (share sheet; nothing sent by us).
    { key: 'askAi', title: 'Ask an AI about your workouts', href: '/settings/ask-ai' }, // member-words
    { key: 'import', title: 'Bring in from Hevy or Strong', href: '/settings/import' },
    { key: 'erase', title: 'Erase or start over', href: '/settings/data' },
  ];

  const help: SettingsRow[] = [
    { key: 'feedback', title: 'Help and feedback', href: '/settings/feedback' },
    { key: 'news', title: "What's new", href: '/settings/news' },
    { key: 'about', title: 'About', href: '/settings/about' },
  ];

  return [
    { title: 'You', rows: you },
    { title: 'Workouts', rows: workouts },
    { title: 'Your gym', rows: gym },
    ctx.iphone ? { title: 'Phone and watch', rows: phone, note: NOT_ON_IPHONE_YET } : { title: 'Phone and watch', rows: phone },
    { title: 'Your data', rows: data },
    { title: 'Help', rows: help },
  ];
}

/**
 * R-284: the rows behind "More workout choices": the workout settings few members change. Each opens
 * the page it always had.
 */
export const MORE_WORKOUT_ROWS: readonly SettingsRow[] = [
  { key: 'nextWeight', title: 'How the app picks your next weight', href: '/settings/next-weight' },
  { key: 'lastTime', title: 'Previous numbers', href: '/settings/last-time' },
  { key: 'muscleTips', title: 'Muscle tips', href: '/settings/muscle-tips' },
];

/** R-284: the backup file's two pages, listed on the one "Backup and restore" page. */
export const BACKUP_FILE_ROWS: readonly SettingsRow[] = [
  // R-320: the backup FILE is the member's own copy for their records, not a second backup.
  { key: 'saveBackup', title: 'Download my data', href: '/settings/save-backup' },
  { key: 'restoreBackup', title: 'Restore from a backup', href: '/settings/restore-backup' },
];

/** "kg, km" / "lb, miles" — the same words as the choice on the Units page. */
export function unitsLine(u: UnitSystem): string {
  return u === 'imperial' ? 'lb, miles' : 'kg, km';
}

/**
 * "Reminders on, 6:00 pm" / "Reminders off". `time` is already in words. R-1136: `blocked` = the phone blocks the
 * workout reminders (all notifications off, or only this kind), so no time is promised.
 */
export function notificationsLine(on: boolean, time: string, blocked = false): string {
  if (!on) return 'Reminders off';
  return blocked ? 'Reminders on, but your phone blocks them' : `Reminders on, ${time}`;
}

/**
 * F444 (iPhone try-out 1, 21 Dec 2026): the Reminders row's line on iPhone, where the page holds only "Messages from
 * my gym" (reminders are not on iPhone yet), so "Reminders off" would be wrong.
 */
export function gymMessagesLine(on: boolean): string {
  return on ? 'Gym messages on' : 'Gym messages off';
}

/**
 * Health Connect's state in two or three words; null = the phone has no Health Connect at all
 * (the row is then left out, as the old card left the line out).
 */
export function healthLine(state: 'none' | 'unavailable' | 'update' | 'off' | 'allowed' | 'on' | null): string | null {
  switch (state) {
    case 'on':
      return 'On';
    case 'unavailable':
      return 'Not on this phone';
    case 'update':
      return 'Needs an update';
    case 'off':
    case 'allowed':
      return 'Off';
    default:
      return null;
  }
}

/** "1 on your home screen"; nothing when none is placed. */
export function widgetsLine(placed: number): string | null {
  return placed > 0 ? `${placed} on your home screen` : null;
}

/** "Rest 2:00" / "Rest timer off" — the default rest, in the app's one clock spelling. */
export function workoutsLine(restText: string): string {
  return restText === 'Off' ? 'Rest timer off' : `Rest ${restText}`;
}

/**
 * "3 a week" / "From your plan: 3 a week" / "Off": the weekly goal as the Workout tab counts it. R-1143: `planGoal` =
 * the days a week that the followed plan states; it counts only while the member set no own goal, and "Off" is then untrue.
 */
export function weeklyGoalLine(goal: number | null, planGoal: number | null = null): string {
  if (goal) return `${goal} a week`;
  return planGoal ? `From your plan: ${planGoal} a week` : 'Off';
}

/** R-1143: the line on the Weekly goal page while the number shown there is the plan's. member-words */
export const GOAL_FROM_PLAN = 'This number comes from your plan. Pick your own number to replace it.';

/** "Standard step, Match my goal": the weight step and the reps to aim for, as chosen. */
export function nextWeightLine(stepLabel: string, repsLabel: string): string {
  return `${stepLabel} step, ${repsLabel}`;
}

/** "On" / "Off" for a switch row. */
export function onOffLine(on: boolean): string {
  return on ? 'On' : 'Off';
}

/** "Version 0.34.0"; nothing when the build does not say. */
export function versionLine(version: string | null | undefined): string | null {
  const v = version?.trim();
  return v ? `Version ${v}` : null;
}
