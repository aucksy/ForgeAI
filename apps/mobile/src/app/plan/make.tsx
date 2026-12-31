/**
 * Make my plan (F649, R-1406): the short way to a plan, from "We make your workout plan" on the Workout tab. One question
 * on the page at a time, one tap each (days a week, where; goal and experience first when nobody asked them), then the
 * finished plan with "Start workout 1" and "Save, start later". The rules and the words are in tracker/lib/makePlan.ts;
 * the answers and the plan live in the plan builder's store, so "Change my answers" opens the full plan maker with them.
 * Back goes one question back. Nothing is saved before one of the two buttons.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, Text, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { Card, GhostButton, Icon, PrimaryButton, Screen } from '@/components/ui';
import { tap } from '@/lib/haptics';
import { reportCaught } from '@/lib/reportCaught';
import { quietRetryLog, readWithRetry } from '@/lib/retryRead';
import { tell } from '@/lib/tell';
import { countWord } from '@/lib/words';
import { routineRoom } from '@/plan/routineLimit';
import { roomForRoutines, showIfRoutineLimit } from '@/plan/routineLimitPrompt';
import { accentTint } from '@/theme/tint';
import { color, radius, space, type } from '@/theme/tokens';

import { catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import { ExerciseThumb } from '@/tracker/components/ExerciseThumb';
import { Glyph } from '@/tracker/components/TrackerGlyph';
import {
  ANSWER_GUARD_MS,
  dayRows,
  GOAL_ROWS,
  LEVEL_ROWS,
  PLACE_ROWS,
  PLAN_GUARD_MS,
  planLineOf,
  planQuestions,
  questionCount,
  tooSoon,
  type PlanPlace,
  type PlanQuestion,
} from '@/tracker/lib/makePlan';
import type { BuiltExercise, BuiltPlan } from '@/tracker/plans/builder';
import { setsAndReps } from '@/tracker/plans/programs';
import { firstRoutineOf, keepAskedAnswers, MAKE_PLAN_START_FAILED, readMakePlanStart } from '@/tracker/services/makeMyPlan';
import { hiddenKeys, saveBuiltPlan } from '@/tracker/services/plansService';
import { startShownWorkout } from '@/tracker/services/todayStart';
import { forgetWorkoutFolders } from '@/tracker/services/workoutFolders';
import { askAboutOpenWorkout, showActiveWorkout } from '@/tracker/services/workoutStart';
import { useFolderOpen } from '@/tracker/store/folderOpenStore';
import { usePlanBuilder } from '@/tracker/store/planBuilderStore';
import { useSavedPlan } from '@/tracker/store/savedPlanStore';

const QUESTION: Record<PlanQuestion, string> = {
  goal: 'What is your goal?',
  level: 'How much experience do you have?',
  days: 'How many days a week?',
  place: 'Where do you train?',
};

/** One answer: a picture or a number, its words, and an arrow. */
function AnswerRow({ testID, label, spoken, hint, picture, selected, onPress }: { testID: string; label: string; spoken?: string; hint?: string; picture?: ReactNode; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={hint ? `${spoken ?? label}. ${hint}` : (spoken ?? label)}
      accessibilityState={{ selected }}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        // The chosen row's border is 1 dp thicker; its padding is 1 dp less, so nothing moves.
        paddingHorizontal: space.md - (selected ? 1 : 0),
        paddingVertical: space.sm - (selected ? 1 : 0),
        borderRadius: radius.lg,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? color.accent : color.border,
        backgroundColor: pressed ? color.surfaceRaised : color.surface,
      })}
    >
      {picture ? (
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: accentTint(0.1) }}>{picture}</View>
      ) : null}
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm }}>
        <Text style={{ flexGrow: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{label}</Text>
        {hint ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.accentBright }}>{hint}</Text> : null}
      </View>
      <Icon name="chevron-right" size={18} color={color.inkMuted} />
    </Pressable>
  );
}

/** A workout's exercises: picture, name, sets and reps. */
function ExerciseRows({ exercises }: { exercises: readonly BuiltExercise[] }) {
  return (
    <>
      {exercises.map((x) => {
        const e = catalogEntry(x.key);
        const hasReps = e ? e.type === 'weight_reps' || e.type === 'reps' || e.type === 'weighted' || e.type === 'assisted' : true;
        return (
          <View key={x.key} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <ExerciseThumb catalogKey={x.key} name={x.name} />
            <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{x.name}</Text>
            <Text style={{ fontFamily: type.mono, fontSize: type.size.sub, color: color.inkSecondary }}>
              {setsAndReps({ sets: x.sets, repMin: x.repMin, repMax: x.repMax, hasReps })}
            </Text>
          </View>
        );
      })}
    </>
  );
}

export default function MakePlanScreen() {
  const router = useRouter();
  const s = usePlanBuilder();
  const { input } = s;
  /** What the page starts from; null until the Profile and the free places are read. */
  const [from, setFrom] = useState<{ askGoal: boolean; room: number | null } | null>(null);
  const [step, setStep] = useState(0);
  /** The questions the member answered here: only their rows look chosen (the store starts with answers of its own). */
  const [answered, setAnswered] = useState<ReadonlySet<PlanQuestion>>(() => new Set());
  const [open, setOpen] = useState<readonly number[]>([]);
  const [busy, setBusy] = useState<'start' | 'later' | null>(null);
  /** The plan as it stands while the page leaves to the full plan maker. */
  const [frozen, setFrozen] = useState<BuiltPlan | null>(null);
  const saving = useRef(false);
  const answeredAt = useRef(0);
  /** When the finished plan came up: a second tap on the last answer lands on its buttons (PLAN_GUARD_MS). */
  const planShownAt = useRef(0);
  const planUp = s.plan != null;
  useEffect(() => {
    if (planUp) planShownAt.current = Date.now();
  }, [planUp]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      // Read as the tab reads it (tried again): the card said how many questions come, and the page keeps to it.
      const start = await readWithRetry(readMakePlanStart, { wanted: () => alive, onRetry: quietRetryLog('make-plan/start') }).catch((e: unknown) => {
        reportCaught('make-plan/start', e);
        return MAKE_PLAN_START_FAILED;
      });
      // R-1277: the exercises that the member hid stay out of this plan too.
      const [room, hidden] = await Promise.all([routineRoom(), hiddenKeys()]);
      if (!alive) return;
      usePlanBuilder.getState().start({ goal: start.goal, level: start.level, hidden, splitFollows: true });
      setFrom({ askGoal: start.askGoal, room });
    })();
    return () => {
      alive = false;
      // The page is gone: "Build a plan" never opens on this plan for a moment.
      usePlanBuilder.getState().clearPlan();
    };
  }, []);

  /** One question back. False on the first question: Back then leaves the page. */
  const stepBack = useCallback((): boolean => {
    if (saving.current) return true;
    if (from && usePlanBuilder.getState().plan) {
      usePlanBuilder.getState().clearPlan();
      return true;
    }
    if (step > 0) {
      setStep(step - 1);
      return true;
    }
    return false;
  }, [from, step]);
  const goBack = (): void => {
    if (!stepBack()) router.back();
  };

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', stepBack);
      return () => sub.remove();
    }, [stepBack]),
  );

  const plan = frozen ?? s.plan;

  if (!from) {
    return (
      <Screen key="wait" onBack={goBack}>
        <BubbleRoom />
      </Screen>
    );
  }
  const { askGoal, room } = from;

  // ---------------------------------------------------------------- the finished plan
  if (plan) {
    const openPlan = (): void => router.push('/plus');

    /** Both buttons: the limit, the asked answers, the plan (followed), then workout 1 or the Workout tab. */
    const onSave = async (how: 'start' | 'later'): Promise<void> => {
      if (saving.current || tooSoon(planShownAt.current, Date.now(), PLAN_GUARD_MS)) return;
      saving.current = true;
      setBusy(how);
      const stay = (): void => {
        saving.current = false;
        setBusy(null);
      };
      let folderId: string;
      try {
        // R-721: Basic keeps up to 4 routines of the member's own; nothing is written on "Not now".
        if (!(await roomForRoutines(plan.routines.length, openPlan, { file: plan.routines.length, what: 'plan' }))) return stay();
        if (askGoal) await keepAskedAnswers({ goal: input.goal, level: input.level }).catch((e: unknown) => reportCaught('make-plan/profile', e));
        folderId = await saveBuiltPlan(plan, input, { follow: true, easyWeeks: s.easyWeeks });
        useSavedPlan.getState().saved(folderId, true);
        forgetWorkoutFolders();
        useFolderOpen.getState().setOpen(folderId, true);
      } catch (e) {
        if (!showIfRoutineLimit(e, openPlan)) {
          reportCaught('make-plan/save', e);
          void tell('Could not save the plan', 'Please try again.');
        }
        return stay();
      }
      // Saved: the page stays busy until it is gone, so no second plan can be made. The start leaves with router.replace
      // too (showActiveWorkout), so this handler stands in scripts/ci/busy-reset-baseline.json.
      if (how === 'later') {
        router.dismissTo('/workout');
        return;
      }
      try {
        const first = await firstRoutineOf(folderId);
        // A workout can have opened after this page did (a widget, the watch): ask first, as the routine list does.
        if ((await askAboutOpenWorkout()) === 'resume') showActiveWorkout(router);
        else await startShownWorkout(router, first, () => void showActiveWorkout(router));
      } catch (e) {
        reportCaught('make-plan/start-workout', e);
        void tell('Couldn’t start the workout', 'You can start it from the Workout tab.');
        router.dismissTo('/workout');
      }
    };

    const onChange = (): void => {
      if (saving.current || tooSoon(planShownAt.current, Date.now(), PLAN_GUARD_MS)) return;
      setFrozen(s.plan);
      s.clearPlan();
      usePlanBuilder.setState({ step: 0 });
      router.replace({ pathname: '/plan/build', params: askGoal ? { answers: 'kept', asked: '1' } : { answers: 'kept' } });
    };

    const [first, ...others] = plan.routines;
    return (
      <Screen key="plan" title="Your plan is ready" subtitle={planLineOf(input.goal, input.days, input.equipment)} onBack={goBack}>
        <View style={{ gap: space.lg }}>
          <Card style={{ gap: space.md }}>
            <View style={{ gap: space.xs }}>
              <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
                {`Workout 1: ${first.name}`}
              </Text>
              <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>{countWord(first.exercises.length, 'exercise')}</Text>
            </View>
            <PrimaryButton label="Start workout 1" icon="dumbbell" onPress={() => void onSave('start')} loading={busy === 'start'} disabled={busy === 'later'} testID="make-plan-start" />
            <GhostButton label="Save, start later" onPress={() => void onSave('later')} loading={busy === 'later'} disabled={busy === 'start'} testID="make-plan-save-later" />
            <View>
              <ExerciseRows exercises={first.exercises} />
            </View>
          </Card>

          {others.map((r, i) => {
            const n = i + 2;
            const isOpen = open.includes(n);
            return (
              <Card key={r.name} style={{ paddingVertical: space.xs }}>
                <Pressable
                  onPress={() => {
                    tap();
                    setOpen((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]));
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  testID={`make-plan-workout-${n}`}
                  style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm, opacity: pressed ? 0.7 : 1 })}
                >
                  <Text style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{`Workout ${n}: ${r.name}`}</Text>
                  <View style={{ transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>
                    <Icon name="chevron-right" size={18} color={color.inkSecondary} />
                  </View>
                </Pressable>
                {isOpen ? <ExerciseRows exercises={r.exercises} /> : null}
              </Card>
            );
          })}

          {plan.notes.map((n) => (
            <Text key={n} style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 19, color: color.inkMuted }}>
              {n}
            </Text>
          ))}

          <Pressable
            onPress={onChange}
            disabled={busy != null}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy != null }}
            testID="make-plan-change"
            style={({ pressed }) => ({ minHeight: 48, alignItems: 'center', justifyContent: 'center', opacity: busy != null ? 0.45 : pressed ? 0.6 : 1 })}
          >
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accentBright }}>Change my answers</Text>
          </Pressable>
        </View>
        <BubbleRoom />
      </Screen>
    );
  }

  // ---------------------------------------------------------------- one question at a time
  const questions = planQuestions(askGoal);
  const question = questions[step];
  const isChosen = (value: string | number): boolean => {
    if (!answered.has(question)) return false;
    return value === { goal: input.goal, level: input.level, days: input.days, place: input.equipment }[question];
  };
  const answer = (save: () => void): void => {
    const now = Date.now();
    if (tooSoon(answeredAt.current, now, ANSWER_GUARD_MS)) return;
    answeredAt.current = now;
    tap();
    setAnswered(new Set([...answered, question]));
    save();
    if (step < questions.length - 1) setStep(step + 1);
  };
  const onPlace = (place: PlanPlace): void =>
    answer(() => {
      s.set({ equipment: place });
      s.build();
      // A new plan opens with only workout 1 unfolded.
      setOpen([]);
    });

  return (
    <Screen key={`question-${step}`} onBack={goBack}>
      <View style={{ gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          {questions.map((q, i) => (
            <View key={q} style={{ flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: i <= step ? color.accent : color.border }} />
          ))}
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>{questionCount(step, askGoal)}</Text>
        </View>
        <Text accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h2, color: color.ink }}>
          {QUESTION[question]}
        </Text>
        <View style={{ gap: space.sm }}>
          {question === 'goal'
            ? GOAL_ROWS.map((r) => (
                <AnswerRow key={r.id} testID={`make-plan-answer-${r.id}`} label={r.label} picture={<Icon name={r.icon} size={20} color={color.accent} />} selected={isChosen(r.id)} onPress={() => answer(() => s.set({ goal: r.id }))} />
              ))
            : null}
          {question === 'level'
            ? LEVEL_ROWS.map((r) => <AnswerRow key={r.id} testID={`make-plan-answer-${r.id}`} label={r.label} selected={isChosen(r.id)} onPress={() => answer(() => s.set({ level: r.id }))} />)
            : null}
          {question === 'days'
            ? dayRows(room).map((d) => (
                <AnswerRow
                  key={d}
                  testID={`make-plan-answer-${d}`}
                  label="days a week"
                  spoken={`${d} days a week`}
                  hint={d === 3 && input.level === 'beginner' ? 'Good for a start' : undefined}
                  picture={<Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.accentBright }}>{d}</Text>}
                  selected={isChosen(d)}
                  onPress={() => answer(() => s.set({ days: d }))}
                />
              ))
            : null}
          {question === 'place'
            ? PLACE_ROWS.map((r) => (
                <AnswerRow
                  key={r.id}
                  testID={`make-plan-answer-${r.id}`}
                  label={r.label}
                  picture={r.glyph ? <Glyph name={r.glyph} size={20} color={color.accent} /> : r.icon ? <Icon name={r.icon} size={20} color={color.accent} /> : undefined}
                  selected={isChosen(r.id)}
                  onPress={() => onPlace(r.id)}
                />
              ))
            : null}
        </View>
      </View>
      <BubbleRoom />
    </Screen>
  );
}
