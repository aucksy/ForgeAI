/**
 * R-344 (owner, 5 Nov 2026: "lets build the sleep integration. And sprinkle in suggestions around checking
 * enough protein intake"), step 1 of F193 "Why did today fall short?" (R-342). Rebuilt by R-726 (F287, the
 * owner's own find, 28 Nov 2026: the palm-sized protein tip read as a lecture and sleep never showed).
 *
 * After a CLEARLY weaker workout compared FAIRLY (weakDayShows: the big card says lighter, at least 10 % in
 * total and per working set, never an easy week, "previous" this routine's own last run or, with no routine,
 * the last of its kind, at most 14 days old), the finish screen shows one steady card under the big card:
 *  - always: WEAK_DAY_LINE "Short sleep or too little protein over a few days can make a workout feel harder. Look after both."
 *  - with "Sleep and workouts" on (Settings, Health apps; off by default; Android only), a second row: last
 *    night's sleep, or that none reached Health Connect yet, or that Health Connect is not sharing sleep (muted).
 *  - Never medical wording, never blame, never a number about food. Member words: never "volume", "PR" or "session".
 *
 * Privacy (R-344): sleep is read from Health Connect on this phone only when the card shows, kept in memory for
 * this one screen and never stored, backed up, sent to MettleUp's server, the gym or any AI. An unclear night is
 * never guessed.
 *
 * "Last night" is worked out in real time (epoch ms), not by calendar date, so a workout just after
 * midnight in India (00:30 IST) still finds the night that ended the morning before, and a night that
 * crossed midnight is one night. See test/tracker/sleepLink.test.ts and r726WeakDay.test.ts.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { WEAK_DROP, type HeroTone } from '../services/kgHero';

import { phoneNative, type HealthSleepSession } from './native';
import { usePhonePrefs } from './phonePrefs';

const MIN_MS = 60_000;
const HOUR_MS = 60 * MIN_MS;

/** R-726: under this many minutes asleep, the sleep row adds the aim (adults need 7 hours or more, AASM/SRS 2015). */
export const GOOD_SLEEP_MIN = 7 * 60;
/** The aim the row gives. */
export const GOOD_SLEEP_HOURS = 7;
/** "Last night" is a sleep that ended at most this long before the workout started. */
export const NIGHT_LOOKBACK_MS = 20 * HOUR_MS;
/** Two sleeps less than this far apart are one night (woke at 3 am, slept again). */
export const SAME_NIGHT_GAP_MS = 2 * HOUR_MS;
/** A block shorter than this is a nap or a watch taken off at night: not a night, so 'unknown'. */
export const MIN_NIGHT_MIN = 3 * 60;
/** Longer than this is a tracker mistake: 'unknown'. */
export const MAX_NIGHT_MIN = 16 * 60;

/** Health Connect's SleepSessionRecord stages that are NOT sleep (awake, out of bed, awake in bed). */
const AWAKE_STAGES = new Set([1, 3, 7]);

/** Last night's sleep, as the line uses it. */
export interface SleepNight {
  /** Minutes asleep (awake stages left out; two trackers on the same night are not added twice). */
  asleepMin: number;
  /** When the night started and ended (epoch ms). */
  startMs: number;
  endMs: number;
}

export type LastNight = SleepNight | 'unknown';

type Span = [number, number];

/** Overlapping or touching spans joined into one. PURE. */
function union(spans: readonly Span[]): Span[] {
  const sorted = spans.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a).sort((x, y) => x[0] - y[0]);
  const out: Span[] = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

const total = (spans: readonly Span[]): number => spans.reduce((n, [a, b]) => n + (b - a), 0);

/** The part of `spans` that `cut` covers. PURE. */
function overlap(spans: readonly Span[], cut: readonly Span[]): number {
  let n = 0;
  for (const [a, b] of spans) for (const [c, d] of cut) n += Math.max(0, Math.min(b, d) - Math.max(a, c));
  return n;
}

/**
 * Minutes asleep over some sleep sessions: the time they cover (a watch and a phone app recording the
 * same night count once) minus the stages marked awake. A session without stages counts whole. PURE.
 */
export function asleepMinutes(sessions: readonly HealthSleepSession[]): number {
  const inBed = union(sessions.map((s) => [s.startMs, s.endMs] as Span));
  const awake = union(sessions.flatMap((s) => (s.stages ?? []).filter((st) => AWAKE_STAGES.has(st.stage)).map((st) => [st.startMs, st.endMs] as Span)));
  return Math.max(0, Math.round((total(inBed) - overlap(inBed, awake)) / MIN_MS));
}

/**
 * Last night before a workout that started at `workoutStartMs`: the sleeps that ended in the 20 hours
 * before it, joined into nights (gaps under 2 hours), and the night with the most sleep (an afternoon
 * nap never wins over the night). 'unknown' when there is none, or it is too short (under 3 h: a nap,
 * or the watch was off) or too long (over 16 h) to be sure. PURE.
 */
export function lastNight(sessions: readonly HealthSleepSession[] | null | undefined, workoutStartMs: number): LastNight {
  if (!sessions || !Number.isFinite(workoutStartMs)) return 'unknown';
  const from = workoutStartMs - NIGHT_LOOKBACK_MS;
  const near = sessions
    .filter((s) => s && Number.isFinite(s.startMs) && Number.isFinite(s.endMs) && s.endMs > s.startMs && s.endMs <= workoutStartMs && s.endMs > from)
    .sort((a, b) => a.startMs - b.startMs);
  if (near.length === 0) return 'unknown';
  const nights: HealthSleepSession[][] = [];
  let end = -Infinity;
  for (const s of near) {
    const cur = nights[nights.length - 1];
    if (cur && s.startMs - end < SAME_NIGHT_GAP_MS) {
      cur.push(s);
      end = Math.max(end, s.endMs);
    } else {
      nights.push([s]);
      end = s.endMs;
    }
  }
  let best: SleepNight | null = null;
  for (const n of nights) {
    const asleepMin = asleepMinutes(n);
    if (!best || asleepMin > best.asleepMin) {
      best = { asleepMin, startMs: Math.min(...n.map((s) => s.startMs)), endMs: Math.max(...n.map((s) => s.endMs)) };
    }
  }
  if (!best || best.asleepMin < MIN_NIGHT_MIN || best.asleepMin > MAX_NIGHT_MIN) return 'unknown';
  return best;
}

/** "5 h 10 min", "6 h", "45 min". PURE. */
export function sleepWords(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} h` : `${h} h ${r} min`;
}

/** R-726: the card's main line (member-words). One steady line: no rotation, no food numbers, no blame. */
export const WEAK_DAY_LINE = 'Short sleep or too little protein over a few days can make a workout feel harder. Look after both.';
/** R-726: muted row, switch on but no sleep ended in the 20 hours before the workout ("yet": watches send it late). */
export const NO_SLEEP_LINE = 'No sleep from last night has reached Health Connect yet.';
/** R-726: muted row, switch on but Health Connect refuses the sleep read. */
export const SLEEP_BLOCKED_LINE = "Health Connect isn't sharing your sleep with MettleUp. Turn on Sleep in Health Connect.";

/** R-726: the sleep row for a known night: the aim under 7 hours, else a plain "good night". PURE. */
export function sleepNightLine(asleepMin: number): string {
  const said = `Last night you slept ${sleepWords(asleepMin)}.`;
  return asleepMin < GOOD_SLEEP_MIN ? `${said} Aim for ${GOOD_SLEEP_HOURS} hours or more tonight.` : `${said} That's a good night.`;
}

/**
 * R-726: last night as the card uses it. 'off' = no row at all (switch off, iPhone, no Health Connect, access
 * removed); 'none' = nothing recorded; 'unclear' = only a nap or a nonsense night (hidden, never a guess);
 * 'not-allowed' = Health Connect refuses; 'error' = the read failed (hidden, logged).
 */
export type SleepState = SleepNight | 'off' | 'none' | 'unclear' | 'not-allowed' | 'error';

/** R-726: the card: the main line, and the sleep row or null. */
export interface WeakDayNote {
  text: string;
  sleep: { text: string; muted: boolean } | null;
}

/** R-726: does the card show (clearly weaker, compared fairly)? Decides BEFORE sleep is read (collect less). PURE. */
export function weakDayShows(o: { tone: HeroTone | null | undefined; easyWeek: boolean; drop: number | undefined; fair: boolean | undefined }): boolean {
  if (o.tone !== 'down' || o.easyWeek || o.fair !== true) return false;
  // 1e-9: "exactly 10 %" lighter must count, whatever the float rounding.
  return typeof o.drop === 'number' && Number.isFinite(o.drop) && o.drop >= WEAK_DROP - 1e-9;
}

/** R-726: the card under the finish screen's big card, or null. PURE. */
export function weakDayNote(o: {
  tone: HeroTone | null | undefined;
  easyWeek: boolean;
  drop: number | undefined;
  fair: boolean | undefined;
  sleep: SleepState;
}): WeakDayNote | null {
  if (!weakDayShows(o)) return null;
  const s = o.sleep;
  const sleep =
    typeof s === 'object'
      ? { text: sleepNightLine(s.asleepMin), muted: false }
      : s === 'none'
        ? { text: NO_SLEEP_LINE, muted: true }
        : s === 'not-allowed'
          ? { text: SLEEP_BLOCKED_LINE, muted: true }
          : null;
  return { text: WEAK_DAY_LINE, sleep };
}

// ---------------------------------------------------------------- reading (phone)

/** Can this build read sleep at all (an older native piece cannot)? Android only. */
export function canReadSleep(): boolean {
  if (Platform.OS !== 'android') return false; // iPhone: Apple Health later (docs/ios/PARITY.yaml)
  const n = phoneNative();
  return !!n && typeof n.healthReadSleep === 'function' && typeof n.healthRequestRead === 'function';
}

/** Is sleep reading allowed? null = no Health Connect / cannot read; 'error' = could not be asked now. */
export async function sleepAccess(): Promise<boolean | 'error' | null> {
  const n = phoneNative();
  if (!n || !canReadSleep() || !n.healthAccess) return null;
  if (n.healthStatus() !== 'available') return null;
  if (usePhonePrefs.getState().healthRevoked) return false;
  try {
    const a = await n.healthAccess();
    return a ? a.sleep === true : null;
  } catch (e) {
    console.warn('[ForgeErr] health: sleep access could not be checked', e);
    return 'error';
  }
}

/**
 * QA builds only (qa-device.yml writes extra.qaStandIns with 'sleepSample' into app.json; store and GitHub
 * release builds never carry it): mettleup://qa-sleep?min=N makes "last night" N minutes long (-1 = nothing
 * recorded, -2 = Health Connect not sharing; R-726), so the device UAT can photograph the finish screen's line without a sleep tracker. PURE.
 */
export function hasSleepStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('sleepSample');
}

let qaSleep: number | null = null;

/** QA builds only: set by the qa-sleep link (ignored on every other build). */
export function setQaSleep(min: number | null): void {
  qaSleep = hasSleepStandIn(Constants.expoConfig?.extra) ? min : null;
  console.log(`[QA] sleep stand-in: ${qaSleep == null ? 'off' : `${qaSleep} min`}`);
}

/** True while the made-up night is in use (the line then says so on screen). */
export function qaSleepInUse(): boolean {
  return qaSleep != null && hasSleepStandIn(Constants.expoConfig?.extra);
}

/** True when any sleep in `sessions` ended in the 20 hours before the workout (something was recorded). PURE. */
function anyNear(sessions: readonly HealthSleepSession[], workoutStartMs: number): boolean {
  const from = workoutStartMs - NIGHT_LOOKBACK_MS;
  return sessions.some((s) => s && Number.isFinite(s.endMs) && s.endMs <= workoutStartMs && s.endMs > from);
}

/**
 * R-726: last night's sleep state before a workout, from Health Connect. Never throws. Nothing read here is
 * stored or sent. The switch is checked first (also for the QA stand-in), and nothing is asked on an iPhone.
 */
export async function readSleepState(workoutStartMs: number): Promise<SleepState> {
  const p = usePhonePrefs.getState();
  if (!p.sleepLinkOn) return 'off';
  // iPhone: no Health Connect, so no row at all, not even from the QA stand-in (Apple Health later).
  if (Platform.OS !== 'android') return 'off';
  if (qaSleepInUse()) {
    const min = qaSleep ?? -1;
    if (min === -2) return 'not-allowed';
    if (min < 0) return 'none';
    return { asleepMin: min, startMs: workoutStartMs - 10 * HOUR_MS, endMs: workoutStartMs - 10 * HOUR_MS + min * MIN_MS };
  }
  if (p.healthRevoked || !canReadSleep()) return 'off';
  const n = phoneNative();
  if (!n?.healthReadSleep || n.healthStatus() !== 'available') return 'off';
  try {
    const got = await n.healthReadSleep(workoutStartMs - NIGHT_LOOKBACK_MS, workoutStartMs);
    if (got == null) return 'not-allowed';
    const night = lastNight(got, workoutStartMs);
    if (night !== 'unknown') return night;
    return anyNear(got, workoutStartMs) ? 'unclear' : 'none';
  } catch (e) {
    console.warn('[ForgeErr] health: sleep could not be read from Health Connect', e);
    return 'error';
  }
}

/** Last night's sleep, or 'unknown' for every state without a night (the R-344 answer, kept for its callers). */
export async function readLastNight(workoutStartMs: number): Promise<LastNight> {
  const s = await readSleepState(workoutStartMs);
  return typeof s === 'object' ? s : 'unknown';
}

/** Ask Health Connect for sleep only. False = nothing opened. */
export function askSleep(): boolean {
  const n = phoneNative();
  if (!n?.healthRequestRead || !canReadSleep()) return false;
  usePhonePrefs.getState().setHealthRead({ healthRevoked: false });
  return n.healthRequestRead(['sleep']);
}

// ---------------------------------------------------------------- words (Settings → Health apps)

export const SLEEP_TITLE = 'Sleep and workouts';
export const SLEEP_ABOUT =
  "When a workout is lighter than the previous one, MettleUp can check how long you slept last night, from your watch or sleep app through Health Connect. Your sleep stays on this phone.";
export const SLEEP_ON =
  "On. After a lighter workout, MettleUp checks last night's sleep. Your sleep stays on this phone and is never sent anywhere.";
export const SLEEP_NOT_ALLOWED =
  'Health Connect isn\'t letting MettleUp read your sleep yet. Tap "Open Health Connect" below and turn on "Sleep".';
/** Under the finish screen's line on a QA build with the made-up night. */
export const QA_SLEEP_NOTE = 'Test build: made-up sleep.';

