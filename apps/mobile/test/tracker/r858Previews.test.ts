/**
 * R-858 G5 pictures: the workout share picture and the month picture, BEFORE and AFTER the fix, drawn with resvg
 * and the app's own fonts from the exact scenes the phone draws (the same tool as previews.test.ts). Skipped in
 * normal runs; .github/workflows/share-previews.yml sets FORGEAI_PREVIEW_DIR and runs this file once on the
 * commit before the fix and once on the fix, so the same file makes both sides.
 *
 * Written to run on both sides: the functions the fix added (shareTotalsOf, kgHero's 7th argument) are reached
 * by name and are simply absent on the before side. Sample data, so every picture says so.
 */
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { setDisplayUnits } from '@/lib/units';
import type { SetMeta } from '@/tracker/db/trackerSets';
import { buildMonthReport, type ReportSession } from '@/tracker/engine/reports';
import { exerciseRecords, type RecordSession } from '@/tracker/engine/records';
import type { LogType } from '@/tracker/engine/logTypes';
import * as volumeMod from '@/tracker/engine/volume';
import type { SessionSummaryData } from '@/tracker/services/finishSummary';
import * as kgHeroMod from '@/tracker/services/kgHero';
import { workingReps, workingSets, type KgHero } from '@/tracker/services/kgHero';
import type { RecordEventRow } from '@/tracker/services/recordsService';
import { monthShareScene } from '@/tracker/share/reportCard';
import { sceneToSvg, type Scene } from '@/tracker/share/scene';
import { workoutShareScene } from '@/tracker/share/workoutCard';
import * as workoutInputMod from '@/tracker/share/workoutInput';
import type { Exercise } from '@/types/models';

vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/cloud/sync', () => ({ maybeSync: async () => undefined }));

const require = createRequire(import.meta.url);
const OUT = process.env.FORGEAI_PREVIEW_DIR;
const SIDE = process.env.R858_SIDE ?? 'after';

function ttfs(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...ttfs(p));
    else if (/_(400Regular|500Medium|600SemiBold|700Bold)\.ttf$/.test(n)) out.push(p);
  }
  return out;
}

const lines: string[] = [];

function save(name: string, scene: Scene, note: string): void {
  const { Resvg } = require('@resvg/resvg-js') as typeof import('@resvg/resvg-js');
  const fonts = join(__dirname, '..', '..', '..', '..', 'node_modules', '@expo-google-fonts');
  const fontFiles = ['manrope', 'sora', 'space-grotesk'].flatMap((f) => ttfs(join(fonts, f)));
  const sample: Scene = {
    ...scene,
    nodes: [...scene.nodes, { t: 'text', x: scene.width - 24, y: scene.height - 16, text: 'Sample data', font: 'bodyMedium', size: 20, fill: '#FFB020', anchor: 'end' }],
  };
  const png = new Resvg(sceneToSvg(sample), { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Manrope' } }).render().asPng();
  mkdirSync(OUT!, { recursive: true });
  writeFileSync(join(OUT!, `r858-${SIDE}-${name}.png`), png);
  lines.push(`${SIDE}\t${name}\t${note}`);
  writeFileSync(join(OUT!, `r858-${SIDE}-lines.tsv`), lines.join('\n') + '\n');
  expect(png.length).toBeGreaterThan(5000);
}

// ---------------------------------------------------------------- example workouts (as in r858OutboundBodyWeight)

interface ShareTotals {
  box: 'kg' | 'reps' | 'other';
  kg: number;
  reps: number;
}
type Move = 'bench' | 'row' | 'pullup' | 'dip';
const MOVES: Record<Move, { name: string; logType: LogType; bwShare: number; muscle: string }> = {
  bench: { name: 'Bench Press', logType: 'weight_reps', bwShare: 0, muscle: 'chest' },
  row: { name: 'Barbell Row', logType: 'weight_reps', bwShare: 0, muscle: 'upper_back' },
  pullup: { name: 'Pull-Up', logType: 'reps', bwShare: 1, muscle: 'lats' },
  dip: { name: 'Chest Dip', logType: 'reps', bwShare: 1, muscle: 'chest' },
};
type Group = { move: Move; sets: [number, number][] };

const PREV = { id: 'prev', dateISO: '2026-10-01', startedAt: new Date(2026, 9, 1, 18).getTime() };
const TODAY = { id: 'today', dateISO: '2026-10-06', startedAt: new Date(2026, 9, 6, 18).getTime() };
const BW = 78;

function ex(move: Move): Exercise {
  return { id: move, name: MOVES[move].name, aliases: [], muscleGroup: 'back', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 } as Exercise;
}

function workout(w: typeof PREV, title: string, groups: Group[], records: RecordEventRow[] = []): SessionSummaryData {
  const setMeta: Record<string, SetMeta> = {};
  const kinds: SessionSummaryData['kinds'] = {};
  let total = 0;
  let n = 0;
  const muscles = new Map<string, number>();
  const exercises = groups.map((g) => {
    const m = MOVES[g.move];
    kinds[g.move] = { logType: m.logType, loadMode: 'one', distUnit: 'km', catalogKey: null, bwShare: m.bwShare };
    muscles.set(m.muscle, (muscles.get(m.muscle) ?? 0) + g.sets.length);
    const sets = g.sets.map(([kg, reps], i) => {
      n += 1;
      const id = `${w.id}-set${n}`;
      setMeta[id] = { rpe: null, setType: 'normal', note: null, supersetGroup: null } as SetMeta;
      total += volumeMod.setVolumeKg({ weightKg: kg, reps, isWarmup: false }, { logType: m.logType, loadMode: 'one', bwShare: m.bwShare }, BW);
      return { id, sessionId: w.id, exerciseId: g.move, setNumber: i + 1, weightKg: kg, reps, isWarmup: false };
    });
    return { exercise: ex(g.move), sets, volumeKg: 0 };
  });
  return {
    session: { id: w.id, dateISO: w.dateISO, startedAt: w.startedAt, endedAt: w.startedAt + 3_000_000, dayType: 'pull', notes: null, source: 'manual', title, exercises, totalVolumeKg: total },
    durationSec: 3000,
    totalVolumeKg: total,
    workingSetCount: n,
    exerciseCount: exercises.length,
    prs: [],
    records,
    muscles: [...muscles].map(([muscle, sets]) => ({ muscle, sets })),
    setMeta,
    kinds,
    needsBodyweight: false,
  } as SessionSummaryData;
}

function computedRecords(prev: Group[], today: Group[]): RecordEventRow[] {
  const rows: RecordEventRow[] = [];
  for (const move of [...new Set(today.map((g) => g.move))]) {
    const m = MOVES[move];
    const sessions: RecordSession[] = [];
    const p = prev.find((g) => g.move === move);
    if (p) sessions.push({ sessionId: PREV.id, dateISO: PREV.dateISO, startedAt: PREV.startedAt, sets: p.sets.map(([weightKg, reps]) => ({ weightKg, reps, distanceM: null })) });
    const t = today.find((g) => g.move === move)!;
    sessions.push({ sessionId: TODAY.id, dateISO: TODAY.dateISO, startedAt: TODAY.startedAt, sets: t.sets.map(([weightKg, reps]) => ({ weightKg, reps, distanceM: null })) });
    const bw = [
      { dateISO: PREV.dateISO, weightKg: BW },
      { dateISO: TODAY.dateISO, weightKg: BW },
    ];
    const r = exerciseRecords(sessions, { logType: m.logType, loadMode: 'one', bwShare: m.bwShare, name: m.name }, bw);
    for (const e of r.events) {
      if (e.sessionId !== TODAY.id) continue;
      rows.push({ ...e, exerciseId: move, exerciseName: m.name, info: { logType: m.logType, loadMode: 'one', distUnit: 'km' } });
    }
  }
  return rows;
}

/** What the finish screen does (finish.tsx): kgHero's share line on the picture as `beatLast`. */
function picture(title: string, prevG: Group[], todayG: Group[]): { scene: Scene; line: string | null; card: string | null } {
  const prev = workout(PREV, title, prevG);
  const today = workout(TODAY, title, todayG, computedRecords(prevG, todayG));
  const sto = (workoutInputMod as unknown as Record<string, unknown>).shareTotalsOf as ((d: SessionSummaryData) => ShareTotals) | undefined;
  const share = sto ? { today: sto(today), last: sto(prev) } : undefined;
  const hero = (kgHeroMod.kgHero as unknown as (...a: unknown[]) => KgHero | null)(
    { kg: today.totalVolumeKg, reps: workingReps(today.session), sets: workingSets(today.session) },
    { kg: prev.totalVolumeKg, reps: workingReps(prev.session), sets: workingSets(prev.session), against: null },
    'metric',
    false,
    0,
    false,
    share,
  );
  const line = hero?.shareLine ?? null;
  const scene = workoutShareScene({ ...workoutInputMod.workoutShareInput(today), figure: 'male', ...(line ? { beatLast: line } : {}) });
  return { scene, line, card: hero?.line ?? null };
}

const x3 = (kg: number, reps: number): [number, number][] => [
  [kg, reps],
  [kg, reps],
  [kg, reps],
];
const PULLS_40: [number, number][] = [
  [0, 14],
  [0, 13],
  [0, 13],
];

describe.skipIf(!OUT)('R-858 pictures (set FORGEAI_PREVIEW_DIR)', () => {
  it('workout pictures at 78 kg body weight', () => {
    setDisplayUnits('metric');
    const cases: [string, string, Group[], Group[]][] = [
      [
        '1-weights-bench-row-up',
        'Push A',
        [{ move: 'bench', sets: x3(60, 5) }, { move: 'row', sets: x3(50, 8) }],
        [{ move: 'bench', sets: x3(62.5, 5) }, { move: 'row', sets: x3(52.5, 8) }],
      ],
      ['2-pullups-only-40-to-41', 'Pull-up day', [{ move: 'pullup', sets: PULLS_40 }], [{ move: 'pullup', sets: [[0, 14], [0, 14], [0, 13]] }]],
      ['3-dips-only-35-to-38', 'Dip day', [{ move: 'dip', sets: [[0, 12], [0, 12], [0, 11]] }], [{ move: 'dip', sets: x3(0, 12).map(([k], i) => [k, i === 0 ? 14 : 12] as [number, number]) }]],
      [
        '4-noline-bench-flat-pullups-up',
        'Pull A',
        [{ move: 'bench', sets: x3(60, 5) }, { move: 'pullup', sets: PULLS_40 }],
        [{ move: 'bench', sets: x3(60, 5) }, { move: 'pullup', sets: x3(0, 15) }],
      ],
      [
        '5-noline-bench-down-pullups-up',
        'Pull A',
        [{ move: 'bench', sets: x3(60, 5) }, { move: 'pullup', sets: PULLS_40 }],
        [{ move: 'bench', sets: x3(57.5, 5) }, { move: 'pullup', sets: x3(0, 15) }],
      ],
    ];
    for (const [name, title, prev, today] of cases) {
      const p = picture(title, prev, today);
      save(name, p.scene, `card: ${p.card ?? '(none)'} | picture line: ${p.line ?? '(none)'}`);
    }
  });

  it('month pictures: a month of pull-ups and dips, with and without the picture totals', () => {
    setDisplayUnits('metric');
    const days = ['02', '05', '07', '09', '12', '14', '16', '19', '21', '23', '26', '28'];
    const sessions: ReportSession[] = days.map((d) => ({
      sessionId: `s${d}`,
      dateISO: `2026-09-${d}`,
      durationSec: 2700,
      volumeKg: 40 * BW, // full volume: 40 pull-ups at 78 kg body weight
      sets: 6,
      exercises: [
        { exerciseId: 'pullup', name: 'Pull-Up', sets: 3 },
        { exerciseId: 'dip', name: 'Chest Dip', sets: 3 },
      ],
    }));
    const month = buildMonthReport({ month: '2026-09', complete: true, sessions, previous: [], records: [], muscles: [], bodyweight: [], from: '2026-09-01', to: '2026-09-30' });
    const counted = { ...month, picture: { kg: 0, reps: 40 * days.length, distanceM: 0 } };
    const bare = { ...month };
    delete (bare as { picture?: unknown }).picture;
    save('6-month-pullups-counted', monthShareScene(counted, 2), 'month with the picture totals the app passes');
    save('7-month-pullups-no-totals', monthShareScene(bare, 2), 'month when the picture totals are missing (fallback)');
  });
});
