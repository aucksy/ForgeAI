/**
 * "What's new" after each update (owner backlog, Planned): the first time the app opens on a new
 * version, the Workout tab says in plain words what changed, once. "Got it" hides it until the next
 * version. The first version an install meets is only remembered, never announced: a fresh install
 * has nothing "new", and the cloud phone tests (fresh installs with sample workouts) must not see a
 * card that moves every screen. So the news shows from the NEXT update on.
 *
 * R-56 (owner, 22 Oct 2026): "let the user expand and see what changes in previous updates also...
 * may be up to 7 updates". The card's "See earlier updates" opens the 7 updates before this one
 * (`earlierUpdates`), and Settings → What's new keeps the whole list to read again after "Got it".
 *
 * Add a version's entry at the TOP of `WHATS_NEW_LOG` when it is released; a version with no lines
 * shows nothing. Only what a member can see or feel. Member words: never "volume", "PR" or "session".
 * Its date carries the year, like '25 Nov 2026' (R-703): the new-feature dots count 30 days from it.
 */
import { getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

import type { GymSectionAsk } from '@/shop/gymTab';

import { isNewer } from './appUpdate';

/**
 * One change, in one short sentence a member understands with the app closed (owner R-98, 24 Oct 2026).
 * `go`, when the change has a place to try it: a button that opens that screen or setting at once.
 */
export interface WhatsNewLine {
  text: string;
  go?: { label: string; href: WhatsNewTab | `/settings/${string}`; section?: GymSectionAsk };
  /**
   * F198 (R-389/R-390, 7 Nov 2026): a NEW feature (never a fix) with a `go` place. Small dots then lead the
   * member to it from the tab, Settings and the row (lib/newDots.ts derives the trail from `go`), for 30 days
   * from the entry's date, until the member opens the page.
   */
  feature?: true;
  /**
   * R-721 (30 Nov 2026): a line about MettleUp Plus, Basic or Find my gym. iPhone has every feature open and shows
   * no Plus words, so an iPhone never shows it (linesForPhone). Also a line about a thing that only Android has. The Play notes are Android only, so they keep it.
   */
  androidOnly?: true;
  /**
   * R-765 (A-62, T129): a fix for one kind of phone. The line stays out of every place the app shows What's new until
   * `proof` records a real test on that kind of phone ([provenLinesOnly]); the release check stops a release that
   * carries it unproven. A line whose words name a kind of phone ([namesPhoneKind]) must carry this tag.
   */
  deviceFix?: DeviceFix;
}

/** R-765: a real test on a real phone: which phone, the day with its year ("2 Dec 2026"), and what was tried. */
export interface DeviceProof {
  device: string;
  date: string;
  what: string;
}

/** R-765: the kind of phone a fix was for ("OPPO and OnePlus phones", "iPhone"), and its proof once tested. */
export interface DeviceFix {
  on: string;
  proof?: DeviceProof;
}

/**
 * R-765: words that name one kind of phone. The admin panel (apps/dashboard/src/crm/logic/whatsNew.ts) and the
 * release check (scripts/ci/release_notes_check.py) keep the same text; a test checks the three agree.
 */
export const PHONE_KIND_WORDS =
  String.raw`\b(?:some|certain|older|a few|many|most) (?:android )?(?:phones|watches|devices)\b|\bphones (?:that|which|where)\b|` +
  String.raw`\b(?:oppo|oneplus|one plus|samsung|galaxy|xiaomi|redmi|poco|vivo|iqoo|realme|motorola|nokia|pixel|huawei|tecno|infinix|` +
  String.raw`iphones?|ipads?|ios|android \d+)\b`;
const PHONE_KIND = new RegExp(PHONE_KIND_WORDS, 'i');
const PROOF_DATE = /^\d{1,2} [A-Z][a-z]{2} \d{4}$/;
/** Words that say nothing about WHICH phone, so they never make a proof's phone match the fix's. */
const NOT_A_NAME = new Set(['phone', 'phones', 'android', 'and', 'the', 'some', 'with', 'watch', 'watches', 'older', 'owner',
  'owners', 'real', 'cloud', 'test', 'emulator', 'device', 'devices', 'screen', 'home', 'safari', 'app']);

/** R-765: true when the words name one kind of phone ("On some phones", "OPPO", "iPhone", "Android 14"). PURE. */
export function namesPhoneKind(text: string): boolean {
  return PHONE_KIND.test(text);
}

/** The words of a phone's name that tell phones apart ("Android 14" stays one word: "android14"). */
function names(s: string): Set<string> {
  return new Set((s.toLowerCase().replace(/android (\d+)/g, 'android$1').match(/[a-z0-9]+/g) ?? []).filter((w) => w.length >= 3 && !NOT_A_NAME.has(w)));
}

/**
 * R-765: why this line may not be shown yet, in words for the releaser; null when it may. A line naming a kind of
 * phone needs `deviceFix`; a `deviceFix` needs a proof on that kind of phone, dated with its year, saying what was
 * tested. PURE; the twin of phone_proof_problem in the release check.
 */
export function phoneProofProblem(line: Pick<WhatsNewLine, 'text' | 'deviceFix'>): string | null {
  const fix = line.deviceFix;
  if (!fix) return namesPhoneKind(line.text) ? `"${line.text}" names a kind of phone but has no deviceFix` : null;
  const on = names(fix.on);
  if (on.size === 0) return `"${line.text}": deviceFix.on "${fix.on}" names no phone; write the kind, like 'OPPO and OnePlus phones'`;
  const p = fix.proof;
  if (!p) return `"${line.text}" is a fix for ${fix.on} that was never tested on a real one`;
  if (![...names(p.device)].some((w) => on.has(w))) return `"${line.text}": the proof was on "${p.device}", not on ${fix.on}`;
  if (!PROOF_DATE.test(p.date.trim())) return `"${line.text}": the proof's date "${p.date}" needs day, month and year`;
  if (!p.what.trim()) return `"${line.text}": the proof does not say what was tested`;
  return null;
}

/** R-765: each entry without the lines that may not be shown yet ([phoneProofProblem]). Fails closed. PURE. */
export function provenLinesOnly<E extends { lines: readonly Pick<WhatsNewLine, 'text' | 'deviceFix'>[] }>(entries: readonly E[]): E[] {
  return entries.map((e) => ({ ...e, lines: e.lines.filter((l) => phoneProofProblem(l) === null) }) as E);
}

/** The lines this phone shows: an iPhone leaves out the Android-only ones (R-721). PURE. */
export function linesForPhone<L extends Pick<WhatsNewLine, 'androidOnly'>>(lines: readonly L[], iphone: boolean): readonly L[] {
  return iphone ? lines.filter((l) => !l.androidOnly) : lines;
}

/**
 * The tabs a line's button can switch to (0.56.0: the new Progress tab too). F199 (R-403, 8 Nov 2026):
 * the Progress tab moved into Profile; older lines keep '/progress' and their button opens Profile.
 */
export type WhatsNewTab = '/workout' | '/progress' | '/shop' | '/profile';
const TABS: readonly string[] = ['/workout', '/progress', '/shop', '/profile'] satisfies readonly WhatsNewTab[];

/**
 * What a line's button does on this phone, or null for no button. PURE.
 * - The Gym tab ('/shop') is always there (Release A): without a gym it is the "Join your gym" screen,
 *   so the button says so.
 * - A button that would open the page it is on is left out (Settings → What's new).
 * - `tab` tells the caller to switch tabs (router.navigate) rather than stack a page (router.push).
 */
export function goFor(line: WhatsNewLine, inGym: boolean, here?: string): { label: string; href: string; tab: boolean } | null {
  if (!line.go) return null;
  const go =
    line.go.href === '/shop' && !inGym
      ? { label: 'Join your gym', href: '/shop' }
      : line.go.href === '/progress'
        ? { label: 'Open Profile', href: '/profile' }
        : line.go;
  if (go.href === here) return null;
  return { label: go.label, href: go.href, tab: TABS.includes(go.href) };
}

export interface WhatsNewEntry {
  version: string;
  /**
   * The day it was released, with its year: "22 Oct 2026". R-703 (fix list #129): without the year the dots
   * guessed it from today and a feature came back with its dots a year later; a date with no year lights none.
   */
  date: string;
  lines: readonly WhatsNewLine[];
  /**
   * R-722 (F300, owner 30 Nov 2026): true adds the last line "Stability improvements." ([withStability]), for a
   * release that also fixed things too small or too hidden to name. Never type that line by hand.
   */
  stability?: true;
}

/** R-722: the optional 6th line, exactly as the owner worded it. Only [withStability] adds it. */
export const STABILITY_LINE = 'Stability improvements.';
/** R-722: at most this many picked lines per version (the stability line comes on top). */
export const PICKED_LINES_MAX = 5;

/** R-722: each entry with `stability: true` gets [STABILITY_LINE] as its last line. PURE. */
export function withStability(entries: readonly WhatsNewEntry[]): readonly WhatsNewEntry[] {
  return entries.map((e) => (e.stability ? { ...e, lines: [...e.lines, { text: STABILITY_LINE }] } : e));
}

/**
 * R-722: what breaks the release-note rule for one entry, in words for the releaser; [] when it keeps it. The
 * release check (scripts/ci/release_notes_check.py) applies the same rule to the released version. PURE.
 */
export function releaseNoteProblems(entry: WhatsNewEntry): string[] {
  const all = entry.lines.map((l) => l.text);
  const hand = entry.stability && all[all.length - 1] === STABILITY_LINE ? all.slice(0, -1) : all;
  const out: string[] = [];
  if (hand.length > PICKED_LINES_MAX) {
    out.push(`${entry.version}: ${hand.length} lines; keep the ${PICKED_LINES_MAX} most valuable (plus stability: true if you want "${STABILITY_LINE}")`);
  }
  if (hand.includes(STABILITY_LINE)) {
    out.push(`${entry.version}: "${STABILITY_LINE}" is typed by hand; delete it and set stability: true instead`);
  }
  return out;
}

/**
 * An entry's header on Settings → What's new and "See earlier updates": "Version 0.80.0 · 25 Nov". The stored
 * year is left off, as the screen always showed it (R-703 kept its words). PURE.
 */
export function entryHeading(e: Pick<WhatsNewEntry, 'version' | 'date'>): string {
  return `Version ${e.version} · ${e.date.replace(/\s+\d{4}\s*$/, '')}`;
}

/**
 * Newest first.
 *
 * HOW TO PICK THE LINES (R-722, owner 30 Nov 2026). Up to 5 lines per version, then `stability: true` when the
 * release also fixed small things (it adds "Stability improvements." as line 6; never type it). Every line:
 * - is one any member understands at once, with the app closed: what they see or can now do, in their words;
 * - is never about something they cannot see: a back-end, server or database change never gets a line;
 * - then, most valuable first: new things that add a lot, then problems members reported, then the rest.
 * A version with more to say keeps its 5 best. The same lines go to the Workout card, Settings → What's new,
 * the update pop-up, whats-new.json, our feed and Play (500 letters, whole lines). The release check
 * (scripts/ci/release_notes_check.py) stops a release that breaks this, or that changed the watch with no
 * watch line ("On your watch, ..."). 0.80.0 and older are history: their lines are not rewritten.
 * A fix for one kind of phone (R-765) carries deviceFix and shows nowhere until proof records a real test on it.
 */
export const WHATS_NEW_LOG: readonly WhatsNewEntry[] = provenLinesOnly(withStability([
  {
    // 0.90.0, a draft: the owner picks the lines at the release, and the release commit sets the version and the date.
    version: '0.90.0',
    date: '1 Jan 2027',
    stability: true,
    lines: [
      // R-1402: the Gym feed, Android and iPhone.
      {
        text: 'See what your gym mates train: open Gym, then Feed, and share your workouts. They see your name, photo, profile and workouts.',
        go: { label: 'Open Feed', href: '/shop', section: 'feed' },
      },
      { text: "The ranking is now in Feed, for members who share. Your gym's monthly challenge is under Gym, then My gym." },
    ],
  },
  {
    // 0.89.0. The owner's pick of 5: "I'm good with everything" (29 Dec 2026, 08:18 IST). 0.88.0 went to testers only, so
    // four of its lines stand here again for the members who come from 0.87.0. app.json gets the version in the release
    // commit. The watch code changed since 0.87.0, so one line is about the watch (release_notes_check.py).
    // Not in the list: the Plus gift (R-1405), because its offer is switched off at the release. The app says it by
    // itself when it is on.
    version: '0.89.0',
    date: '30 Dec 2026',
    // The release also carries repairs that no line names. With this line the text has 499 letters; Google Play shows 500.
    stability: true,
    lines: [
      // R-1406: the questions before a plan, Android and iPhone.
      { text: 'New here? Tap "Make my plan" on the "Workout" tab, answer a few questions and get your workout plan.' },
      // R-1208: check-in by location, only in gyms that set their spot, Android and iPhone.
      { text: 'In some gyms you can now check in without a QR scan. Allow location and save your workout there.' },
      // R-1138: the message came from another number, Android and iPhone.
      { text: 'When you verify from another WhatsApp number, the app now tells you and helps you fix it.' },
      // R-1143 part A: the week of the plan on Up next, Android and iPhone.
      { text: 'When you follow a plan, the "Workout" tab shows your week, like "This week: 1 of 3 workouts".' },
      // R-1143 part B: the machine step on the watch. Android only: there is no Apple Watch app.
      { text: 'Your watch now changes a machine weight by the same amount per tap as your phone.', androidOnly: true },
    ],
  },
  {
    // 0.88.0. Claude's pick of 5 for the owner ("My 5" of the release page); at the release another line can take the
    // place of one of these. app.json gets the version in the release commit. The watch code changed, so one line is
    // about the watch (release_notes_check.py).
    version: '0.88.0',
    date: '29 Dec 2026',
    // The release also carries repairs that no line names.
    stability: true,
    lines: [
      // R-1208: check-in by location, only in gyms that set their spot, Android and iPhone.
      { text: 'In some gyms, you can now check in without a QR scan. Allow location and save your workout there.' },
      // R-1138: the message came from another number, Android and iPhone.
      { text: 'When you verify from another WhatsApp number, the app now tells you and helps you fix it.' },
      // R-1143 part A: the week of the plan on Up next, Android and iPhone.
      { text: 'When you follow a plan, the "Workout" tab shows your week, like "This week: 1 of 3 workouts".' },
      // R-1157: "Kg lifted" on the gym leaderboard, Android and iPhone.
      { text: 'On the gym leaderboard, pull-ups and dips now count added kg only. Your kg may be lower than before.' },
      // R-1143 part B: the machine step on the watch. Android only: there is no Apple Watch app.
      { text: 'Your watch now changes a machine weight by the same amount per tap as your phone.', androidOnly: true },
    ],
  },
  {
    // 0.87.0. Claude's pick of 5 for the owner ("My 5" of the release page). He picks at the release: another line then
    // takes the place of one of these. app.json gets the version in the release commit. The watch code changed, so one
    // line is about the watch (release_notes_check.py).
    version: '0.87.0',
    date: '26 Dec 2026',
    // The release also carries repairs that no line names.
    stability: true,
    lines: [
      // R-1131, R-1148: the join without the gym's link, Android and iPhone.
      { text: 'If the app does not show your gym, scan the gym\'s QR code or type the gym\'s code in the "Gym" tab.' },
      // R-1148: after the desk adds her, Android and iPhone.
      { text: 'When your gym adds you, the app opens on the "Workout" tab and says that your membership is verified.' },
      // R-1133: "Save routine" on a new routine, Android and iPhone.
      { text: 'When you make a new routine, tap "Save routine" to keep it for your next workout.' },
      // R-1146: the steps of 97 exercises, Android and iPhone.
      { text: '97 exercises now explain more clearly how to set the safety bars and how to put the bar back.' },
      // R-1173 (F378): the rest screen. Android only: there is no Apple Watch app. The watch leaves out "On your watch, ".
      { text: 'On your watch, the rest screen can show your heart rate and your daily steps.', androidOnly: true },
    ],
  },
  {
    // 0.86.0. The owner left the pick to Claude (22 Dec 2026, about 09:05 IST): "I'm okay with any of the five lines you
    // want to pick for now ... choose just the ones that are more user experience centric, none of them highlighting the
    // issues we had". Same lines on Android and iPhone. No watch code changed.
    version: '0.86.0',
    date: '22 Dec 2026',
    stability: true,
    lines: [
      // R-1088 (F438 part A): the body-part card and "Pick exercises" on the Workout tab, Android and iPhone.
      { text: 'On the "Workout" tab, pick body parts, then exercises. Common ones show first, with pictures.' },
      // R-1088 (F438 part B, task 7.3): "Save as routine and finish" on the Finish sheet, Android and iPhone.
      { text: 'When you finish a workout, save it in "My routines" to start it with one tap next time.' },
      // R-1082 (1b, F400): "Ask the desk to add me" on the not-on-the-list card, Android and iPhone.
      { text: 'If your number is not on your gym\'s list, tap "Ask the desk to add me". The desk sees your request.' },
      // R-1099 (1b, F445): after a verify the app opens on the Workout tab with the verified card.
      { text: 'After you verify your gym membership, the app opens on the "Workout" tab.' },
      // R-1081 (1a, F397): the join screen fills the name the app already knows, Android and iPhone.
      { text: 'When you join your gym, the app fills in your name for you. You can change it.' },
    ],
  },
  {
    // 0.85.0 (R-1057 onboarding night build). The owner set these notes himself (15 Dec 2026): "Release notes: Use
    // this only: 1. Optimized app sign in and connect gym membership flow 2. stability improvements". Only the
    // capital letters and the full stop were added. Same line on Android and iPhone. No watch code changed.
    version: '0.85.0',
    date: '15 Dec 2026',
    stability: true,
    lines: [
      // R-1057: sign in first and connect the gym membership, Android and iPhone (with R-1055, R-1059, R-1060, R-1061).
      { text: 'Optimized app sign-in and connect gym membership flow.' },
    ],
  },
  {
    // 0.84.0 (R-1045). The owner picked these 4 himself from the full list of 8 (13 Dec 2026): "let's choose
    // number 1, number 2, number 3, but remove the word kindly from it. And then number 4, and then just do
    // stability improvements." Left out: Welcome back (R-998, back to design review as F390), large text (R-985),
    // move-up note (R-955), AI privacy (R-861). No watch code changed since v0.83.0, so no watch line is owed.
    // The date is the planned release day; the release record updates it if the day moves.
    version: '0.84.0',
    date: '14 Dec 2026',
    stability: true,
    lines: [
      // R-1011: sign in first on Android.
      { text: 'Android: new here? You sign in first, with Google or your phone number, then join your gym.', androidOnly: true },
      // R-1023: one-step join.
      { text: 'Android: joining your gym is now one step: "Join and verify with WhatsApp".', androidOnly: true },
      // R-1014: the declined join request card.
      { text: 'If your gym could not accept your join request, the Gym tab tells you and shows how to reach the front desk.' },
      // R-1014: No plan yet.
      { text: 'No plan yet? The Gym tab offers "Become a member" and "Call the front desk".' },
    ],
  },
  {
    // 0.83.0 (owner 10 Dec 2026: "let's try to release the version 83 as soon as possible on the internal testing
    // track"; feature freeze). He was asleep at the release, so the coordinator asked the releaser to pick the top 5
    // (his 5 Dec 2026 rule for when he hands decisions over); he can swap any line on his morning Release approval
    // card before a public release. The full numbered list of 15 lines (member-words, Gemini style pass) is in
    // docs/CLAUDE-NOTES.md (Release 0.83.0). Picked: what a member sees every workout, then the gym-join journey.
    // No watch code changed since v0.82.0, so no watch line is owed.
    version: '0.83.0',
    date: '11 Dec 2026',
    stability: true,
    lines: [
      // R-951 (F230): the exercise you are doing now is marked.
      { text: 'During a workout, the exercise you are doing now has an orange edge.' },
      // R-951 (F349): "Previous X · Target Y" on one line.
      { text: 'During a workout, the target line under each exercise now fits on one line.' },
      // R-791 (F254): one-joint moves aim for 8-12 reps.
      { text: 'Curls, pushdowns, flys and leg curls now aim for 8-12 reps, so the target never asks for too many.' },
      // R-950: not on the gym's list.
      { text: 'Is your number missing from your gym list? Tap "Become a member" or "Contact the front desk".' },
      // R-966 (F358): a fresh install opens the welcome, not an old gym's join screen.
      { text: "When you install the app, it now opens on the welcome screen, not an old gym's join screen." },
    ],
  },
  {
    // DRAFT for the next release (R-922; not released: app.json is still 0.81.0, so no build shows a higher version yet).
    // The releaser sets the real version and the date (with its year, like '7 Dec 2026', R-703) when the owner's
    // release yes is quoted. OWNER'S PICK (morning review, 6 Dec 2026 ~08:10 IST): "2. What's new lines: 1, 3, 5, 10,
    // 16 + Stability improvements". His words, in his order, unchanged (letters 110/65/74/81/114, Play 484 of 500).
    // The watch app changed since v0.81.0 (rest alerts and screens), so release_notes_check.py owes a watch line
    // ("On your watch, ..."); none is in his pick: raised to the main chat, not invented here.
    version: '0.82.0',
    date: '6 Dec 2026',
    stability: true,
    lines: [
      // R-917: gym first, WhatsApp check after joining.
      { text: "Joining your gym is quicker: open your gym's link or QR code, confirm your number on WhatsApp, and you are in." },
      // R-917 (F325): the profile photo is in the phone backup.
      { text: 'Your profile photo now comes back when you install the app again.' },
      // R-917 (slice 3): Welcome back on the no-QR welcome.
      { text: 'Signing in again? "Welcome back" offers to bring back your saved workouts.' },
      // R-910b: the rest notification shows only -15 s, +15 s and Skip.
      { text: 'Rest notification: only -15 s, +15 s and Skip, so you never end a set by mistake.' },
      // R-698 (H2): empty workouts get a suggestion too.
      { text: 'Workouts you start without a routine now get a suggested weight and reps, if you have done those exercises before.' },
    ],
  },
  {
    // RELEASED as 0.81.0 on 4 Dec 2026. Its old draft comment: DRAFT for the next release (not released; app.json is still 0.80.0, so no build shows it yet). The releaser sets
    // the version and date (with its year, like '2 Dec 2026': a date with no year lights no dot, R-703) when the owner
    // says "release". F239 / R-629 "A gym added you" (owner, 26 Nov 2026).
    // R-722 follow-up (owner's decision A1, 30 Nov 2026, relayed by the main chat): 0.81.0 keeps the 5-line rule too.
    // Trimmed by the rule above to 5 picked lines + the stability line; the full list of 0.81.0 changes went to him
    // for review. Left out: "Previous numbers" on "Same routine" (a setting few members use) and "My orders" shows
    // paid (R-669, shop members only). The watch changed (R-636, R-674, R-689, R-723), so one watch line is owed.
    // member-words rules; a fresh reader (text only) asked for: "Basic" = free, which gyms give Plus, "phone"
    // number, drop set as a plus not a warning, "shows" not "asks", and "now" on the watch line. No Gemini (not asked).
    // OWNER'S PICK (30 Nov 2026, from the full list of 24): lines 5, 8, 16, 20, 21 + "Stability Improvements", "shorten
    // if required". His words kept; two fact fixes only: "previous session" -> "last workout" (120-letter line cap) (members never see
    // "session") and "rest time reset button" -> "a button to change your rest time" (the card's rest button opens the
    // rest-time editor; it does not reset anything).
    // R-867, OWNER'S RE-PICK (3 Dec 2026, his rule: he picks the top 5, line 6 is always "Stability improvements"):
    // these 4 lines in his order, then the stability line. Dropped by him: the heavier-weight target line (R-660) and
    // "no pile of old gym messages". Added: body-area search (R-788). His words, unchanged.
    version: '0.81.0',
    date: '4 Dec 2026',
    stability: true,
    lines: [
      // R-637: "Previous: 21 Nov · Push 1A" on the left, the rest button on the right.
      { text: 'Each exercise card now shows the date of your last workout on the left, and a button to change rest time on the right.' },
      // R-669 (F234): the shop order says whether it is paid. Owner's yes on these exact words, 29 Nov 2026.
      { text: 'My orders now shows if each order is paid, for example “Collected · Paid”.' },
      // R-636: the watch no longer lets go of the workout while the member logs on the phone. The watch's own card
      // shows it without "On your watch, " (scripts/ci/watch_news.py).
      { text: 'On your watch, the workout now stays open while you log sets on your phone.' },
      // R-788: 'back' finds Lat Pulldown, 'legs' finds squats, 'core' finds planks.
      { text: 'Search exercises by body area: type “back”, “legs” or “core”.' },
    ],
  },
  {
    // Owner's release, 25 Nov 2026 ~18:45 IST ("This has to go now, today. And plan it properly and build it and release
    // it today", R-627 / F237): 0.79.0 plus the phone number backup. member-words rules, no Gemini pass. Left out (no
    // member sees them): "Delete my account" waits for a running save first (audit S1), and members under 18 save
    // nothing on MettleUp's server (audit FN-L4-02).
    version: '0.80.0',
    date: '25 Nov 2026',
    lines: [
      {
        text: 'Signing in with your phone number now also keeps your workouts safe. On a new phone, sign in again to get them back.',
        go: { label: 'Open Backup and restore', href: '/settings/backup' },
        feature: true,
      },
    ],
  },
  {
    // Owner's release, 15 Nov 2026 ~22:20 IST ("release", R-592) and 16 Nov ("Take best decisions yourself to release
    // whatever is pending"): everything since 0.78.0. member-words rules, no Gemini pass (only when he asks); with Play's
    // "• " each line, 493 of 500 characters. Left out (fewer, clearer lines): the new welcome and phone-number sign-in
    // (R-587: only a new install sees it), mobile number boxes keep the 10 digits (R-580), the watch update pop-up's
    // checks (R-575, a fix of 0.77.0's line), no dots on a first install (R-581). Not proven on his OPPO yet: line 3
    // (R-590, the app rings itself where the phone took the sound). The watch line starts "Your watch" so the phone's
    // watch update card lists it under "New on your watch".
    version: '0.79.0',
    date: '17 Nov 2026',
    lines: [
      {
        text: '"Message your gym" on the Gym tab now lets you pick who reads it, like the owner or a trainer.',
        go: { label: 'Open the Gym tab', href: '/shop', section: 'gym' },
        feature: true,
      },
      { text: 'In a workout, "Today\'s target" now always beats your previous workout. If it can\'t, tap "i" to see why.' },
      // R-765 (A-62): never heard on the OPPO it was written for, so it stays hidden until it is (add proof).
      { text: 'On some phones, gym messages and "Rest is over" made no sound. Now they do.', deviceFix: { on: 'OPPO and OnePlus phones' } },
      { text: "Tapping a notification now opens its page, like your gym's reply." },
      { text: '"New exercise" is simpler: tap a row, like "Main muscle", to change it.' },
      { text: 'Your watch keeps its big numbers full size at the largest text size.' },
    ],
  },
  {
    // Owner's release, 15 Nov 2026 night IST ("... complete all the testing, make decisions whenever required and release
    // everything", R-556): everything since 0.77.0. member-words + Gemini 3.1 Pro pass (its rewrites dropped facts, so
    // only "kilos you lifted" was taken); with Play's "• " each line, 485 of 500 characters. Left out to fit (fewer,
    // clearer lines): the bigger gym logo (R-517), "Last 3 months" on the Profile chart (R-500), muscle tips' (i)
    // (R-482/R-492), BENCH IN USE (R-456/R-457), the Next / Previous words (R-499), Up next after an old backup (R-484).
    version: '0.78.0',
    date: '15 Nov 2026',
    lines: [
      {
        text: 'On the Gym tab, tap "Message your gym" to ask a question, give feedback or make a complaint.',
        go: { label: 'Open the Gym tab', href: '/shop', section: 'gym' },
        feature: true,
      },
      { text: 'Messages from your gym now pop up even while the app is open.' },
      { text: 'In a workout, a bar under each exercise shows the kilos you lifted and the kilos still to go.' },
      { text: 'Suggested reps never drop below what each set did in your previous workout at the same weight.' },
      { text: '81 exercises now have new pictures that show how to do each move.' },
      { text: 'On your watch, turn the dial to change your reps straight away.' },
    ],
  },
  {
    // Owner's release, 11 Nov 2026 ~12:28 IST ("Release"): light mode + R-429, R-411, R-412, R-436..R-442, R-444, R-445.
    // member-words: short lines, so no Gemini pass; a fresh-reader helper checked them (empty workout, watch "stays on,
    // dimmed", "same set last time", the 18+ tick reworded). Left out to fit Play's 500 characters: R-412's What's new
    // link, R-411 and R-440 (fixes), R-441 (the switch explains itself). The watch line starts "Your watch" so the
    // phone's watch update card lists it under "New on your watch".
    version: '0.77.0',
    date: '11 Nov 2026',
    lines: [
      {
        text: "Light mode is here: the app now follows your phone's light or dark setting.",
        go: { label: 'Light or dark', href: '/settings/look' },
        feature: true,
      },
      { text: 'Tap "Start empty workout" to get the exercises of your last one. "Start blank" removes them.' },
      { text: 'Suggested reps now follow the same set last time, not the set you just did.' },
      { text: 'Your watch screen now stays on dimmed during a workout, even with Always-on display off.' },
      { text: 'The phone now tells you when your watch app has an update.' },
      { text: 'Before Google sign-in, tick once to confirm you are 18 or older and accept our terms.' },
    ],
  },
  {
    // Owner's release, 8 Nov 2026 ("You can also release whatever other changes are pending", R-407): F199 + R-402 +
    // R-403 + R-404 + R-401. member-words: Gemini gave no answer in 90 s, so a fresh-reader helper checked the lines.
    version: '0.76.0',
    date: '8 Nov 2026',
    lines: [
      { text: 'Your progress is now on the Profile tab: Charts, Exercises, Records, Body and Reports.', go: { label: 'Open Profile', href: '/profile' } },
      { text: 'On any chart, tap a dot or bar, then tap the date to see those workouts.' },
      { text: 'Bar charts now show month names along the bottom.' },
      { text: 'Small fixes.' },
    ],
  },
  {
    // Owner's release, 7 Nov 2026 ~23:3x IST ("Okay you can release next 2 features", R-400): F194 + R-398 + R-397.
    // member-words: Gemini timed out twice, so a fresh-reader helper checked the lines (clearer "add up", "dot").
    version: '0.75.0',
    date: '8 Nov 2026',
    lines: [
      {
        text: 'In Settings, Plates and bars, pick 2.5 kg or 5 kg steps for machines and cables, so suggested weights match your gym.',
        go: { label: 'Machine and cable steps', href: '/settings/plates' },
        feature: true,
      },
      { text: 'Exercise charts now add up your total for the time you pick, for example all-time kg lifted.' },
      { text: "On an exercise chart, tap a dot, then tap its date to open that day's workout." },
    ],
  },
  {
    // Owner's release, 7 Nov 2026 15:2x IST ("first build the dot functionality and release it"). F198 only;
    // member-words + Gemini 3.8 Flash pass (location first).
    version: '0.74.0',
    date: '7 Nov 2026',
    lines: [
      { text: 'New features now have a small dot. Start on the Profile tab and follow the dots to find them.' },
    ],
  },
  {
    // R-373 (owner's release, 5 Nov 2026 22:48 IST): member-words + Gemini 3.8 Flash pass; with Play's "• " each
    // line, 474 of 500 characters (R-313).
    version: '0.73.0',
    date: '6 Nov 2026',
    lines: [
      { text: 'Suggested weights are simpler: 1 more rep on each set until all sets reach the top of your rep range, then more weight.' },
      { text: "Bodyweight exercises: the green line says when you beat last time's total reps." },
      { text: 'Turn on "Sleep and workouts" in Settings to see if you slept under 6 hours before a lighter workout.', go: { label: 'Sleep and workouts', href: '/settings/health' }, feature: true },
      { text: 'Watch: bigger -15 and +15 buttons on the rest timer, and long names fit.' },
      { text: '"Muscles ready today" and Quick workout are gone from the Workout tab.' },
      { text: 'Many small fixes.' },
    ],
  },
  {
    // R-372 (5 Nov): the two lines about "Muscles ready today" and Quick workout were dropped; both are switched off.
    // R-331 (owner's release, 5 Nov 08:24 IST, "Release all" 08:3x): member-words, short complete sentences, names as
    // the screens show them. Pay your gym (test mode) and pass members are left out: few members see them yet.
    // With Play's "• " each line, 486 of 500 characters (R-313).
    version: '0.72.0',
    date: '5 Nov 2026',
    lines: [
      { text: 'Ask your own AI app about your workouts: open Settings, then "Ask an AI about your workouts".', go: { label: 'Ask an AI', href: '/settings/ask-ai' }, feature: true },
      { text: 'If you train at a gym, your share pictures can show its logo. In Progress photos, tap "Share before and after".' },
      { text: 'Tap "Invite a friend" on the Gym tab to send a friend a link to your gym.', go: { label: 'Open the Gym tab', href: '/shop', section: 'gym' } },
    ],
  },
  {
    // R-315 (owner's release, 3 Nov 22:34 IST): member-words, short complete sentences; fresh-reader pass on the watch
    // words (R-312..R-314). Together these fit Play's 500 characters (R-313).
    version: '0.71.0',
    date: '4 Nov 2026',
    lines: [
      { text: 'After a set on a machine or barbell, your phone shows "In use" and how many kg you need to beat your previous total.' },
      { text: 'Each set now gets its own rep goal. If you are stuck at a weight, the app asks before it suggests a lighter one.', go: { label: 'Workout choices', href: '/settings/workout-choices' } },
      { text: 'Suggested machine weights now follow the steps on the machine, like 35, 40 and 45 kg.' },
      { text: 'On the chart of an exercise, tap a point and then its label to open that workout.' },
      { text: 'On your watch, you can now log each set with the dial and one tap on Done.', go: { label: 'Your watch', href: '/settings/watch' } },
    ],
  },
  {
    // R-295: member-words; short complete sentences, no Gemini (owner rule 1 Nov). Server parts 0049-0051 live
    // 3 Nov (R-294). Trainer lines use the words he approved in #86; the busy-machines line follows #84.
    version: '0.70.0',
    date: '3 Nov 2026',
    lines: [
      { text: 'Your gym can post a workout of the day. Find it on the Workout tab and start it with one tap.', go: { label: 'Open Workout', href: '/workout' } },
      { text: 'If your trainer filmed an exercise, tap "Watch your trainer" on that exercise\'s page.' },
      {
        // R-296: members who joined before 0.70.0 start with sharing off, so the line asks; it never says it is on.
        text: 'Want your trainer to follow your progress? Switch on "Share my workouts with my trainers".',
        go: { label: 'What my gym can see', href: '/settings/gym-sees' },
      },
      { text: 'If your gym shows busy machines, "What my gym can see" says what is shared, and you can switch it off.' },
    ],
  },
  {
    // R-282..R-289: member-words; short complete sentences, no Gemini (owner rule 1 Nov). Busy machines (F137)
    // stays hidden until its server part is switched on, and new members never see this list, so no line
    // for either it or the first-routine guide (F186). Facts checked against the code.
    version: '0.69.0',
    date: '3 Nov 2026',
    lines: [
      { text: 'Your main lifts now show a strength level on the exercise page. Your body weight stays private.' },
      { text: 'Earn badges by training, like 50 workouts. Tap "Badges" on your Profile to see them all.' },
      { text: 'If a set felt easy, the next sets suggest a little more. Rest that runs over now shows in red.' },
      { text: 'Charts spots a muscle you train much less than the rest and offers one exercise swap for 8 weeks.' },
      { text: 'Settings is simpler, with one place for backup. The muscle map can show the last 30 or 90 days.' },
      { text: 'At gym check-in, the front desk confirms your mobile number once, so nobody else can use it.' },
    ],
  },
  {
    // R-281 (R-276..R-280): member-words; short lines, no Gemini (owner rule 1 Nov). The new welcome screen
    // is for new members only and help answers are not live until the AI credit lands, so no line for them.
    version: '0.68.0',
    date: '2 Nov 2026',
    lines: [
      { text: 'Exercise pictures now use the MettleUp colours. The exercise list shows a close-up of each one.' },
      { text: 'Triceps Dip, Cable Lateral Raise, Walking Lunge and Plank now have pictures.' },
    ],
  },
  {
    // R-263 + R-267 + R-269 (0.66.0 was never published; it ships here): member-words; owner rule 1 Nov:
    // complete simple sentences, no Gemini for short lines. Facts checked against the code.
    version: '0.67.0',
    date: '1 Nov 2026',
    lines: [
      {
        text: "Settings → Health Connect can now add weigh-ins from your smart scale to your body weight, and show today's steps.",
        go: { label: 'Open Health Connect', href: '/settings/health' },
      },
      { text: 'On your watch, the rest timer has bigger text, and "Workout saved" shows when you finish.' },
      { text: 'When you join a gym, you can scan the gym poster instead of typing the code. A wrong code is caught at once.' },
      { text: 'Is your gym not on MettleUp yet? Open the Gym tab and tap "Recommend MettleUp to my gym".' },
    ],
  },
  {
    // R-256/R-258/R-259, R-260, UK2: member-words, Gemini 3.8 Flash pass (took its "where" order on the logo
    // line and "touch and hold ... instead of leaving you on the Workout tab"); its "Later ... so it never
    // interrupts you" dropped (wrong cause). Facts checked.
    version: '0.65.0',
    date: '31 Oct 2026',
    lines: [
      { text: 'The new MettleUp logo now shows when the app opens and at the top of the Workout, Progress and Gym tabs.' },
      { text: 'When a new version is ready, a pop-up tells you (never during a workout). "Later" asks again in 3 days.' },
      { text: 'Touch and hold the app icon and tap "Resume workout". It now opens your workout, not the Workout tab.' },
    ],
  },
  {
    // R-248: member-words, Gemini Flash pass (took "at the top of the screen"); facts checked. The intro
    // screens are for new members only, so no line.
    version: '0.64.0',
    date: '31 Oct 2026',
    lines: [
      { text: 'Have a Wear OS watch? Start a workout and tap "Install on watch" at the top to see rest, next set and heart rate there.' },
    ],
  },
  {
    // R-234 / R-236: member-words, Gemini 3.6 Flash pass (line 6 took its "Progress
    // photos screen"); its invented "check your form" dropped. Facts checked.
    version: '0.63.0',
    date: '31 Oct 2026',
    lines: [
      { text: 'Your watch now keeps MettleUp open all workout. It dims with your wrist down and lights up when you look.' },
      { text: 'During a workout, each exercise now shows your next set first, like "Next: 75 kg × 5".' },
      { text: 'In the exercises list, exercises without a drawing now show a photo of the start position.' },
      {
        text: 'On the Gym tab, "Leaderboard" is now called "Ranking", so it fits when you use big text.',
        go: { label: 'Open the Gym tab', href: '/shop' },
      },
      { text: 'To join a gym, "Scan the poster" is now the first button on the Gym tab. You can still type the code.' },
      { text: 'On the Progress photos screen, if your phone blocks the camera, tap "Allow the camera in Settings" to turn it on.' },
    ],
  },
  {
    // R-228: member-words, fresh-reader pass on the scanner words; facts checked.
    version: '0.62.1',
    date: '30 Oct 2026',
    lines: [
      {
        text: '"Check in" on the Gym tab now opens a scanner in MettleUp. Point it at the QR poster at your gym’s desk.',
        go: { label: 'Open the Gym tab', href: '/shop', section: 'gym' },
      },
      { text: 'Fixed: MettleUp could close by itself when a message from your gym came in.' },
    ],
  },
  {
    // R-225 + R-224: member-words, fresh-reader pass (lines 2, 4, 5 and 6 took its wording), facts checked.
    version: '0.62.0',
    date: '30 Oct 2026',
    lines: [
      {
        text: 'The Gym tab now has 3 parts at the top: "Shop" (only if your gym sells things), "My gym" and "Leaderboard".',
        go: { label: 'Open the Gym tab', href: '/shop' },
      },
      {
        text: 'To pause or renew your membership, go to Gym, then "My gym", and tap "Pause my plan" or "Renew my plan".',
        go: { label: 'Open the Gym tab', href: '/shop', section: 'gym' },
      },
      { text: 'If your gym wants to see your workout report, the app asks you first. Nothing is sent unless you say yes.' },
      { text: 'Many exercises now show a start and an end picture, so you can check your body position.' },
      { text: 'On an exercise page, tap "1-rep max and % calculator" to see the most you can lift once, and any % of it.' },
      { text: 'Voice feedback now has a second way to send. If you saw "Couldn\'t reach us" before, please try again.' },
    ],
  },
  {
    // R-206 + R-195: member-words, Gemini 3.8 Flash pass (line 1 took its "writes it as text"), facts checked.
    version: '0.61.0',
    date: '29 Oct 2026',
    lines: [
      {
        text: 'In the feedback box, tap "Speak" and talk in Hindi or English. The app writes it as text you can fix before "Send".',
        go: { label: 'Feedback settings', href: '/settings/feedback' },
      },
      {
        text: 'Your gym\'s first 2 messages a day still pop up. Any more that day wait quietly in the Gym tab, so your phone stays calm.',
        go: { label: 'Open the Gym tab', href: '/shop' },
      },
    ],
  },
  {
    // R-181: member-words, Gemini 3.8 Flash pass, facts checked. 6 lines max, so the finish-screen kg and
    // the History kg share a line; the watch app (testers only, Wear OS track) is left to its Play notes.
    version: '0.60.0',
    date: '29 Oct 2026',
    lines: [
      {
        text: 'Tap the round button on any screen to tell us what is wrong or what you want, by speaking or typing.',
        go: { label: 'Feedback settings', href: '/settings/feedback' },
      },
      { text: 'After a workout, see the kg you lifted today next to last time. Each exercise\'s History shows kg per workout too.' },
      { text: 'Pull-ups, push-ups and other body-weight moves now show last time\'s numbers from any workout, in any routine.' },
      { text: 'On the Gym tab, see how busy your gym is right now and its quiet hours later today.', go: { label: 'Open the Gym tab', href: '/shop', section: 'gym' } },
      {
        text: 'Tap a name on your gym\'s leaderboard to see the workouts that member shares. Sharing yours is off until you turn it on.',
        go: { label: 'Share my workouts', href: '/settings/gym-sees' },
      },
      { text: 'Lateral Raise and Incline Dumbbell Press now have a short moving demo on their exercise page, to check your form.' },
    ],
  },
  {
    version: '0.59.0',
    date: '28 Oct 2026',
    lines: [
      {
        // R-153 (0.58.1 never reached members, so its line is merged here): FCM push + the 15-minute check.
        // member-words: Gemini pass, facts checked.
        text: 'Messages and offers from your gym now pop up on your phone right away, even when the app is closed.',
        go: { label: 'Notification settings', href: '/settings/notifications' },
        // R-1136: this came to Android only, and an iPhone has no row for that page in Settings.
        androidOnly: true,
      },
      { text: 'During a workout, the "kg to beat" and the PREVIOUS column now come from the same last workout, so the numbers match.' },
      { text: 'If a lighter first set hit the top of its reps last time, the app now suggests your main weight for it.' },
      { text: 'Match the "kg to beat" exactly and the app says "reached". It says "beaten" only when you lift more.' },
      { text: '"Resume workout" now opens at the exercise you were on, so you do not have to scroll.' },
    ],
  },
  {
    version: '0.58.0',
    date: '26 Oct 2026',
    lines: [
      {
        // R-133: words checked by a fresh reader.
        text: 'Gym tab: a leaderboard of your gym for the last 30 days, by workouts or by kg lifted. See your place and the top 10.',
        go: { label: 'Open Gym', href: '/shop', section: 'board' },
      },
      { text: 'Reach the challenge goal shown in the Gym tab, then show that screen at the front desk for your reward.' },
      {
        text: 'Other members see your name only if you switch it on: Settings → Your gym → What my gym can see.',
      },
    ],
  },
  {
    version: '0.57.1',
    date: '25 Oct 2026',
    lines: [
      {
        // R-132: words checked by a fresh reader (Gemini timed out).
        text: 'Progress tab: new tabs at the top, Kg lifted, Sets and Duration. Tap one to see your totals for it.',
        go: { label: 'Open Progress', href: '/progress' },
      },
      {
        text: "Progress also shows your next workout's total kg if you hit every target, next to last time's total.",
      },
      {
        // R-131.
        text: 'New phone? Tap "Continue with Google" on the first screen to find and restore your Google Drive backup.',
      },
    ],
  },
  {
    version: '0.57.0',
    date: '25 Oct 2026',
    lines: [
      {
        // R-123: the backup file, for every member (with or without a gym).
        text: 'Settings → Back up and restore → "Save a backup": one file with your workouts, routines, photos and settings.',
        go: { label: 'Save a backup', href: '/settings/save-backup' },
      },
      {
        text: 'New phone, or back after a while? Tap "Restore from a backup" to bring it all back, even from the old ForgeAI app.',
        go: { label: 'Restore from a backup', href: '/settings/restore-backup' },
      },
      {
        text: "Gym members: measurements your trainer takes now show in Progress → Body, marked with your gym's name.",
        go: { label: 'Open Progress', href: '/progress' },
      },
      {
        text: 'Your trainer can now send you a diet plan. Once sent, tap "Diet plan" in the Gym tab to see your meals.',
        go: { label: 'Open the Gym tab', href: '/shop', section: 'gym' },
      },
      {
        // R-124: shows once the gym adds its timings in the admin app.
        text: 'The Gym tab now shows if your gym is open right now, with its hours for the week and any holiday.',
        go: { label: 'Open the Gym tab', href: '/shop', section: 'gym' },
      },
    ],
  },
  {
    version: '0.56.1',
    date: '25 Oct 2026',
    lines: [
      {
        // Google Play policy: the app can no longer turn this on by itself; the member allows it once.
        text: 'When MettleUp asks, turn on "Alarms & reminders" so "Rest is over" rings on time, even on a locked phone.',
        go: { label: 'Open Rest timer and sounds', href: '/settings/rest' },
      },
    ],
  },
  {
    version: '0.56.0',
    date: '24 Oct 2026',
    lines: [
      { text: 'ForgeAI is now called MettleUp, with a new orange logo. Same app: your workouts and history are all still here.' },
      { text: 'At the bottom of the screen, the same 4 tabs always show: Workout, Progress, Gym and Profile. They never move.' },
      {
        text: 'Your charts, records and body weight are now together in the new Progress tab.',
        go: { label: 'Open Progress', href: '/progress' },
      },
      {
        text: 'In the Gym tab, join your gym, or check in at the front desk by scanning the poster with your camera.',
        go: { label: 'Open the Gym tab', href: '/shop', section: 'gym' },
      },
      {
        text: 'Settings is now in clear groups. Rest timer options and sounds have their own page, "Rest timer and sounds".',
        go: { label: 'Open Rest timer and sounds', href: '/settings/rest' },
      },
      {
        text: "Health Connect (Google's health app) now stays on. Your workouts are sent even if you don't allow calories there.",
        go: { label: 'Health Connect settings', href: '/settings/health' },
      },
    ],
  },
  {
    version: '0.55.1',
    date: '24 Oct 2026',
    lines: [
      {
        text: '"What\'s new" is now easier to read, and a button under a change takes you straight to it.',
        go: { label: "See what's new", href: '/settings/news' },
      },
      { text: 'Settings → "What\'s new" shows your last 3 updates.' },
    ],
  },
  {
    version: '0.55.0',
    date: '23 Oct 2026',
    lines: [
      {
        text: 'Gym members: your gym can reward you for training. Hit its target days and get free days on your membership.',
        go: { label: "See your gym's offer", href: '/shop', section: 'gym' },
      },
      { text: 'Only the dates of the workouts that count leave your phone, and only after you tap Join. Leave the offer any time.' },
    ],
  },
  {
    version: '0.54.1',
    date: '22 Oct 2026',
    lines: [{ text: 'Scrolling a workout is easier. A swipe that starts on a weight or reps box now scrolls the page.' }],
  },
  {
    version: '0.54.0',
    date: '22 Oct 2026',
    lines: [
      {
        text: "Joined a gym that has its own look? The app changes to your gym's name and colours.",
        go: { label: 'Open the Gym tab', href: '/shop' },
      },
      { text: 'After you join, a "Gym" button appears at the bottom.' },
      { text: 'To leave your gym, open Settings, then "Your gym".', go: { label: 'Open Your gym', href: '/settings/gym' } },
    ],
  },
  {
    version: '0.53.0',
    date: '22 Oct 2026',
    lines: [
      { text: 'After a workout, see if you beat your last time on the same routine. Tap the result to see each exercise.' },
      {
        text: "Haven't trained a muscle in 3 weeks? The Workout tab may suggest a few sets for it.",
        go: { label: 'Turn tips on or off', href: '/settings/muscle-tips' },
      },
      {
        text: 'Gym members: show your workout days to the front desk on your screen, from "My membership".',
        go: { label: 'Open My membership', href: '/shop', section: 'gym' },
      },
    ],
  },
  {
    version: '0.52.0',
    date: '22 Oct 2026',
    lines: [
      { text: 'Each exercise shows how many kilos you still need to beat last time. It turns green when you do.' },
      {
        text: "Last time's numbers now come from the last time you did that exercise, in any routine.",
        go: { label: 'Change setting', href: '/settings/last-time' },
      },
      { text: 'Warm-up sets stay as they were last time. The app never changes them.' },
      { text: 'Push-ups, pull-ups and other bodyweight moves now show how many reps beat last time.' },
      {
        text: 'Turn on a big "In use" screen after each set, so others know the machine is taken.',
        go: { label: 'Turn it on', href: '/settings/rest' },
      },
      {
        text: "The app now asks before sending past workouts to Health Connect (Google's health app).",
        go: { label: 'Open settings', href: '/settings/health' },
      },
    ],
  },
  {
    version: '0.51.0',
    date: '22 Oct 2026',
    lines: [
      { text: "During a workout, your phone's notifications show how long you've been training." },
      {
        text: 'Pick the sound that plays when your rest is over: chime, bell, double beep or whistle.',
        go: { label: 'Pick a sound', href: '/settings/rest' },
      },
    ],
  },
  {
    version: '0.50.0',
    date: '22 Oct 2026',
    lines: [
      { text: 'Did a workout without a routine? Save it as a routine in one tap when you finish.' },
      { text: 'Resting? Tap the rest timer to show a big "In use" screen, so others know the machine is taken.' },
      { text: "Change an exercise's rest time while you rest, and the running timer changes too." },
      // Not "Your workouts back up to Drive by themselves": Drive backup is hidden until the
      // owner's Google setup (Project Tracker #42), so no member can link it yet.
    ],
  },
  {
    version: '0.49.0',
    date: '21 Oct 2026',
    lines: [
      { text: 'The Workout tab now tells you when a new version of MettleUp is ready.' },
      { text: 'Tell us what to fix or add, by typing or speaking.', go: { label: 'Send feedback', href: '/settings/feedback' } },
      { text: 'Joining a gym now asks you to confirm you are 18 or older and agree to the terms.' },
      { text: 'MettleUp no longer asks to use your microphone.' },
    ],
  },
  {
    version: '0.48.0',
    date: '18 Oct 2026',
    lines: [
      { text: "Your trainer's workout plans now appear on your Workout tab by themselves." },
      { text: 'In a routine, each exercise shows the kilos to beat, and each set shows what to aim for.' },
      {
        text: 'New "My membership" page: your plan, end date, days left and visits this month.',
        go: { label: 'Open My membership', href: '/shop', section: 'gym' },
      },
      { text: "Scan the QR code at your gym's desk, then start today's workout in one tap." },
      { text: "Got a code from your gym? Join from the first screen and add your gym's logo to your home screen." },
    ],
  },
  {
    version: '0.47.1',
    date: '18 Oct 2026',
    lines: [
      { text: 'After you rate how hard a set felt, the tick shows once and keeps the numbers you typed.' },
      { text: 'Switching gyms while a shop order is waiting now asks you first, because switching cancels it.' },
    ],
  },
  {
    version: '0.47.0',
    date: '17 Oct 2026',
    lines: [
      { text: 'Join your gym with its code.', go: { label: 'Open the Gym tab', href: '/shop' } },
      { text: 'Rate how hard a set felt, and the set ticks itself before your rest starts.' },
      { text: 'A small handle shows which exercises and routines you can drag to move.' },
      { text: 'Fixes for large text sizes, and for the keyboard after opening the app from its home-screen shortcut.' },
    ],
  },
  {
    version: '0.46.0',
    date: '16 Oct 2026',
    lines: [
      { text: 'New: the MettleUp watch app. Your rest counts down and buzzes on your Wear OS watch.' },
      { text: "Said no to the camera? The app now tells you and opens your phone's Settings to allow it." },
      { text: 'Many small fixes from a full check of the app.' },
    ],
  },
  {
    version: '0.45.0',
    date: '16 Oct 2026',
    lines: [
      {
        text: 'The rep range you set in Settings now shows when you edit a routine.',
        go: { label: 'Choose your reps', href: '/settings/next-weight' },
      },
      { text: 'A new app icon that fits round home screens.' },
    ],
  },
  {
    version: '0.44.0',
    date: '15 Oct 2026',
    lines: [
      { text: 'Rate how hard a set felt with one tap, and your rest timer starts.' },
      { text: 'The "Rest is over" sound is now the same with the screen off as with the app open.' },
      { text: 'A new record pops up with confetti and names the record you beat.' },
      { text: 'During a workout, hold and drag an exercise to move it.' },
      {
        text: 'Choose how big each suggested weight increase is: "Weight jumps".',
        go: { label: 'Choose your weight step', href: '/settings/next-weight' },
      },
    ],
  },
]));

/** A version's lines, for the card's top (kept by name for the tests and older callers). */
export const WHATS_NEW: Readonly<Record<string, readonly WhatsNewLine[]>> = Object.fromEntries(
  WHATS_NEW_LOG.map((e) => [e.version, e.lines]),
);

/** R-98 (owner, 24 Oct 2026): "the last three updates": this one and the 2 before it. */
export const SHOWN_UPDATES = 3;
/** How many earlier updates the card opens (with this one: the last 3). */
export const EARLIER_MAX = SHOWN_UPDATES - 1;

/** The updates before `current`, newest first, at most `max`. PURE. */
export function earlierUpdates(current: string | null | undefined, max = EARLIER_MAX): readonly WhatsNewEntry[] {
  if (!current) return [];
  return WHATS_NEW_LOG.filter((e) => isNewer(current, e.version) && e.lines.length > 0).slice(0, max);
}

/** Settings → What's new: the last 3 updates up to this version, newest first. PURE. */
export function updatesUpTo(current: string | null | undefined, max = SHOWN_UPDATES): readonly WhatsNewEntry[] {
  const upTo = current ? WHATS_NEW_LOG.filter((e) => !isNewer(e.version, current)) : WHATS_NEW_LOG;
  return upTo.filter((e) => e.lines.length > 0).slice(0, max);
}

const SEEN_KEY = 'whats_new_seen'; // the last version whose news was shown (or skipped)
/** R-401: the version whose lines the update full screen (UpdatePrompt.tsx) already showed. */
const PREVIEWED_KEY = 'whats_new_previewed';

/** The lines to show, or null. PURE. */
export function whatsNewToShow(
  current: string | null | undefined,
  seen: string | null,
  previewed: string | null = null,
): readonly WhatsNewLine[] | null {
  // R-401 (owner, 8 Nov 2026): the update full screen already showed this version's lines: not twice.
  if (!current || seen == null || seen === current || previewed === current) return null;
  const lines = WHATS_NEW[current];
  return lines && lines.length > 0 ? lines : null;
}

/** What the card shows now. A version with nothing to show is remembered at once. Never throws. */
export async function readWhatsNew(current: string | null | undefined): Promise<readonly WhatsNewLine[] | null> {
  if (!current) return null;
  try {
    const seen = await getMeta(SEEN_KEY);
    const lines = whatsNewToShow(current, seen, await getMeta(PREVIEWED_KEY));
    if (!lines && seen !== current) await enqueueWrite(() => setMeta(SEEN_KEY, current));
    return lines;
  } catch (e) {
    console.warn('[whats new] could not read', e);
    return null;
  }
}

/**
 * Release A hints (lib/layoutHints.ts): did this install meet an EARLIER version than current? A
 * fresh install has no remembered version yet (or only this one), an update still holds the old one
 * until its What's new is closed. Never throws (unknown = no).
 */
export async function installMetEarlierVersion(current: string | null | undefined): Promise<boolean> {
  if (!current) return false;
  try {
    const seen = await getMeta(SEEN_KEY);
    return seen != null && seen !== current;
  } catch (e) {
    console.warn('[whats new] could not read the last version', e);
    return false;
  }
}

export async function markWhatsNewSeen(current: string): Promise<void> {
  await enqueueWrite(() => setMeta(SEEN_KEY, current));
}

/** R-401 UAT, QA builds only (mettleup://qa-update?oldnews=1): as if this phone came from an older version. */
export async function qaForgetWhatsNew(): Promise<void> {
  await enqueueWrite(async () => {
    await setMeta(SEEN_KEY, '0.0.1');
    await setMeta(PREVIEWED_KEY, '');
  });
}

/** R-401: the update full screen showed `version`'s lines; after that update the card stays away. */
export async function markWhatsNewPreviewed(version: string): Promise<void> {
  await enqueueWrite(() => setMeta(PREVIEWED_KEY, version));
}
