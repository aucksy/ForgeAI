/**
 * R-787 (F304, owner decision 2 Dec 2026): "the after-workout message keeps changing and lists eggs, paneer, dal,
 * curd, chicken or fish". Decision: ONE fixed message; it may change only when sleep data exists.
 *
 * Cause: R-344's protein tips took turns on the finish screen (one listed those foods). R-726 replaced them with one
 * steady line. This test guards the whole family so a food list or a rotation cannot come back:
 *  1. the finish card's main line is the exact same sentence for every workout, date and old saved tip counter;
 *  2. the card changes only through its sleep row, and only a real night of sleep gives a normal (not grey) row;
 *  3. no member-facing source (phone, watch, notifications, What's new) names foods, outside an exact allow-list;
 *  4. the card draws only that line and reads no tip counter; the cloud note drops food names while nutrition is hidden.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

// Only pure functions run here; these keep the sleep reader's device imports quiet (as r726WeakDay.test.ts does).
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/tracker/phone/native', () => ({ phoneNative: () => null }));

import * as sleepLink from '@/tracker/phone/sleepLink';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { noteAllowed } from '@/tracker/services/coachNote';

const { WEAK_DAY_LINE, weakDayNote, NO_SLEEP_LINE, SLEEP_BLOCKED_LINE, sleepNightLine } = sleepLink;
type SleepState = sleepLink.SleepState;

/** The one fixed line (owner's F304 decision). Changing it is a product decision: change it here on purpose. */
const FIXED = 'Short sleep or too little protein over a few days can make a workout feel harder. Look after both.';

const FOOD = /\b(eggs?|paneer|dal|curd|dahi|chicken|fish|mutton|whey|milk|soya|rajma|chana|sprouts|tofu|oats|rotis?|banana|almonds?|nuts)\b/i;

const night = (min: number): SleepState => ({ asleepMin: min, startMs: 0, endMs: min * 60_000 });
const SLEEPS: SleepState[] = ['off', 'none', 'unclear', 'not-allowed', 'error', night(240), night(330), night(419), night(420), night(560)];
const DROPS = [0.1, 0.12, 0.2, 0.35, 0.5, 0.9];
// Thirty different days, across months and a year end (the old tips turned every 3 days).
const DAYS = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 10, 20) + i * 4 * 86_400_000));

afterEach(() => {
  vi.useRealTimers();
});

describe('R-787 (F304): one fixed after-workout line', () => {
  it('the same exact sentence after every workout, on every day, whatever the old tip counter says', () => {
    const seen = new Set<string>();
    let cards = 0;
    for (const [d, day] of DAYS.entries()) {
      vi.useFakeTimers();
      vi.setSystemTime(day);
      // The old R-344 bookkeeping (still in saved prefs on phones that had v0.80.0) must change nothing.
      usePhonePrefs.setState({ proteinTipDay: day.toISOString().slice(0, 10), proteinTipNext: d, sleepLinkOn: d % 2 === 0 });
      for (const drop of DROPS) {
        for (const sleep of SLEEPS) {
          const n = weakDayNote({ tone: 'down', easyWeek: false, drop, fair: true, sleep });
          expect(n).not.toBeNull();
          seen.add(n!.text);
          cards++;
        }
      }
      vi.useRealTimers();
    }
    expect(cards).toBe(DAYS.length * DROPS.length * SLEEPS.length);
    expect([...seen]).toEqual([FIXED]);
    expect(WEAK_DAY_LINE).toBe(FIXED);
  });

  it('only the sleep row changes, and only a real night gives a normal row', () => {
    const base = { tone: 'down' as const, easyWeek: false, drop: 0.2, fair: true };
    // No sleep data: no row at all, or a grey setup row (Sleep switched on but nothing arrived / not shared).
    expect(weakDayNote({ ...base, sleep: 'off' })!.sleep).toBeNull();
    expect(weakDayNote({ ...base, sleep: 'unclear' })!.sleep).toBeNull();
    expect(weakDayNote({ ...base, sleep: 'error' })!.sleep).toBeNull();
    expect(weakDayNote({ ...base, sleep: 'none' })!.sleep).toEqual({ text: NO_SLEEP_LINE, muted: true });
    expect(weakDayNote({ ...base, sleep: 'not-allowed' })!.sleep).toEqual({ text: SLEEP_BLOCKED_LINE, muted: true });
    // Sleep data: the row says the night.
    for (const min of [240, 330, 420, 560]) {
      expect(weakDayNote({ ...base, sleep: night(min) })!.sleep).toEqual({ text: sleepNightLine(min), muted: false });
    }
  });

  it('no line on the card names a food or gives a number about food', () => {
    for (const t of [FIXED, NO_SLEEP_LINE, SLEEP_BLOCKED_LINE, sleepNightLine(300), sleepNightLine(480)]) {
      expect(t, t).not.toMatch(FOOD);
      expect(t, t).not.toMatch(/\b(\d+\s*g|grams?|palm|portion|serving|scoop)\b/i);
    }
  });

  it('sleepLink keeps no list of tips that could take turns', () => {
    const lists = Object.entries(sleepLink).filter(([, v]) => Array.isArray(v) && v.some((x) => typeof x === 'string'));
    expect(lists.map(([k]) => k)).toEqual([]);
    expect(Object.keys(sleepLink).filter((k) => /tip/i.test(k))).toEqual([]);
  });
});

const MOBILE = resolve(__dirname, '../..');
const read = (f: string) => readFileSync(resolve(MOBILE, f), 'utf8').replace(/\r\n/g, '\n');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'build' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|kt|xml)$/.test(name)) out.push(relative(MOBILE, p).split('\\').join('/'));
  }
  return out;
}

/** The only files allowed to name foods, each with why. A new file here is a product decision. */
const FOOD_ALLOWED: Record<string, string> = {
  'src/ai/localCoach.ts': 'meal logger food table (nutrition hidden)',
  'src/ai/orchestrator.ts': 'meal logger example "2 rotis, dal and paneer" (coach hidden)',
  'src/ai/tools.ts': 'meal logger tool help (coach hidden)',
  'src/app/nutrition.tsx': 'meal logger placeholder (nutrition hidden)',
  'src/db/seed/meals.ts': 'demo meals for the meal logger',
  'src/types/models.ts': 'meal type comment',
  'src/engine/insights.ts': 'frozen engine; protein-goal insight on the hidden nutrition dashboard',
  'src/shop/catalog.ts': 'shop product names and descriptions (whey)',
  'src/shop/gym.ts': 'shop comment with a product name',
  'src/shop/money.ts': 'shop comment with a product name',
  'src/shop/types.ts': 'shop comment with a product name',
  'src/tracker/catalog/catalogData.ts': 'exercise catalogue wording ("banana hold")',
  'src/tracker/services/coachNote.ts': 'the filter that DROPS food words from the cloud note',
};

describe('R-787 (F304): the food-line family on every surface', () => {
  const files = [...walk(resolve(MOBILE, 'src')), ...walk(resolve(MOBILE, 'android/wear/src/main')), ...walk(resolve(MOBILE, 'modules'))];

  it('scans the phone, the watch and the notification modules', () => {
    expect(files.some((f) => f.startsWith('src/tracker/phone/'))).toBe(true);
    expect(files.some((f) => f.startsWith('android/wear/'))).toBe(true);
    expect(files.some((f) => f.startsWith('modules/'))).toBe(true);
    expect(files).toContain('src/lib/whatsNew.ts');
    expect(files).toContain('src/app/session/finish.tsx');
  });

  it('no source outside the allow-list names a food', () => {
    const hits = files.filter((f) => !(f in FOOD_ALLOWED) && FOOD.test(read(f)));
    expect(hits).toEqual([]);
  });

  it('the finish card draws only the steady line and reads no tip counter', () => {
    const card = read('src/tracker/components/ShortDayLine.tsx');
    expect(card).toMatch(/weakDayNote\(/);
    expect(card).not.toMatch(/proteinTip|usePhonePrefs|tipNext|tipDay|Math\.random|Date\.now|getDay\(|getDate\(/);
    const finish = read('src/app/session/finish.tsx');
    expect(finish).not.toMatch(/proteinTip|PROTEIN_TIPS/);
    expect(read('src/tracker/phone/sleepLink.ts')).not.toMatch(/PROTEIN_TIPS|proteinTip/);
  });

  it('a cloud after-workout note naming foods is dropped while nutrition is hidden', () => {
    const old = 'Muscles grow back stronger between workouts, with protein and rest. Eggs, paneer, dal, curd, chicken or fish with each meal all help.';
    for (const t of [old, 'Great push day. Eggs and paneer help you bounce back.', 'Have some dal and curd tonight.', 'Chicken or fish after this one.']) {
      expect(noteAllowed(t, { nutrition: false }), t).toBe(false);
    }
    expect(noteAllowed('12% more kg lifted than your last push workout (4,200 kg).', { nutrition: false })).toBe(true);
  });
});
