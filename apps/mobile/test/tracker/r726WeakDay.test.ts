/**
 * R-726 (F287, the owner's own find, 28 Nov 2026): after a CLEARLY weaker workout, compared FAIRLY, the finish screen
 * shows one steady card under the big card: "Short sleep or too little protein over a few days can make a workout feel harder.
 * Look after both." With "Sleep and workouts" on (Android), a second row says last night's sleep, or that none has
 * reached Health Connect yet, or that Health Connect is not sharing it. Design: docs/designs/R-726.md.
 *  - clearly weaker: the big card says lighter AND the drop is >= 10% in total and per working set (fewer sets alone
 *    is not a weak day);
 *  - fairly: previous is this routine's own last run, or today has no routine; and previous is at most 14 days old (numbers-coach, G3: after a longer
 *    break a lighter day is lost fitness, not sleep or protein);
 *  - no sleep row on iPhone, with the switch off, when the read failed or the night is unclear; never "Health
 *    Connect" on an iPhone; the old rotating protein tips and the old sleep sentence are gone.
 * The example table (G3 `examples`) is EXAMPLES below: each row is one history the numbers-coach read.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
const fake = vi.hoisted(() => ({
  extra: {} as Record<string, unknown>,
  os: 'android',
  native: null as null | Record<string, unknown>,
}));
vi.mock('expo-constants', () => ({ default: { get expoConfig() { return { extra: fake.extra }; } } }));
vi.mock('react-native', () => ({ Platform: { get OS() { return fake.os; } } }));
vi.mock('@/tracker/phone/native', () => ({ phoneNative: () => fake.native }));

import { usesBannedWord } from '@/lib/words';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import {
  NO_SLEEP_LINE,
  readLastNight,
  readSleepState,
  setQaSleep,
  SLEEP_BLOCKED_LINE,
  sleepNightLine,
  WEAK_DAY_LINE,
  weakDayNote,
  type SleepState,
} from '@/tracker/phone/sleepLink';
import { FAIR_DAYS, fairCompare, kgHero, WEAK_DROP, workingSets, type HeroTone } from '@/tracker/services/kgHero';

const MAIN = 'Short sleep or too little protein over a few days can make a workout feel harder. Look after both.';
const night = (min: number): SleepState => ({ asleepMin: min, startMs: 0, endMs: min * 60_000 });

/** One history through the real code, the way the finish screen joins it. */
function card(o: {
  today: { kg: number; reps: number; sets: number };
  last: { kg: number; reps: number; sets: number } | null;
  routine?: 'same' | 'other' | 'none';
  daysSince?: number;
  easyWeek?: boolean;
  targetsMet?: boolean;
  sleep?: SleepState;
}) {
  const hero = kgHero(o.today, o.last ? { ...o.last, against: null } : null, 'metric', !!o.easyWeek, 0, !!o.targetsMet);
  const prevISO = o.last ? new Date(Date.UTC(2026, 10, 30) - (o.daysSince ?? 7) * 86_400_000).toISOString().slice(0, 10) : null;
  const fair = fairCompare({ routine: o.routine ?? 'same', todayISO: '2026-11-30', prevISO });
  const note = weakDayNote({ tone: hero?.tone, easyWeek: !!o.easyWeek, drop: hero?.drop, fair, sleep: o.sleep ?? 'off' });
  return { hero, fair, note };
}

const W = (kg: number, reps: number, sets: number) => ({ kg, reps, sets });

/** The example table (numbers-coach, G3). shows = the card shows; sleep = the second row's words or null. */
const EXAMPLES: {
  name: string;
  input: Parameters<typeof card>[0];
  compared: string;
  tone: HeroTone | null;
  shows: boolean;
  sleep: string | null;
}[] = [
  { name: 'first workout ever', input: { today: W(1500, 40, 12), last: null }, compared: 'nothing', tone: 'first', shows: false, sleep: null },
  { name: 'no sleep data (switch off), 15% lighter', input: { today: W(1700, 40, 16), last: W(2000, 40, 16) }, compared: 'Push 1 last week', tone: 'down', shows: true, sleep: null },
  { name: 'short sleep 5 h 10 min, 15% lighter', input: { today: W(1700, 40, 16), last: W(2000, 40, 16), sleep: night(310) }, compared: 'Push 1 last week', tone: 'down', shows: true, sleep: 'Last night you slept 5 h 10 min. Aim for 7 hours or more tonight.' },
  { name: 'good sleep 7 h 40 min, 15% lighter', input: { today: W(1700, 40, 16), last: W(2000, 40, 16), sleep: night(460) }, compared: 'Push 1 last week', tone: 'down', shows: true, sleep: "Last night you slept 7 h 40 min. That's a good night." },
  { name: 'switch on, nothing in Health Connect', input: { today: W(1700, 40, 16), last: W(2000, 40, 16), sleep: 'none' }, compared: 'Push 1 last week', tone: 'down', shows: true, sleep: NO_SLEEP_LINE_TEXT() },
  { name: 'switch on, Sleep not shared', input: { today: W(1700, 40, 16), last: W(2000, 40, 16), sleep: 'not-allowed' }, compared: 'Push 1 last week', tone: 'down', shows: true, sleep: BLOCKED_TEXT() },
  { name: 'read failed', input: { today: W(1700, 40, 16), last: W(2000, 40, 16), sleep: 'error' }, compared: 'Push 1 last week', tone: 'down', shows: true, sleep: null },
  { name: 'only a nap found (unclear)', input: { today: W(1700, 40, 16), last: W(2000, 40, 16), sleep: 'unclear' }, compared: 'Push 1 last week', tone: 'down', shows: true, sleep: null },
  { name: '9% lighter (small dip)', input: { today: W(1820, 40, 16), last: W(2000, 40, 16), sleep: night(300) }, compared: 'Push 1 last week', tone: 'down', shows: false, sleep: null },
  { name: 'exactly 10% lighter', input: { today: W(1800, 40, 16), last: W(2000, 40, 16) }, compared: 'Push 1 last week', tone: 'down', shows: true, sleep: null },
  { name: 'fewer sets only (17 of 20 sets, same weights)', input: { today: W(1700, 170, 17), last: W(2000, 200, 20) }, compared: 'Push 1 last week', tone: 'down', shows: false, sleep: null },
  { name: 'fewer sets AND lighter sets', input: { today: W(1400, 170, 17), last: W(2000, 200, 20) }, compared: 'Push 1 last week', tone: 'down', shows: true, sleep: null },
  { name: 'much shorter workout (under 60%)', input: { today: W(800, 20, 6), last: W(2000, 40, 16) }, compared: 'not compared', tone: 'first', shows: false, sleep: null },
  { name: 'easy week', input: { today: W(1000, 20, 8), last: W(2000, 40, 16), easyWeek: true }, compared: 'Push 1 last week', tone: 'down', shows: false, sleep: null },
  { name: 'every target met (heavier, fewer reps)', input: { today: W(1700, 32, 16), last: W(2000, 40, 16), targetsMet: true }, compared: 'Push 1 last week', tone: 'met', shows: false, sleep: null },
  { name: 'heavier than previous', input: { today: W(2100, 40, 16), last: W(2000, 40, 16) }, compared: 'Push 1 last week', tone: 'up', shows: false, sleep: null },
  { name: 'Legs 1 compared with Leg 2 (other routine)', input: { today: W(1700, 40, 16), last: W(2000, 40, 16), routine: 'other' }, compared: 'Leg 2 (another routine)', tone: 'down', shows: false, sleep: null },
  { name: 'empty workout (no routine), 15% lighter', input: { today: W(1700, 40, 16), last: W(2000, 40, 16), routine: 'none' }, compared: 'last workout of its kind', tone: 'down', shows: true, sleep: null },
  { name: 'first back after 40 days', input: { today: W(1500, 40, 16), last: W(2000, 40, 16), daysSince: 40 }, compared: 'Push 1, 40 days ago', tone: 'down', shows: false, sleep: null },
  { name: '14 days after (a missed week)', input: { today: W(1500, 40, 16), last: W(2000, 40, 16), daysSince: 14 }, compared: 'Push 1, 14 days ago', tone: 'down', shows: true, sleep: null },
  { name: 'back after 15 days', input: { today: W(1500, 40, 16), last: W(2000, 40, 16), daysSince: 15 }, compared: 'Push 1, 15 days ago', tone: 'down', shows: false, sleep: null },
  { name: 'no-weight workout, 20% fewer reps', input: { today: W(0, 80, 8), last: W(0, 100, 8) }, compared: 'Pull-ups last week', tone: 'down', shows: true, sleep: null },
];
function NO_SLEEP_LINE_TEXT(): string { return 'No sleep from last night has reached Health Connect yet.'; }
function BLOCKED_TEXT(): string { return "Health Connect isn't sharing your sleep with MettleUp. Turn on Sleep in Health Connect."; }

/** Many workouts: a month of Push 1, eight runs, one bad day. */
const MONTH = [2000, 2050, 2100, 1950, 2150, 1800, 2200, 2250];

describe('R-726: the examples (G3 table)', () => {
  for (const ex of EXAMPLES) {
    it(`${ex.name}: ${ex.shows ? 'card' : 'no card'}${ex.sleep ? ` + "${ex.sleep}"` : ''}`, () => {
      const { hero, note } = card(ex.input);
      expect(hero?.tone ?? null).toBe(ex.tone);
      expect(note != null).toBe(ex.shows);
      if (note) {
        expect(note.text).toBe(MAIN);
        expect(note.sleep?.text ?? null).toBe(ex.sleep);
      }
    });
  }
  it('a month of one routine: the card shows once, on the one bad day (1,800 after 2,150)', () => {
    const shown = MONTH.slice(1).map((kg, i) => card({ today: W(kg, 40, 16), last: W(MONTH[i], 40, 16), sleep: night(420) }).note != null);
    expect(shown).toEqual([false, false, false, false, true, false, false]);
  });
});

describe('R-726: the rules', () => {
  it('drop: the smaller of the total drop and the per-set drop, only on a lighter day', () => {
    expect(kgHero(W(1700, 40, 16), { ...W(2000, 40, 16), against: null }, 'metric')!.drop).toBeCloseTo(0.15, 5);
    expect(kgHero(W(1700, 170, 17), { ...W(2000, 200, 20), against: null }, 'metric')!.drop).toBeCloseTo(0, 5);
    expect(kgHero(W(2100, 40, 16), { ...W(2000, 40, 16), against: null }, 'metric')!.drop).toBeUndefined();
    // Without set counts (older callers): the total drop alone.
    expect(kgHero({ kg: 1700, reps: 40 }, { kg: 2000, reps: 40, against: null }, 'metric')!.drop).toBeCloseTo(0.15, 5);
    expect(WEAK_DROP).toBe(0.1);
  });
  it('fair: own routine or no routine, previous at most 14 days old', () => {
    expect(FAIR_DAYS).toBe(14);
    expect(fairCompare({ routine: 'same', todayISO: '2026-11-30', prevISO: '2026-11-23' })).toBe(true);
    expect(fairCompare({ routine: 'none', todayISO: '2026-11-30', prevISO: '2026-11-23' })).toBe(true);
    expect(fairCompare({ routine: 'other', todayISO: '2026-11-30', prevISO: '2026-11-23' })).toBe(false);
    expect(fairCompare({ routine: 'same', todayISO: '2026-11-30', prevISO: '2026-11-16' })).toBe(true);
    expect(fairCompare({ routine: 'same', todayISO: '2026-11-30', prevISO: '2026-11-15' })).toBe(false);
    expect(fairCompare({ routine: 'same', todayISO: '2026-11-30', prevISO: null })).toBe(false);
    // A clock moved back (previous "in the future") is not a fair comparison either.
    expect(fairCompare({ routine: 'same', todayISO: '2026-11-30', prevISO: '2026-12-05' })).toBe(false);
  });
  it('working sets leave warm-ups out', () => {
    expect(workingSets({ exercises: [{ sets: [{ isWarmup: true }, { isWarmup: false }, { isWarmup: false }] }, { sets: [{ isWarmup: false }] }] })).toBe(3);
  });
  it('the words: one steady main line, the sleep rows, never blame, no banned word', () => {
    expect(WEAK_DAY_LINE).toBe(MAIN);
    expect(sleepNightLine(310)).toBe('Last night you slept 5 h 10 min. Aim for 7 hours or more tonight.');
    expect(sleepNightLine(419)).toBe('Last night you slept 6 h 59 min. Aim for 7 hours or more tonight.');
    expect(sleepNightLine(420)).toBe("Last night you slept 7 h. That's a good night.");
    expect(NO_SLEEP_LINE).toBe(NO_SLEEP_LINE_TEXT());
    expect(SLEEP_BLOCKED_LINE).toBe(BLOCKED_TEXT());
    for (const t of [WEAK_DAY_LINE, sleepNightLine(310), sleepNightLine(460), NO_SLEEP_LINE, SLEEP_BLOCKED_LINE]) {
      expect(usesBannedWord(t), t).toBe(false);
      expect(t, t).not.toMatch(/\b(insomnia|disorder|deficien|diagnos|doctor|fail|fault|lazy|weak|you ate|grams?|palm)\b/i);
      expect(t.split(/\s+/).length, t).toBeLessThanOrEqual(20);
    }
  });
  it('muted rows: no sleep and not shared are muted, a known night is not', () => {
    const base = { tone: 'down' as const, easyWeek: false, drop: 0.2, fair: true };
    expect(weakDayNote({ ...base, sleep: night(300) })!.sleep).toEqual({ text: sleepNightLine(300), muted: false });
    expect(weakDayNote({ ...base, sleep: 'none' })!.sleep).toEqual({ text: NO_SLEEP_LINE, muted: true });
    expect(weakDayNote({ ...base, sleep: 'not-allowed' })!.sleep).toEqual({ text: SLEEP_BLOCKED_LINE, muted: true });
    expect(weakDayNote({ ...base, sleep: 'off' })).toEqual({ text: MAIN, sleep: null });
  });
});

describe('R-726: reading the sleep state, Android and iPhone (platform sides)', () => {
  const START = Date.UTC(2026, 10, 5, 13, 0); // 18:30 IST
  const goodNight = [{ startMs: START - 14 * 3600e3, endMs: START - 9 * 3600e3, stages: [] }]; // 5 h
  const hc = (over: Record<string, unknown> = {}) => ({
    healthStatus: () => 'available',
    healthRequestRead: () => true,
    healthReadSleep: async () => goodNight,
    ...over,
  });
  const reset = (on: boolean, os: 'android' | 'ios' = 'android') => {
    fake.extra = {};
    fake.os = os;
    fake.native = hc();
    setQaSleep(null);
    usePhonePrefs.setState({ sleepLinkOn: on, healthRevoked: false });
  };

  it('Android, switch on, a night: the night', async () => {
    reset(true);
    expect(await readSleepState(START)).toMatchObject({ asleepMin: 300 });
  });
  it('Android, switch on, Health Connect has nothing: none', async () => {
    reset(true);
    fake.native = hc({ healthReadSleep: async () => [] });
    expect(await readSleepState(START)).toBe('none');
  });
  it('Android, only a nap or nonsense in the window: unclear (never a guess)', async () => {
    reset(true);
    fake.native = hc({ healthReadSleep: async () => [{ startMs: START - 5 * 3600e3, endMs: START - 4 * 3600e3, stages: [] }] });
    expect(await readSleepState(START)).toBe('unclear');
  });
  it('Android, Sleep not shared (the read returns null): not-allowed', async () => {
    reset(true);
    fake.native = hc({ healthReadSleep: async () => null });
    expect(await readSleepState(START)).toBe('not-allowed');
  });
  it('Android, the read throws: error, logged, never a crash', async () => {
    reset(true);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    fake.native = hc({ healthReadSleep: async () => { throw new Error('timeout'); } });
    expect(await readSleepState(START)).toBe('error');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
  it('Android, switch off, access removed, or no Health Connect: off, Health Connect never asked', async () => {
    reset(false);
    let asked = false;
    fake.native = hc({ healthReadSleep: async () => ((asked = true), goodNight) });
    expect(await readSleepState(START)).toBe('off');
    reset(true);
    usePhonePrefs.setState({ healthRevoked: true });
    expect(await readSleepState(START)).toBe('off');
    reset(true);
    fake.native = hc({ healthStatus: () => 'unavailable' });
    expect(await readSleepState(START)).toBe('off');
    expect(asked).toBe(false);
  });
  it('iPhone, even with the switch on: off, so no sleep row and never "Health Connect"', async () => {
    reset(true, 'ios');
    let asked = false;
    fake.native = hc({ healthReadSleep: async () => ((asked = true), goodNight) });
    const s = await readSleepState(START);
    expect(s).toBe('off');
    expect(asked).toBe(false);
    const n = weakDayNote({ tone: 'down', easyWeek: false, drop: 0.2, fair: true, sleep: s });
    expect(JSON.stringify(n ?? '')).not.toMatch(/Health Connect/);
  });
  it('QA stand-in: -1 = none, -2 = not-allowed, N = a night', async () => {
    reset(true);
    fake.extra = { qaStandIns: ['sleepSample'] };
    setQaSleep(-1);
    expect(await readSleepState(START)).toBe('none');
    setQaSleep(-2);
    expect(await readSleepState(START)).toBe('not-allowed');
    setQaSleep(310);
    expect(await readSleepState(START)).toMatchObject({ asleepMin: 310 });
    fake.os = 'ios'; // review G5: an iPhone QA build never shows a Health Connect row either
    setQaSleep(-2);
    expect(await readSleepState(START)).toBe('off');
    setQaSleep(null);
  });
  it('readLastNight keeps its old answer: a night or unknown', async () => {
    reset(true);
    expect(await readLastNight(START)).toMatchObject({ asleepMin: 300 });
    fake.native = hc({ healthReadSleep: async () => [] });
    expect(await readLastNight(START)).toBe('unknown');
  });
});
