/**
 * R-1164 (openspec watch-first-sets): the way of a set with no numbers on the phone, step by step:
 * phone app -> phone, native part -> watch -> back. The steps stand in `fixtures/first-set-path.json`
 * (design.md section 6); this file makes the steps of the phone app with the real code and compares
 * them, always as parsed JSON. The native part and the watch do the same with the same file
 * (FirstSetPathTest.kt in both).
 */
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

/** What the app handed to the native card: the arguments of showWorkoutCard. */
interface Posted {
  title: string;
  text: string;
  image: string | null;
  done: string | null;
  plan: string | null;
}
const posted: Posted[] = [];

vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async () => undefined,
  cancelRestEnd: async () => undefined,
}));
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
// As in restDone.test.ts, but on an Android phone: only there does restCard.ts load its native part.
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Platform: { OS: 'android' },
  };
  const stub: unknown = new Proxy(
    {},
    {
      has: () => true,
      get(_t, k) {
        if (k === 'default') return stub;
        if (k === '__esModule') return true;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (k in fixed) return fixed[k];
        return () => {
          throw new Error(`native ${String(k)} in a unit test`);
        };
      },
    },
  );
  return stub as Record<string, unknown>;
});

import type { UnitSystem } from '@/lib/units';
import { liveCardContent } from '@/tracker/services/liveCard';
import { livePlan, watchWithPlanRest, type LivePlan } from '@/tracker/services/livePlan';
import { showLiveWorkoutCard } from '@/tracker/services/restCard';
import { rowFill } from '@/tracker/services/restDoneRun';
import type { DraftExercise } from '@/tracker/store/activeWorkoutStore';

// restCard.ts loads its native part with require() inside a function, which vi.mock does not reach
// (as in test/plan/r899-apple-buy.test.ts). Answer that require with a stand-in, for this file only.
const native = {
  showWorkoutCard: (title: string, text: string, image: string | null, done: string | null, plan: string | null): boolean => {
    posted.push({ title, text, image, done, plan });
    return true;
  },
};
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'expo-modules-core') {
    return { requireOptionalNativeModule: (n: string) => (n === 'ForgeRest' ? native : null) };
  }
  return realLoad.call(this, request, ...rest);
};
afterAll(() => {
  loader._load = realLoad;
});

interface PathInput {
  startedAt: number;
  units: UnitSystem;
  trackRpe: boolean;
  defaultRestSec: number;
  exercises: DraftExercise[];
}
interface PathCard {
  title: string;
  text: string;
  image: string | null;
  /** The row as JSON text, as the native part gets it. */
  done: string;
}
interface PathFile {
  input: PathInput;
  phoneCard: PathCard;
  plan: LivePlan;
}
const PATH = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/first-set-path.json'), 'utf8')) as PathFile;

/** Post the live card as workoutPresence.ts does; what the native part got, with its JSON read. */
function postCard(input: PathInput): { card: { title: string; text: string; image: string | null; done: unknown }; plan: unknown } {
  const w = { startedAt: input.startedAt, exercises: input.exercises };
  const opts = { rpe: input.trackRpe };
  const card = liveCardContent(w, rowFill, input.units, opts);
  const plan = livePlan(w, rowFill, input.units, input.defaultRestSec, () => null, opts);
  const watch = watchWithPlanRest(card.watch ?? null, card.done?.setKey ?? null, plan);
  posted.length = 0;
  expect(showLiveWorkoutCard(card.title, card.text, null, card.done, card.label, plan ? JSON.stringify(plan) : null, null, watch)).toBe(true);
  expect(posted).toHaveLength(1);
  const p = posted[0];
  return { card: { title: p.title, text: p.text, image: p.image, done: JSON.parse(p.done ?? 'null') }, plan: JSON.parse(p.plan ?? 'null') };
}

/** Compare every step before the test fails, and print the real JSON of each one that differs. */
function expectSteps(steps: { name: string; got: unknown; want: unknown }[]): void {
  const differ = steps.filter((s) => !isDeepStrictEqual(s.got, s.want));
  for (const s of differ) console.log(`first-set-path.json, step "${s.name}": the real JSON is\n${JSON.stringify(s.got)}\nand the file says\n${JSON.stringify(s.want)}`);
  expect(differ.map((s) => s.name)).toEqual([]);
}

/** The row of a card or a step with another rest in its boxes. */
function withEntryRest<T extends { watch: LivePlan['steps'][number]['watch'] }>(row: T, rest: number): T {
  const w = row.watch;
  return { ...row, watch: w?.entry ? { ...w, entry: { ...w.entry, rest } } : w };
}

beforeEach(() => {
  posted.length = 0;
});

describe('R-1164: the way of a first-time set, phone app', () => {
  // The fault as it is today (task 1.2): the path file holds the right values, so the old ones are put
  // in here. Task 1.3 replaces them.
  it('phoneCard: today the plan stops at the first empty set, and the watch gets no rest', () => {
    const { card, plan } = postCard(PATH.input);
    const first = PATH.plan.steps[0];
    const oldStep: Record<string, unknown> = { ...withEntryRest(first, 0), rest: 0 };
    delete oldStep.from;
    const right = JSON.parse(PATH.phoneCard.done) as { watch: LivePlan['steps'][number]['watch'] };
    expect(right.watch?.entry?.rest).toBe(90);
    expectSteps([
      { name: 'phoneCard', got: card, want: { ...PATH.phoneCard, done: withEntryRest(right, 0) } },
      { name: 'plan', got: plan, want: { workout: PATH.plan.workout, steps: [oldStep] } },
    ]);
  });
});
