/**
 * F56 MettleUp Plus (R-461): the two one-time pop-ups of the free month, under the tabs. Around day 25 (its last 5
 * days): "Your free month has 5 days left" with what stays free; the first open after it: "Your free month has
 * ended". Each shows once per free month (memberPlan.duePopUp), never during a workout, and never while the
 * plan is switched off. Shared code: Android and iPhone.
 * R-801 (C-69): it opens on a main tab, after 4 seconds in a row with no other pop-up up (planNoticeTurn.ts).
 */
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';

import { askConfirm, useConfirmStore } from '@/components/ui';
import { useAppUpdate } from '@/lib/updateStore';
import { useWatchPopupUp } from '@/lib/watchPopupUp';
import { useVerifyPrompt } from '@/shop/verifyPrompt';
import { useGymTheme } from '@/theme/gymTheme';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';

import { duePopUp } from './memberPlan';
import { markSeen, memberAccessNow, useMemberAccess, useMemberPlan } from './memberPlanStore';
import { PLAN_NOTICE_WAIT_MS, planNoticeFree } from './planNoticeTurn';
import { CLOSE, TRIAL_ENDED_BODY, TRIAL_ENDED_TITLE, TRIAL_SOON_BODY, TRIAL_SOON_BUTTON, trialSoonTitle, SEE_PLUS } from './planWords';

export function PlanNotice(): null {
  const router = useRouter();
  const access = useMemberAccess();
  const plan = useMemberPlan();
  const hydrated = useMemberPlan.persist.hasHydrated();
  const asking = useRef(false);
  const free = planNoticeFree({
    onTabs: useSegments()[0] === '(tabs)',
    workoutOpen: useActiveWorkout((s) => s.active || !s.hydrated),
    welcomeOpening: useGymTheme((s) => Boolean(s.opening)),
    // With no `kind`, UpdatePrompt draws nothing, even when `popup` is true.
    phoneUpdateUp: useAppUpdate((s) => s.popup && s.kind != null),
    watchUpdateUp: useWatchPopupUp((s) => s.up),
    // `held`: the gym icon offer waits or is up; `gymName`: the verify pop-up waits or is up.
    gymPopupUp: useVerifyPrompt((s) => s.held || s.gymName != null),
    questionOpen: useConfirmStore((s) => s.request != null),
  });

  const due = hydrated ? duePopUp(access, plan) : null;
  const dueKey = due ? `${due.kind}:${due.lastDay}` : null;

  useEffect(() => {
    if (!dueKey || !free || asking.current) return undefined;
    const t = setTimeout(() => {
      // Worked out again: the day can have changed while it waited.
      const now = duePopUp(memberAccessNow(), useMemberPlan.getState());
      if (!now || asking.current) return;
      asking.current = true;
      // Marked as it opens: a pop-up closed by the app being killed is not shown again and again.
      markSeen(now.kind, now.lastDay);
      const q =
        now.kind === 'soon'
          ? askConfirm({ title: trialSoonTitle(now.daysLeft), body: TRIAL_SOON_BODY, confirmLabel: TRIAL_SOON_BUTTON, cancelLabel: CLOSE })
          : askConfirm({ title: TRIAL_ENDED_TITLE, body: TRIAL_ENDED_BODY, confirmLabel: SEE_PLUS, cancelLabel: CLOSE });
      void q
        .then((yes) => {
          if (yes) router.push('/plus');
        })
        .finally(() => {
          asking.current = false;
        });
    }, PLAN_NOTICE_WAIT_MS);
    return () => clearTimeout(t);
  }, [dueKey, free, router]);

  return null;
}
