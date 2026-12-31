/**
 * The plan builder's answers and the plan it made (Phase 4). In memory only: shared by the
 * builder screen and its "leave out" picker; nothing is written until the member follows
 * the plan.
 */
import { create } from 'zustand';

import type { Goal, UserProfile } from '@/types/models';

import { splitForPlace } from '../lib/makePlan';
import { buildPlan, swapInPlan, type BuilderInput, type BuiltPlan } from '../plans/builder';
import { EASY_WEEKS_DEFAULT } from '../plans/easyWeek';
import type { SoreArea } from '../plans/fit';

export interface PlanBuilderState {
  input: BuilderInput;
  /**
   * R-1406: the answers come from "Make my plan", so the app picks the split (splitForPlace): a new place or a new
   * number of days picks it again, also after "Change my answers". Off once the member chose a split.
   */
  splitFollows: boolean;
  easyWeeks: boolean;
  /** The plan made from the answers, once "Build my plan" was tapped. */
  plan: BuiltPlan | null;
  /** Names of the exercises in `input.avoid`, for the chips. */
  avoidNames: Record<string, string>;
  /** R-1277: the catalogue keys of the exercises that the member hid. The plan leaves them out; they are no answer, so they are never in `input` (its chips, the saved answers). */
  hidden: readonly string[];
  /** RP-17: the answers come one step at a time (0 … BUILDER_STEPS - 1). */
  step: number;
  next: () => void;
  /**
   * RP-17: Back — from the plan to the last step (answers kept), from a step to the one before.
   * False on the first step (Back then leaves the builder).
   */
  goBack: () => boolean;
  start: (from: { goal: Goal | null; level: UserProfile['experience'] | null; hidden?: readonly string[]; splitFollows?: boolean }) => void;
  set: (patch: Partial<BuilderInput>) => void;
  toggleSore: (a: SoreArea) => void;
  toggleAvoid: (key: string, name: string) => void;
  setEasyWeeks: (v: boolean) => void;
  build: () => void;
  swap: (routineIndex: number, exerciseIndex: number, key: string) => void;
  clearPlan: () => void;
}

/** RP-17: goal and experience → days and split → equipment → sore spots → time and easy weeks. */
export const BUILDER_STEPS = 5;

export const DEFAULT_INPUT: BuilderInput = {
  goal: 'muscle',
  level: 'beginner',
  days: 3,
  split: 'auto',
  minutes: 60,
  equipment: 'gym',
  sore: [],
  avoid: [],
};

/** The answers with the hidden exercises left out too, for the plan's own rules. */
const withHidden = (s: Pick<PlanBuilderState, 'input' | 'hidden'>): BuilderInput =>
  s.hidden.length === 0 ? s.input : { ...s.input, avoid: [...s.input.avoid, ...s.hidden] };

export const usePlanBuilder = create<PlanBuilderState>()((set, get) => ({
  input: DEFAULT_INPUT,
  splitFollows: false,
  easyWeeks: EASY_WEEKS_DEFAULT,
  plan: null,
  avoidNames: {},
  hidden: [],
  step: 0,
  start: (from) =>
    set({
      input: { ...DEFAULT_INPUT, goal: from.goal ?? DEFAULT_INPUT.goal, level: from.level ?? DEFAULT_INPUT.level },
      splitFollows: from.splitFollows === true,
      easyWeeks: EASY_WEEKS_DEFAULT,
      plan: null,
      avoidNames: {},
      hidden: from.hidden ?? [],
      step: 0,
    }),
  next: () => set({ step: Math.min(BUILDER_STEPS - 1, get().step + 1) }),
  goBack: () => {
    if (get().plan) {
      set({ plan: null, step: BUILDER_STEPS - 1 });
      return true;
    }
    if (get().step > 0) {
      set({ step: get().step - 1 });
      return true;
    }
    return false;
  },
  set: (patch) => {
    const input = { ...get().input, ...patch };
    const splitFollows = get().splitFollows && patch.split === undefined;
    if (splitFollows && (patch.equipment !== undefined || patch.days !== undefined)) input.split = splitForPlace(input.equipment, input.days);
    set({ input, splitFollows });
  },
  toggleSore: (a) => {
    const sore = get().input.sore;
    set({ input: { ...get().input, sore: sore.includes(a) ? sore.filter((x) => x !== a) : [...sore, a] } });
  },
  toggleAvoid: (key, name) => {
    const { input, avoidNames } = get();
    const has = input.avoid.includes(key);
    const names = { ...avoidNames };
    if (has) delete names[key];
    else names[key] = name;
    set({ input: { ...input, avoid: has ? input.avoid.filter((k) => k !== key) : [...input.avoid, key] }, avoidNames: names });
  },
  setEasyWeeks: (easyWeeks) => set({ easyWeeks }),
  build: () => set({ plan: buildPlan(withHidden(get())) }),
  swap: (r, x, key) => {
    const plan = get().plan;
    if (plan) set({ plan: swapInPlan(plan, withHidden(get()), r, x, key) });
  },
  clearPlan: () => set({ plan: null }),
}));
