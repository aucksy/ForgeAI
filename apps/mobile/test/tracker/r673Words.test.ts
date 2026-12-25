/**
 * R-673 (29 Nov 2026), the two word changes the owner approved at ~20:56 IST (design docs/designs/R-673.md):
 *   7h: the finish screen says "Every target met." (green, no sleep / protein tip) on a lighter day when every
 *       target box of the workout was reached; every other lighter day stays as it was.
 *   7c: the opened target box says the plan once: the italic reason drops only the numbers its Suggested line
 *       already says; every other sentence stays word for word.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/tracker/services/workoutAlerts', () => ({ scheduleRestEnd: async () => undefined, cancelRestEnd: async () => undefined }));
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return { ...real, ringerMode: () => 'normal', dismissRestOver: () => undefined, postDoneNote: () => undefined };
});
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, tap: () => undefined, warn: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    AccessibilityInfo: { announceForAccessibility: () => undefined },
    Platform: { OS: 'test' },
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

import { computeProgressionTarget, rowTargetFill, type ProgSession, type ProgressionTarget } from '@/tracker/engine/progression';
import { reasonPlanOnce } from '@/tracker/lib/kgTarget';
import { kgHero, TARGETS_MET_LINE } from '@/tracker/services/kgHero';
import { exerciseTargetMet, holdTargetsMet, readTargetsMet, workoutTargetsMet } from '@/tracker/services/targetsMet';
import { fillForSet, type DraftExercise } from '@/tracker/store/activeWorkoutStore';
import type { Exercise } from '@/types/models';

const src = (p: string): string => readFileSync(join(__dirname, '..', '..', p), 'utf8');

describe('R-673 7h: the finish headline on a day every target was met', () => {
  const today = { kg: 1215, reps: 54 };
  const last = { kg: 1420, reps: 71, against: null };

  it('lighter than previous, every target met: "Every target met." in its own green tone, nothing to share', () => {
    const h = kgHero(today, last, 'metric', false, 0, true)!;
    expect(TARGETS_MET_LINE).toBe('Every target met.');
    expect(h.tone).toBe('met');
    expect(h.line).toBe('Every target met.');
    expect(h.lastLine).toBe('Previous: 1,420 kg');
    expect(h.shareLine).toBeNull();
  });

  it('regression: a lighter day with a target missed stays "Lighter than previous. Every workout counts."', () => {
    const h = kgHero(today, last, 'metric', false, 0, false)!;
    expect(h.tone).toBe('down');
    expect(h.line).toBe('Lighter than previous. Every workout counts.');
  });

  it('an easy week keeps its own line; a day above previous keeps "+... more than previous"', () => {
    expect(kgHero(today, last, 'metric', true, 0, true)!.line).toBe('Easy week: lighter on purpose.');
    const up = kgHero({ kg: 1500, reps: 60 }, last, 'metric', false, 0, true)!;
    expect(up.tone).toBe('up');
    expect(up.line).toBe('+80 kg more than previous');
  });

  it('the card draws "met" green; the sleep / protein line only ever follows a "down" day', () => {
    const card = src('src/tracker/components/KgHeroCard.tsx');
    expect(card).toContain("const good = hero.tone === 'up' || hero.tone === 'met';");
    // F438: inside the orange card the line is dark on orange; on its own card it stays green when good.
    expect(card).toContain('const lineColor = onEmber ? color.onEmber : good ? color.goodText : color.inkSecondary;');
    expect(src('src/tracker/components/ShortDayLine.tsx')).toContain("if (tone !== 'down' || easyWeek");
  });

  it('Finish works it out before the save and hands it to the summary by the saved id', () => {
    const active = src('src/app/session/active.tsx');
    expect(active).toContain('met = workoutTargetsMet(before.exercises, useTargets.getState().targets, before.easyWeek);');
    expect(active).toContain('holdTargetsMet(id, met);');
    expect(src('src/app/session/finish.tsx')).toContain('getSessionCoachNote(d, readTargetsMet(id))');
    holdTargetsMet('w1', true);
    expect(readTargetsMet('w1')).toBe(true);
    expect(readTargetsMet('w1')).toBe(true);
    holdTargetsMet('w1', false);
    expect(readTargetsMet('w1')).toBe(false);
    expect(readTargetsMet('never')).toBe(false);
  });

  describe('every target box reached (the box\'s own green rule)', () => {
    const bench = { id: 'bench', name: 'Bench Press', aliases: [], muscleGroup: 'chest', secondaryMuscles: [], equipment: 'barbell', isCompound: true, incrementKg: 2.5 } as unknown as Exercise;
    const prev = [8, 8, 8].map((reps) => ({ weightKg: 100, reps }));
    const history: ProgSession[] = [{ dateISO: '2026-11-25', sets: prev.map((s) => ({ ...s, rpe: null, setType: 'normal' as const })) }];
    const t: ProgressionTarget = computeProgressionTarget({ exercise: bench, target: { targetSets: 3, repRangeMin: 5, repRangeMax: 8 }, history, todayISO: '2026-11-29' });
    const fresh = (key: string): DraftExercise =>
      ({
        key,
        exerciseId: 'bench',
        name: 'Bench Press',
        muscleGroup: 'chest',
        equipment: 'barbell',
        previousSets: prev,
        prevTyped: true,
        sets: ['r1', 'r2', 'r3'].map((k) => ({ key: k, weightKg: null, reps: null, isWarmup: false, done: false })),
      }) as unknown as DraftExercise;
    /** Tick each set at what its row hints, less `short` reps on the last one. */
    const logged = (key: string, short = 0): DraftExercise => {
      let ex = fresh(key);
      const fill = rowTargetFill(t);
      ex.sets.forEach((s, i) => {
        const f = fillForSet(ex, s.key, fill)!;
        const reps = i === ex.sets.length - 1 ? f.reps - short : f.reps;
        ex = { ...ex, sets: ex.sets.map((x) => (x.key === s.key ? { ...x, weightKg: f.weightKg, reps, done: true } : x)) };
      });
      return ex;
    };

    it('every set as hinted: met; the last set 3 reps short: not met', () => {
      expect(exerciseTargetMet(logged('c1'), t)).toBe(true);
      expect(exerciseTargetMet(logged('c1', 3), t)).toBe(false);
      expect(exerciseTargetMet(fresh('c1'), t)).toBe(false);
      expect(exerciseTargetMet(fresh('c1'), null)).toBeNull();
    });

    it('the workout: every box green -> true; one box missed or never started -> false; no box at all -> false', () => {
      const targets = new Map([
        ['c1', t],
        ['c2', t],
      ]);
      expect(workoutTargetsMet([logged('c1'), logged('c2')], targets)).toBe(true);
      expect(workoutTargetsMet([logged('c1'), logged('c2', 3)], targets)).toBe(false);
      expect(workoutTargetsMet([logged('c1'), fresh('c2')], targets)).toBe(false);
      expect(workoutTargetsMet([logged('c1'), logged('c3')], targets)).toBe(true);
      expect(workoutTargetsMet([logged('c3')], targets)).toBe(false);
      expect(workoutTargetsMet([logged('c1'), logged('c2')], targets, true)).toBe(false);
    });
  });
});

describe('R-673 7c: the opened box says the plan once', () => {
  it('the owner\'s picture: the reason loses "Move up to 22.5 kg: 15, 13, 11, 15." and keeps every other sentence', () => {
    const reason = 'All sets reached 15. Move up to 22.5 kg: 15, 13, 11, 15. The weight is heavier, so each set aims for fewer reps. Your range is 10-15, so no set aims past 15.';
    expect(reasonPlanOnce(reason, [15, 13, 11, 15])).toBe(
      'All sets reached 15. The weight is heavier, so each set aims for fewer reps. Your range is 10-15, so no set aims past 15.',
    );
  });

  it('a kept sentence that ends in the goals keeps its words, without the list', () => {
    expect(reasonPlanOnce('22.5 kg is the nearest dumbbell to your previous 10 kg. The weight is heavier, so each set aims for fewer reps: 12, 10, 9.', [12, 10, 9])).toBe(
      '22.5 kg is the nearest dumbbell to your previous 10 kg. The weight is heavier, so each set aims for fewer reps.',
    );
    expect(reasonPlanOnce('Your range is 8-12, so a lighter weight: 50 kg × 12, 10.', [12, 10])).toBe('Your range is 8-12, so a lighter weight: 50 kg.');
  });

  it('nothing to repeat: the reason is unchanged (one goal, no goals, other numbers)', () => {
    const r = 'You did under 8 reps in 2 workouts in a row, so the weight goes down. Add reps at this weight until you reach 10.';
    expect(reasonPlanOnce(r, [10])).toBe(r);
    expect(reasonPlanOnce(r, null)).toBe(r);
    expect(reasonPlanOnce(r, [9, 9, 8])).toBe(r);
  });

  it('the heavier-weight line once: the box\'s own heavier line stays, the reason\'s heavier sentence goes', () => {
    const box = ['The weight is heavier. It is normal to do fewer reps at a heavier weight.'];
    const reason = 'All sets reached 15. Move up to 22.5 kg: 15, 13, 11, 15. The weight is heavier, so each set aims for fewer reps. Your range is 10-15, so no set aims past 15.';
    expect(reasonPlanOnce(reason, [15, 13, 11, 15], box)).toBe('All sets reached 15. Your range is 10-15, so no set aims past 15.');
    // The nearest-dumbbell line (owner: kept) stays; only its heavier sentence, said in the box, goes.
    expect(reasonPlanOnce('22.5 kg is the nearest dumbbell to your previous 10 kg. The weight is heavier, so each set aims for fewer reps: 12, 10, 9.', [12, 10, 9], box)).toBe(
      '22.5 kg is the nearest dumbbell to your previous 10 kg.',
    );
    // No heavier line in the box (another reason shown there): the reason keeps its heavier sentence.
    expect(reasonPlanOnce(reason, [15, 13, 11, 15], ['Set 2 fell short, so it aims again.'])).toContain('The weight is heavier, so each set aims for fewer reps.');
  });

  // R-707 (owner O-09, O-12): the card no longer tells the plan at all (no Suggested line, no italic reason); the
  // rows show it. The engine reason (coach chat) is untouched.
  it('the card shows neither the engine reason nor a trimmed copy of it', () => {
    const card = src('src/tracker/components/ExerciseLogCard.tsx');
    expect(card).not.toContain('{reasonShown}');
    expect(card).not.toContain('{target.reason}');
  });
});
