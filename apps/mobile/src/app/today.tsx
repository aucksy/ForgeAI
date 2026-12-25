/**
 * v0.28.0 — see today's workout before starting it (owner, 8 Oct 2026: tapping the suggested
 * workout on Home "only offers Start, which starts the timer"). Every exercise of today's routine
 * with its Target (the easy one in an easy week), then Start. Nothing starts until Start. To
 * change the routine itself: "Change this routine" (its own screen, swap there for good; a swap
 * for today only is in the workout).
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';

import { Card, GhostButton, LoadError, PrimaryButton, Screen, Skeleton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { todayISO } from '@/lib/date';
import { goBack } from '@/lib/goBack';
import { START_FAILED, runGuarded } from '@/lib/guardedAction';
import { useLoad } from '@/lib/useLoad';
import { countWord } from '@/lib/words';
import { useMemberAccess } from '@/plan/memberPlanStore';
import { useSettings } from '@/store/settingsStore';
import { color, space, type } from '@/theme/tokens';

import { EasyWeekNote } from '@/tracker/components/EasyWeekNote';
import { ExerciseKgRow } from '@/tracker/components/ExerciseKgRow';
import type { ProgressionTarget } from '@/tracker/engine/progression';
import { getTodaysWorkoutWithTargets } from '@/tracker/services/coachTargets';
import { getPlanNow, planLine, type PlanNow } from '@/tracker/services/planState';
import { previousBoxFor, startPageLine } from '@/tracker/lib/kgTarget';
import { doneToday } from '@/tracker/lib/todayLink';
import { startMode, startShownWorkout } from '@/tracker/services/todayStart';
import { showActiveWorkout } from '@/tracker/services/workoutStart';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import type { TodaySummary } from '@/types/models';
import { BubbleRoom } from '@/components/BubbleRoom';
import { WholeWordsText } from '@/components/WholeWordsText';

interface Today {
  dayName: string;
  planDayId: string | null;
  headline: string;
  targets: ProgressionTarget[];
  /** Audit Phase 3: the one "Today" answer ("Done today: Push 1", "Next: Pull 1"). */
  today?: TodaySummary;
}

export default function TodayScreen() {
  const router = useRouter();
  const unitSystem = useSettings((s) => s.unitSystem);
  const hasPlus = useMemberAccess().all;
  const suggestNext = useTrackerPrefs((s) => s.suggestNext);
  // "Resume workout" only for a live workout — an edit of a past one is not "open" (as on Home).
  const resumes = useActiveWorkout(
    (s) => startMode({ active: s.active, editingSessionId: s.editingSessionId, pastLog: s.pastLog }) === 'resume',
  );
  const hydrate = useActiveWorkout((s) => s.hydrate);
  // RP-13: a failed read says "Couldn't load today's workout — Try again", never
  // "No workout planned for today".
  const todayLoad = useLoad<Today>(getTodaysWorkoutWithTargets, [], { onFocus: true });
  const today = todayLoad.data;
  const [plan, setPlan] = useState<PlanNow | null>(null);
  // RP-25: a ref guards double taps (state updates too late); the state only drives the spinner.
  const startGuard = useRef(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  // RP-03: left open past midnight, the page reads Today again when the phone is back.
  const shownDay = useRef(todayISO());
  const reload = todayLoad.reload;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && shownDay.current !== todayISO()) {
        shownDay.current = todayISO();
        void reload();
      }
    });
    return () => sub.remove();
  }, [reload]);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void hydrate().catch(() => undefined);
      getPlanNow()
        .then((p) => alive && setPlan(p))
        .catch(() => undefined);
      return () => {
        alive = false;
      };
    }, [hydrate]),
  );

  const onStart = async (): Promise<void> => {
    await runGuarded(
      startGuard,
      async () => {
        setStarting(true);
        setStartError(null);
        try {
          // RP-03: the routine this page shows, by id — never worked out again at the tap. The
          // same Start as Home's: a live workout resumes, an edit left open is asked about
          // ("Resume editing" / "Discard changes and start new"), never opened silently.
          await startShownWorkout(router, today?.planDayId ?? null, () => void showActiveWorkout(router));
        } finally {
          setStarting(false);
        }
        return 'left' as const;
      },
      () => setStartError(START_FAILED),
    );
  };

  const week = plan && !plan.easy ? planLine(plan) : null;
  const has = today != null && today.planDayId != null && today.targets.length > 0;
  const done = doneToday(today);
  // R-1154 (S12): with suggestions off the rows below show only sets and range, so the line says where the numbers are.
  const rowsLine = startPageLine(countWord(today?.targets.length ?? 0, 'exercise'), previousBoxFor(hasPlus, suggestNext));

  return (
    <Screen
      title="Up next"
      onBack={() => goBack(router)}
    >
      {todayLoad.state === 'error' ? (
        <LoadError what="your next workout" onRetry={todayLoad.retry} />
      ) : today == null ? (
        <View style={{ gap: space.md }}>
          <Skeleton width="60%" height={28} />
          <Skeleton width="100%" height={220} />
        </View>
      ) : !has ? (
        <View style={{ gap: space.lg }}>
          <View style={{ gap: space.xs }}>
            <WholeWordsText style={{ fontFamily: type.display, fontSize: type.size.h2, color: color.ink }}>
              {today.today?.title ?? 'Nothing planned'}
            </WholeWordsText>
            <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary }}>
              {today.today?.line ?? today.headline}
            </Text>
          </View>
          {today.today?.status === 'noPlan' || today.today?.status === 'emptyPlan' ? (
            <GhostButton
              label={today.today.status === 'noPlan' ? 'Pick a program or build one' : 'Open your routines'}
              icon="list"
              onPress={() => router.replace(today.today?.status === 'noPlan' ? '/programs' : '/workout')}
            />
          ) : null}
          <GhostButton label="Go to Workout" icon="dumbbell" onPress={() => router.dismissTo('/workout')} />
        </View>
      ) : (
        <View style={{ gap: space.lg }}>
          <View style={{ gap: space.xs }}>
            <WholeWordsText style={{ fontFamily: type.display, fontSize: type.size.h1, color: color.ink, letterSpacing: -0.5 }}>
              {today.dayName}
            </WholeWordsText>
            <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19 }}>
              {done
                ? `${today.today?.title ?? 'Done'}${today.today?.line ? ` · ${today.today.line}` : ''}. ${rowsLine}`
                : rowsLine}
            </Text>
            {week ? (
              <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>{week}</Text>
            ) : null}
          </View>
          {plan?.easy ? <EasyWeekNote until={plan.easyUntil} /> : null}
          <Card>
            {today.targets.map((t, i) => (
              // OWNER-INBOX #9: each exercise's kg to beat; tap for each set's weight × reps.
              <ExerciseKgRow key={`${t.exerciseId}-${i}`} target={t} index={i} units={unitSystem} />
            ))}
          </Card>
          <View style={{ gap: space.md }}>
            <PrimaryButton
              label={resumes ? 'Resume workout' : `Start ${today.dayName}`}
              icon="dumbbell"
              loading={starting}
              onPress={() => void onStart()}
              testID="today-start"
            />
            <InlineError message={startError} />
            <GhostButton label="Change this routine" icon="settings" onPress={() => router.push(`/routines/${today.planDayId}`)} />
          </View>
        </View>
      )}
      <BubbleRoom />
    </Screen>
  );
}
