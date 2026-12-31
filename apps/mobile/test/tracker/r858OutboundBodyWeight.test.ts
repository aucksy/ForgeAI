/**
 * R-858 (tests first, from docs/designs/R-858.md sections 4 and 12): nothing a member shares can be divided back
 * to their body weight.
 *
 * The share picture's "+N kg more than previous" line was built from full volume, which adds body weight on
 * pull-ups and dips: 40 -> 41 pull-ups at 78 kg read "+78 kg" beside "REPS 41". After the fix the picture line
 * counts in the picture's own box (bar kg or reps), and shows only when the finish card's own verdict is "up".
 *
 * Written first (G3) with 16 checks expected to fail; the build (G4) turned every one plain.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { setDisplayUnits } from '@/lib/units';
import { feedItemFrom } from '@/shop/feed/feedText';
import type { SetMeta } from '@/tracker/db/trackerSets';
import * as volumeMod from '@/tracker/engine/volume';
import { exerciseRecords, type RecordSession } from '@/tracker/engine/records';
import type { LogType } from '@/tracker/engine/logTypes';
import type { SessionSummaryData } from '@/tracker/services/finishSummary';
import * as kgHeroMod from '@/tracker/services/kgHero';
import { workingReps, workingSets, type KgHero, type HeroTotals, type HeroLast } from '@/tracker/services/kgHero';
import type { RecordEventRow } from '@/tracker/services/recordsService';
import { workoutText } from '@/tracker/services/shareText';
import { liftedStat } from '@/tracker/share/reportCard';
import { completeLine } from '@/tracker/share/workoutCard';
import * as workoutInputMod from '@/tracker/share/workoutInput';
import { recordFitsPicture, workoutShareInput } from '@/tracker/share/workoutInput';
import type { Exercise } from '@/types/models';

vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/cloud/sync', () => ({ maybeSync: async () => undefined }));

afterEach(() => setDisplayUnits('metric'));

// ---------------------------------------------------------------- the new parts the note names (section 14)

/** Section 14 step 2: the picture's own totals, by the box's rule. */
interface ShareTotals {
  box: 'kg' | 'reps' | 'other';
  kg: number;
  reps: number;
}

/** `shareTotalsOf` is built at G4; reached by name so this file type-checks before then. */
function shareTotalsOf(data: SessionSummaryData): ShareTotals {
  const fn = (workoutInputMod as unknown as Record<string, unknown>).shareTotalsOf;
  if (typeof fn !== 'function') throw new Error('R-858: workoutInput.shareTotalsOf does not exist yet');
  return (fn as (d: SessionSummaryData) => ShareTotals)(data);
}

/** `barSetKg` (section 14 step 1), reached by name for the same reason. */
function barSetKg(s: { weightKg: number; reps: number; isWarmup: boolean; loadMode?: 'one' | 'both' | null }, rule: { logType: LogType; loadMode: 'one' | 'both' }): number {
  const fn = (volumeMod as unknown as Record<string, unknown>).barSetKg;
  if (typeof fn !== 'function') throw new Error('R-858: volume.barSetKg does not exist yet');
  return (fn as (a: typeof s, b: typeof rule) => number)(s, rule);
}

/** kgHero with the 7th argument of section 14 step 3 (extra arguments are ignored before the build). */
function hero(today: HeroTotals, last: HeroLast | null, share?: { today: ShareTotals; last: ShareTotals | null }, noiseKg = 0): KgHero | null {
  const fn = kgHeroMod.kgHero as unknown as (...a: unknown[]) => KgHero | null;
  return fn(today, last, 'metric', false, noiseKg, false, share);
}

// ---------------------------------------------------------------- an example member history

type Move = 'bench' | 'pullup' | 'dip' | 'run';
const MOVES: Record<Move, { name: string; logType: LogType; bwShare: number }> = {
  bench: { name: 'Bench Press', logType: 'weight_reps', bwShare: 0 },
  pullup: { name: 'Pull-Up', logType: 'reps', bwShare: 1 },
  dip: { name: 'Chest Dip', logType: 'reps', bwShare: 1 },
  run: { name: 'Running', logType: 'distance', bwShare: 0 },
};

interface Group {
  move: Move;
  /** [weightKg, reps] per working set; a run uses [0, 0] with `metres`. */
  sets: [number, number][];
  metres?: number;
}

const PREV = { id: 'prev', dateISO: '2026-10-01', startedAt: new Date(2026, 9, 1, 18).getTime() };
const TODAY = { id: 'today', dateISO: '2026-10-06', startedAt: new Date(2026, 9, 6, 18).getTime() };

function ex(move: Move): Exercise {
  return { id: move, name: MOVES[move].name, aliases: [], muscleGroup: 'back', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 } as Exercise;
}

/** One workout as `getSessionSummary` hands it to the screens, with full volume at body weight `bw`. */
function workout(w: typeof PREV, groups: Group[], bw: number, records: RecordEventRow[] = []): SessionSummaryData {
  const setMeta: Record<string, SetMeta> = {};
  const kinds: SessionSummaryData['kinds'] = {};
  let total = 0;
  let n = 0;
  const exercises = groups.map((g) => {
    const m = MOVES[g.move];
    kinds[g.move] = { logType: m.logType, loadMode: 'one', distUnit: 'km', catalogKey: null, bwShare: m.bwShare };
    const sets = g.sets.map(([kg, reps], i) => {
      n += 1;
      const id = `${w.id}-set${n}`;
      setMeta[id] = { rpe: null, setType: 'normal', note: null, supersetGroup: null, ...(g.metres ? { distanceM: g.metres } : {}) } as SetMeta;
      total += volumeMod.setVolumeKg({ weightKg: kg, reps, isWarmup: false }, { logType: m.logType, loadMode: 'one', bwShare: m.bwShare }, bw);
      return { id, sessionId: w.id, exerciseId: g.move, setNumber: i + 1, weightKg: kg, reps, isWarmup: false };
    });
    return { exercise: ex(g.move), sets, volumeKg: 0 };
  });
  return {
    session: {
      id: w.id,
      dateISO: w.dateISO,
      startedAt: w.startedAt,
      endedAt: w.startedAt + 3_600_000,
      dayType: 'pull',
      notes: null,
      source: 'manual',
      title: 'Pull A',
      exercises,
      totalVolumeKg: total,
    },
    durationSec: 3600,
    totalVolumeKg: total,
    workingSetCount: n,
    exerciseCount: exercises.length,
    prs: [],
    records,
    muscles: [],
    setMeta,
    kinds,
    needsBodyweight: false,
  } as SessionSummaryData;
}

/** Today's records, COMPUTED by the record engine over both workouts with the body weight of those days. */
function computedRecords(prev: Group[], today: Group[], bwPrev: number, bwToday: number): RecordEventRow[] {
  const rows: RecordEventRow[] = [];
  const moves = [...new Set(today.map((g) => g.move))];
  for (const move of moves) {
    const m = MOVES[move];
    const sessions: RecordSession[] = [];
    const p = prev.find((g) => g.move === move);
    if (p) sessions.push({ sessionId: PREV.id, dateISO: PREV.dateISO, startedAt: PREV.startedAt, sets: p.sets.map(([weightKg, reps]) => ({ weightKg, reps, distanceM: p.metres ?? null })) });
    const t = today.find((g) => g.move === move)!;
    sessions.push({ sessionId: TODAY.id, dateISO: TODAY.dateISO, startedAt: TODAY.startedAt, sets: t.sets.map(([weightKg, reps]) => ({ weightKg, reps, distanceM: t.metres ?? null })) });
    const bw = [
      { dateISO: PREV.dateISO, weightKg: bwPrev },
      { dateISO: TODAY.dateISO, weightKg: bwToday },
    ];
    const r = exerciseRecords(sessions, { logType: m.logType, loadMode: 'one', bwShare: m.bwShare, name: m.name }, bw);
    for (const e of r.events) {
      if (e.sessionId !== TODAY.id) continue;
      rows.push({ ...e, exerciseId: move, exerciseName: m.name, info: { logType: m.logType, loadMode: 'one', distUnit: 'km' } });
    }
  }
  return rows;
}

/** Everything a real finish works out, at body weight `bwPrev` last time and `bwToday` today. */
function finish(prevG: Group[], todayG: Group[], bwPrev: number, bwToday = bwPrev) {
  const prev = workout(PREV, prevG, bwPrev);
  const today = workout(TODAY, todayG, bwToday, computedRecords(prevG, todayG, bwPrev, bwToday));
  let share: { today: ShareTotals; last: ShareTotals | null } | undefined;
  try {
    share = { today: shareTotalsOf(today), last: shareTotalsOf(prev) };
  } catch {
    share = undefined; // before the build: the note's function does not exist yet
  }
  const h = hero(
    { kg: today.totalVolumeKg, reps: workingReps(today.session), sets: workingSets(today.session) },
    { kg: prev.totalVolumeKg, reps: workingReps(prev.session), sets: workingSets(prev.session), against: null },
    share,
  );
  return { today, prev, hero: h, line: h?.shareLine ?? null };
}

const x3 = (kg: number, reps: number): [number, number][] => [
  [kg, reps],
  [kg, reps],
  [kg, reps],
];

/** The example history (section 12): previous and today for each workout. */
const HISTORY: Record<string, { prev: Group[]; today: Group[] }> = {
  'pull-ups only, 40 then 41 reps': {
    prev: [{ move: 'pullup', sets: [[0, 14], [0, 13], [0, 13]] }],
    today: [{ move: 'pullup', sets: [[0, 14], [0, 14], [0, 13]] }],
  },
  'chest dips only, 35 then 36 reps': {
    prev: [{ move: 'dip', sets: [[0, 12], [0, 12], [0, 11]] }],
    today: [{ move: 'dip', sets: [[0, 12], [0, 12], [0, 12]] }],
  },
  'bench 60 -> 62.5 kg x 5 x 3, pull-ups flat at 40': {
    prev: [{ move: 'bench', sets: x3(60, 5) }, { move: 'pullup', sets: [[0, 14], [0, 13], [0, 13]] }],
    today: [{ move: 'bench', sets: x3(62.5, 5) }, { move: 'pullup', sets: [[0, 14], [0, 13], [0, 13]] }],
  },
  'bench flat, pull-ups 40 then 45': {
    prev: [{ move: 'bench', sets: x3(60, 5) }, { move: 'pullup', sets: [[0, 14], [0, 13], [0, 13]] }],
    today: [{ move: 'bench', sets: x3(60, 5) }, { move: 'pullup', sets: [[0, 15], [0, 15], [0, 15]] }],
  },
};

// ---------------------------------------------------------------- 1. the body-weight guard (computed history)

describe('R-858 guard: nothing on this card\'s surfaces changes when only body weight changes (60 kg vs 95 kg)', () => {
  for (const [name, h] of Object.entries(HISTORY)) {
    // Bench-only gains already read the same at both weights (bar kg and full volume move together there).
    it(`${name}: the picture line is the same at 60 kg and 95 kg`, () => {
      const a = finish(h.prev, h.today, 60);
      const b = finish(h.prev, h.today, 95);
      expect(b.line).toBe(a.line);
      expect(a.line ?? '').not.toMatch(/60|95/);
    });

    it(`${name}: the picture's input (box, exercises, computed records, record count) is the same at 60 kg and 95 kg`, () => {
      const a = finish(h.prev, h.today, 60);
      const b = finish(h.prev, h.today, 95);
      expect(JSON.stringify(workoutShareInput(b.today))).toBe(JSON.stringify(workoutShareInput(a.today)));
    });

    it(`${name}: the share text is the same at 60 kg and 95 kg`, () => {
      const a = finish(h.prev, h.today, 60);
      const b = finish(h.prev, h.today, 95);
      expect(workoutText(b.today)).toBe(workoutText(a.today));
    });
  }
});

// ---------------------------------------------------------------- 1b. F153: a post in the Gym feed

describe('F153 Gym feed: the text of a post never holds the body weight', () => {
  /** The post of a workout, from the same saved data as the finish screen. */
  const postOf = (d: SessionSummaryData) =>
    feedItemFrom({
      id: d.session.id,
      day: d.session.dateISO,
      name: 'Pull A',
      minutes: 60,
      records: 0,
      exercises: d.session.exercises.map((g) => ({
        name: g.exercise.name,
        key: g.exercise.id,
        logType: d.kinds[g.exercise.id]!.logType,
        loadMode: d.kinds[g.exercise.id]!.loadMode,
        muscles: { primary: ['lats' as const], secondary: [] },
        sets: g.sets,
      })),
    });

  it('pull-ups and dips with and without added weight: the same post at 61 kg and at 97 kg, kg = the added weight only', () => {
    const groups: Group[] = [
      { move: 'pullup', sets: [[0, 14], [10, 8]] },
      { move: 'dip', sets: [[0, 12]] },
    ];
    const light = workout(TODAY, groups, 61);
    const heavy = workout(TODAY, groups, 97);
    expect(heavy.totalVolumeKg).toBeGreaterThan(light.totalVolumeKg); // the app's own number has the body weight in it
    expect(postOf(heavy)).toEqual(postOf(light));
    expect(postOf(light)).toMatchObject({ kg: 80, ex: 'Pull-Up\tpullup\tw\t0x14,+10x8\nChest Dip\tdip\tr\t12' });
  });
});

// ---------------------------------------------------------------- 2. the picture-line rules (section 4 Sees)

describe('R-858: the picture line counts in the picture\'s own box', () => {
  it('pull-ups only, 40 -> 41 at 78 kg: "+1 rep more than previous", never kg', () => {
    const f = finish(HISTORY['pull-ups only, 40 then 41 reps'].prev, HISTORY['pull-ups only, 40 then 41 reps'].today, 78);
    expect(f.hero?.tone).toBe('up');
    expect(f.line).toBe('+1 rep more than previous');
  });

  it('chest dips only, 35 -> 36: "+1 rep more than previous"', () => {
    const f = finish(HISTORY['chest dips only, 35 then 36 reps'].prev, HISTORY['chest dips only, 35 then 36 reps'].today, 78);
    expect(f.line).toBe('+1 rep more than previous');
  });

  it('bench 60 -> 62.5 kg x 5 x 3 with pull-ups flat: "+38 kg more than previous" at 60 and at 95 kg', () => {
    const h = HISTORY['bench 60 -> 62.5 kg x 5 x 3, pull-ups flat at 40'];
    expect(finish(h.prev, h.today, 60).line).toBe('+38 kg more than previous');
    expect(finish(h.prev, h.today, 95).line).toBe('+38 kg more than previous');
  });

  it('bench flat, pull-ups +5 (box KG LIFTED, bar kg flat): no line, while the card still says up', () => {
    const h = HISTORY['bench flat, pull-ups 40 then 45'];
    const f = finish(h.prev, h.today, 78);
    expect(f.hero?.tone).toBe('up');
    expect(f.line).toBeNull();
  });

  it('a different box last time (bench last time, pull-ups only today): no line', () => {
    const f = finish([{ move: 'bench', sets: x3(20, 5) }], [{ move: 'pullup', sets: [[0, 20], [0, 20], [0, 20]] }], 78);
    expect(f.line).toBeNull();
  });

  it('a run (DISTANCE box): no line', () => {
    const f = finish([{ move: 'run', sets: [[0, 0]], metres: 5000 }], [{ move: 'run', sets: [[0, 0]], metres: 6000 }], 78);
    expect(f.line).toBeNull();
  });

  it('the picture line never says kg next to a REPS box', () => {
    for (const h of Object.values(HISTORY)) {
      const f = finish(h.prev, h.today, 78);
      const box = workoutShareInput(f.today).volumeLabel;
      if (box === 'REPS') expect(f.line ?? '').not.toMatch(/kg|lb/);
    }
    // and the plainest case must actually carry a reps line, so the loop above is not empty
    expect(finish(HISTORY['pull-ups only, 40 then 41 reps'].prev, HISTORY['pull-ups only, 40 then 41 reps'].today, 78).line).toMatch(/rep/);
  });

  it('the reps line fits the picture whole', () => {
    expect(completeLine('+1 rep more than previous')).toBe('Workout complete · +1 rep more than previous');
  });

  it('without picture totals kgHero gives no picture line (never a full-volume one)', () => {
    expect(hero({ kg: 3198, reps: 41 }, { kg: 3120, reps: 40, against: null })?.shareLine ?? null).toBeNull();
  });
});

// ---------------------------------------------------------------- 3. card and picture never contradict

describe('R-858: the picture line shows only when the finish card says "up"', () => {
  it('body weight 80 -> 78, bench +37.5 kg, pull-ups flat: card "About the same" (about 1 % lighter), no picture line', () => {
    const g = HISTORY['bench 60 -> 62.5 kg x 5 x 3, pull-ups flat at 40'];
    const f = finish(g.prev, g.today, 80, 78);
    // R-792 (owner's Q1 yes): a dip under 5 % reads "About the same as previous", no longer "Lighter".
    expect(f.hero?.tone).toBe('same');
    expect(f.hero?.line).toBe('About the same as previous');
    expect(f.line).toBeNull();
  });

  it('bench 60 -> 57.5 kg (bar kg down), pull-ups 40 -> 41 at 78 kg: card "+41 kg" (up), no picture line', () => {
    const f = finish(
      [{ move: 'bench', sets: x3(60, 5) }, { move: 'pullup', sets: [[0, 14], [0, 13], [0, 13]] }],
      [{ move: 'bench', sets: x3(57.5, 5) }, { move: 'pullup', sets: [[0, 14], [0, 14], [0, 13]] }],
      78,
    );
    expect(f.hero?.tone).toBe('up');
    expect(f.hero?.line).toBe('+41 kg more than previous');
    expect(f.line).toBeNull();
  });

  it('every example: a picture line only with a card "up"', () => {
    for (const h of Object.values(HISTORY)) {
      for (const bw of [60, 78, 95]) {
        const f = finish(h.prev, h.today, bw);
        if (f.line != null) expect(f.hero?.tone).toBe('up');
      }
    }
  });
});

// ---------------------------------------------------------------- 4. rows 2 and 3, and the one bar-kg function

describe('R-858 rows 2 and 3', () => {
  const PULL_KINDS: SessionSummaryData['kinds'] = { pullup: { logType: 'reps', loadMode: 'one', distUnit: 'km', catalogKey: null, bwShare: 1 } };

  it('row 2: a "Best set" record on a pull-up with no stored set stays off the picture', () => {
    const r = { kind: 'best_set' as const, exerciseId: 'pullup', info: { logType: 'reps' as const, loadMode: 'one' as const, distUnit: 'km' as const }, set: null };
    expect(recordFitsPicture(r, PULL_KINDS)).toBe(false);
  });

  it('row 2 neighbour: a "Best set" on a pull-up WITH its set still shows (it prints reps or added kg)', () => {
    const r = { kind: 'best_set' as const, exerciseId: 'pullup', info: { logType: 'reps' as const, loadMode: 'one' as const, distUnit: 'km' as const }, set: { weightKg: 0, reps: 14 } };
    expect(recordFitsPicture(r, PULL_KINDS)).toBe(true);
  });

  it('row 3: a month picture with no picture totals says WORKOUTS, never the full-volume kg', () => {
    const month = { volumeKg: 3120, workouts: 4 }; // a variable: the build may drop volumeKg from the parameter
    const [label, value] = liftedStat(month, undefined);
    expect(label).toBe('WORKOUTS');
    expect(value).toBe('4');
  });

  it('the one bar-kg function never counts body weight', () => {
    expect(barSetKg({ weightKg: 0, reps: 10, isWarmup: false }, { logType: 'reps', loadMode: 'one' })).toBe(0);
    expect(barSetKg({ weightKg: 10, reps: 8, isWarmup: false }, { logType: 'weighted', loadMode: 'one' })).toBe(80);
    expect(barSetKg({ weightKg: -20, reps: 8, isWarmup: false }, { logType: 'assisted', loadMode: 'one' })).toBe(0);
    expect(barSetKg({ weightKg: 20, reps: 10, isWarmup: false }, { logType: 'weight_reps', loadMode: 'both' })).toBe(400);
    expect(barSetKg({ weightKg: 60, reps: 5, isWarmup: true }, { logType: 'weight_reps', loadMode: 'one' })).toBe(0);
  });
});

// ---------------------------------------------------------------- 5. source scans (section 12)

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(name)) out.push(relative(SRC, p).replace(/\\/g, '/'));
  }
  return out;
}

const ALL = walk(SRC);

describe('R-858 source scans', () => {
  /** Files allowed to read full volume, each with its reason. */
  const FULL_VOLUME_OK: Record<string, string> = {
    'shop/mateProfile.ts': 'full volume only as an upper cap: Math.min(bar kg, total)',
    'shop/mateSync.ts': 'reads the totals that mateProfile uses as the cap',
    'shop/feed/feedOutbox.ts': 'reads the weeks of feedSync.ts: bar kg by sharedKg, in the field of the chart',
    'shop/feed/feedSync.ts': 'full volume only as an upper cap, by sharedKg of mateProfile (F153, the numbers of the own Profile)',
    'shop/feed/feedLook.ts': "reads none: it puts the bar kg of a post (feedKg) in the card's field of that name",
  };
  const outbound = ALL.filter(
    (f) => f.startsWith('tracker/share/') || f.startsWith('shop/') || /Share\.share|shareAsync|wa\.me|whatsapp/.test(read(f)),
  );

  it('(a) no outbound file reads full volume, except the allow list', () => {
    expect(outbound.length).toBeGreaterThan(20);
    const bad = outbound.filter((f) => !(f in FULL_VOLUME_OK) && /\btotalVolumeKg\b|\.volumeKg\b|getSessionTotalsBetween/.test(read(f)));
    expect(bad).toEqual([]);
  });

  it('(b) only volume.ts builds the bar-kg rule (no hand-made bwShare: 0 copies next to setVolumeKg)', () => {
    const OK = new Set(['tracker/engine/volume.ts', 'tracker/services/volumeService.ts']);
    const bad = ALL.filter((f) => !OK.has(f) && !f.startsWith('tracker/catalog/')).filter((f) => {
      const s = read(f);
      return /setVolumeKg\(/.test(s) && /bwShare: 0\b/.test(s);
    });
    expect(bad).toEqual([]);
  });

  it('(c) coachNote.ts builds the picture\'s totals with the bar-kg rule', () => {
    expect(read('tracker/services/coachNote.ts')).toMatch(/shareTotalsOf\(/);
  });
});
