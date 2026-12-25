# Design: one-pop-up-at-a-time
All paths are under `apps/mobile/`. Line numbers: build/train-3, bcf2aba97. That branch changes none of these files.

## 1. The causes, in the code
- `src/plan/PlanNotice.tsx:25` asks only "read in, and no workout". Line 28 opens at once on any page, because the tabs stay mounted under every page. Line 32 marks it as seen in the same moment.
- `src/shop/GymIconOffer.tsx:71-90` and `:115-138` never look at the workout or the page.

## 2. New file `src/plan/planNoticeTurn.ts` (pure, whole file)
```ts
/**
 * R-801 (C-69): when the free month's pop-up may open: on a main tab, with nothing else up at that moment. PURE.
 * It is not always the last one. The watch update's pop-up also starts at 4 seconds; it then waits for the answer
 * here. A phone update that is found later still opens on top, and this pop-up is there again after "Later".
 */
export const PLAN_NOTICE_WAIT_MS = 4000;

export interface PlanNoticeMoment {
  onTabs: boolean;
  workoutOpen: boolean;
  welcomeOpening: boolean;
  phoneUpdateUp: boolean;
  watchUpdateUp: boolean;
  gymPopupUp: boolean;
  questionOpen: boolean;
}

export function planNoticeFree(m: PlanNoticeMoment): boolean {
  return m.onTabs && !m.workoutOpen && !m.welcomeOpening && !m.phoneUpdateUp && !m.watchUpdateUp && !m.gymPopupUp && !m.questionOpen;
}
```

## 3. New file `src/lib/watchPopupUp.ts` (whole file) and one effect
```ts
import { create } from 'zustand';

/** R-801: the watch update's pop-up is on the screen (components/WatchUpdatePrompt.tsx says so). */
export const useWatchPopupUp = create<{ up: boolean }>(() => ({ up: false }));
```
`src/components/WatchUpdatePrompt.tsx`: add `import { useWatchPopupUp } from '@/lib/watchPopupUp';` after the `useAppUpdate` import. Directly after the line `const visible = !closed && onTabs && ...` add:
```ts
  useEffect(() => {
    useWatchPopupUp.setState({ up: visible });
    return () => useWatchPopupUp.setState({ up: false });
  }, [visible]);
```
It stands before `if (!found || !phoneVersion) return null;`, so the order of the hooks never changes.

## 4. `src/plan/PlanNotice.tsx` (whole file)
```ts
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
```

## 5. `src/shop/GymIconOffer.tsx`
Imports: `import { useSegments } from 'expo-router';` and `import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';`. After `const opening = ...`:
```ts
  const workout = useActiveWorkout((s) => s.active || !s.hydrated);
  const onTabs = useSegments()[0] === '(tabs)';
  /** R-801: never in a workout and never on its summary. */
  const quiet = onTabs && !workout;
```
- Look effect (`:71`): after `const seen = await linkSeenAt(linkCode);` add the line `if (!live || !quiet) return;`. The "first seen" time is saved first, exactly as today. Dependencies: `[linkCode, workoutsDone, toFront, quiet]`.
- Timer effect (`:115`): `if (!queued || opening || !quiet) return undefined;`. Dependencies: `[queued, opening, quiet]`.
An offer that is on the screen already is not touched.

## 6. Not changed, with the reason
- `src/components/UpdatePrompt.tsx`: the update can still open over an open question, as today (a slow line at the start, P4). The question is there again after "Later". The smallest safe form is 10 lines:
```ts
  const questionOpen = useConfirmStore((s) => s.request != null);
  const may = popup && !workout && onTabs;
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (!may) setUp(false);
    if (!may || up || questionOpen) return undefined;
    const t = setTimeout(() => setUp(true), sheetWaitNow());
    return () => clearTimeout(t);
  }, [may, up, questionOpen]);
  const visible = may && up;
```
  A form without the wait is 4 lines, but then the question closes and the update opens in one frame, and Android can lose the update (`src/components/ui/ConfirmSheet.tsx`, the comment above `ConfirmHost`). Too much for a P4. Do not build it.
- `src/components/WatchUpdatePrompt.tsx:247` `phoneUpdateWaits: phoneKind != null || phonePopup` stays: phone first (R-438). Showing it earlier would put a newer watch app beside an older phone app, and "MettleUp on your watch now matches your phone." would be false.
- `src/components/ui/confirmStore.ts` stays: a new question answers an open one with "No", the safe answer.
- A sheet that the member opened on a tab (a menu, for example): the free month can open on top of it, 4 seconds into use. The app only knows when such a sheet closes (`src/components/ui/Sheet.tsx:60`). Accepted: after "Close" the sheet is there again.

## 7. Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| Phone update pop-up, orange update line, "New in this version" card | Every member with an update waiting | still works: the app update comes first | `qa/uat-rel-r336-update.yaml` |
| `src/components/WatchUpdatePrompt.tsx`, watch update pop-up | Members with a Wear OS watch | still works: the watch update | `test/tracker/watchUpdateCard.test.ts`, `test/tracker/r723WatchNews.test.ts` |
| `src/shop/GymIconOffer.tsx`, gym icon offer | the first workout on the phone; straight after a join (the notification question and the verify pop-up come after it) | still works: the first workout on the phone; still works: straight after a join | `test/shop/gymIconOffer.test.ts`, `test/shop/r1103NotifyAsk.test.ts`, `qa/uat-lab-1b-icon.yaml` |
| The pinned gym icon | Settings, "Gym logo on my home screen" | still works: the gym logo from Settings | `qa/uat-rel-t74-gym-icon.yaml` |
| `src/plan/PlanNotice.tsx`, the free month's pop-up | "See your plan", which opens the plan page | still works: "See your plan", which opens the plan page | `qa/uat-rel-r461-plus.yaml` |
| The words "Your free month has ended" | none: only phone tests read them | none: no journey, only tests; the pop-up comes 4 seconds later there | `uat-rel-r702-limit`, `uat-rel-r721-routines`, `uat-rel-f438b-routine` wait for the words before they go on |

## Who sees what
| Who | Before | After |
|---|---|---|
| Member in the free month, day 26 or later, an app update waits | Two pop-ups at once | The update first; 4 seconds after "Later" the free month |
| Member who just finished a workout | The notice on the summary | The notice on the next main tab |
| Gym member, first workout finished on the watch | The icon offer can open in the next workout | After that workout, on a main tab |
| Gym member with a plan, new member, iPhone | Nothing | Nothing |

## Other side
| Side | What it sees | How it is told |
|---|---|---|
| Gym panel (owner, staff, trainer) | none: nothing is sent and nothing changes | none |
| HQ and the website | none: no server call, no stored data | none |

No pop-up can wait for ever: the free month waits for the others, the watch waits for the phone update and a question, and the gym icon waits only for the workout and the page. Nobody waits for the free month before it is open.

## 8. Unit test, new file `test/plan/planNoticeTurn.test.ts` (whole file)
```ts
/** R-801 (C-69): the free month's pop-up waits for its turn. The pure rule, then source reads (no React render here). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { PLAN_NOTICE_WAIT_MS, planNoticeFree, type PlanNoticeMoment } from '@/plan/planNoticeTurn';

const read = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

const QUIET: PlanNoticeMoment = {
  onTabs: true,
  workoutOpen: false,
  welcomeOpening: false,
  phoneUpdateUp: false,
  watchUpdateUp: false,
  gymPopupUp: false,
  questionOpen: false,
};

describe('planNoticeFree', () => {
  it('opens on a main tab with nothing else up', () => {
    expect(planNoticeFree(QUIET)).toBe(true);
  });
  it.each<[string, Partial<PlanNoticeMoment>]>([
    ['not on a main tab (a join page, the summary)', { onTabs: false }],
    ['a workout is open', { workoutOpen: true }],
    ['the gym welcome plays', { welcomeOpening: true }],
    ['the phone update is up', { phoneUpdateUp: true }],
    ['the watch update is up', { watchUpdateUp: true }],
    ['a gym pop-up waits or is up', { gymPopupUp: true }],
    ['a question is open', { questionOpen: true }],
  ])('waits: %s', (_name, wrong) => {
    expect(planNoticeFree({ ...QUIET, ...wrong })).toBe(false);
  });
});

describe('[source-text check] the wiring', () => {
  const notice = read('plan/PlanNotice.tsx');
  it('waits 4 seconds, works the day out again, and marks it as seen only then', () => {
    expect(PLAN_NOTICE_WAIT_MS).toBe(4000);
    expect(notice).toContain('planNoticeFree({');
    expect(notice).toContain('}, PLAN_NOTICE_WAIT_MS);');
    const timer = notice.indexOf('setTimeout(');
    const again = notice.indexOf('duePopUp(memberAccessNow(), useMemberPlan.getState())');
    const seen = notice.indexOf('markSeen(now.kind, now.lastDay)');
    expect(timer).toBeGreaterThan(-1);
    expect(again).toBeGreaterThan(timer);
    expect(seen).toBeGreaterThan(again);
  });
  it('a phone update that draws nothing does not hold it', () => {
    expect(notice).toContain('useAppUpdate((s) => s.popup && s.kind != null)');
  });
  it('the watch pop-up says when it is up', () => {
    expect(read('components/WatchUpdatePrompt.tsx')).toContain('useWatchPopupUp.setState({ up: visible })');
  });
});
```

## 9. Phone test, new file `qa/uat-rel-r801-one-popup.yaml` (whole file)
```yaml
# Part UAT, R-801 (audit C-69): the free month's pop-up waits for its turn. Starts from the demo (gate-demo).
#  PASS 1: an update is up and day 26 comes: only the update shows; the app is closed; on the next start the
#          free month's pop-up comes (the old code had marked it as seen, so it never came).
#  PASS 2: the same with "Later": the free month's pop-up comes after it, with no restart.
#  PASS 3: the free month ends during a workout: nothing in the workout or on its summary; after Done it comes.
# Links: qa-update?behind=N (made-up update; one version is not shown twice within 24 hours, so 5 and then 6)
# and qa-plan (made-up day). Pictures rel-r801-*.png. Runs with only=u461.
appId: com.mettleup.app
---
# ---------------------------------------------------------------- PASS 1: update up, app closed, next start
- runFlow: sub-back-to-tabs.yaml
- tapOn:
    text: "^Workout$"
    index: 0
- openLink: "mettleup://qa-update?behind=5"
- extendedWaitUntil:
    visible: "A new MettleUp is here"
    timeout: 30000
    optional: true
- runFlow:
    file: sub-see.yaml
    env:
      FIND: 'A new MettleUp is here'
- openLink: "mettleup://qa-plan?reset=1&day=26&today=2026-12-01"
- extendedWaitUntil:
    visible: "^Your free month has 5 days left$"
    timeout: 8000
    optional: true
- assertNotVisible: "^Your free month has 5 days left$"
- runFlow:
    file: sub-see.yaml
    env:
      FIND: 'A new MettleUp is here'
- takeScreenshot: rel-r801-01-update-only
- stopApp
- launchApp
# in-view: a pop-up sheet over the page, it does not scroll
- extendedWaitUntil:
    visible: "^Your free month has 5 days left$"
    timeout: 60000
- takeScreenshot: rel-r801-02-next-start
# The backdrop and the x are also called "Close": tap the button under "See your plan" (as uat-rel-r461-plus.yaml).
- tapOn:
    text: "^Close$"
    below:
      text: "^See your plan$"
- extendedWaitUntil:
    notVisible: "^Your free month has 5 days left$"
    timeout: 10000
# ---------------------------------------------------------------- PASS 2: "Later", then the free month
- openLink: "mettleup://qa-update?behind=6"
- extendedWaitUntil:
    visible: "A new MettleUp is here"
    timeout: 30000
    optional: true
- runFlow:
    file: sub-see.yaml
    env:
      FIND: 'A new MettleUp is here'
- openLink: "mettleup://qa-plan?reset=1&day=26&today=2026-12-01"
- extendedWaitUntil:
    visible: "^Your free month has 5 days left$"
    timeout: 8000
    optional: true
- assertNotVisible: "^Your free month has 5 days left$"
- tapOn: "^Later$"
# in-view: a pop-up sheet over the page, it does not scroll
- extendedWaitUntil:
    visible: "^Your free month has 5 days left$"
    timeout: 30000
- takeScreenshot: rel-r801-03-after-later
- tapOn:
    text: "^Close$"
    below:
      text: "^See your plan$"
- extendedWaitUntil:
    notVisible: "^Your free month has 5 days left$"
    timeout: 10000
- openLink: "mettleup://qa-update?behind=0"
# ---------------------------------------------------------------- PASS 3: the free month ends during a workout
- runFlow: sub-back-to-tabs.yaml
- runFlow:
    file: sub-uat-r358-start.yaml
    env:
      COUNTING: "keep"
- openLink: "mettleup://qa-plan?reset=1&day=31"
- extendedWaitUntil:
    visible: "^Your free month has ended$"
    timeout: 8000
    optional: true
- assertNotVisible: "^Your free month has ended$"
- runFlow:
    file: sub-type.yaml
    env:
      FIELD: "Dumbbell Preacher Curl set 1 weight, .*"
      VALUE: " 10"
- runFlow:
    file: sub-type.yaml
    env:
      FIELD: "Dumbbell Preacher Curl set 1 reps.*"
      VALUE: " 10"
- runFlow:
    file: sub-uat-tick.yaml
    env:
      WHO: "Dumbbell Preacher Curl set 1"
- runFlow: sub-uat-r358-finish.yaml
- extendedWaitUntil:
    visible: "^Your free month has ended$"
    timeout: 8000
    optional: true
- assertNotVisible: "^Your free month has ended$"
- runFlow:
    file: sub-see.yaml
    env:
      FIND: 'Workout complete'
- takeScreenshot: rel-r801-04-summary-clean
- runFlow:
    file: sub-find.yaml
    env:
      FIND: "^Done$"
- tapOn: "^Done$"
# in-view: a pop-up sheet over the page, it does not scroll
- extendedWaitUntil:
    visible: "^Your free month has ended$"
    timeout: 30000
- takeScreenshot: rel-r801-05-after-summary
- tapOn:
    text: "^Close$"
    below:
      text: "^See your plan$"
- extendedWaitUntil:
    notVisible: "^Your free month has ended$"
    timeout: 10000
- openLink: "mettleup://qa-plan?reset=1"
```
Read in the files: `sub-uat-r358-start.yaml` needs `COUNTING`, runs `sub-workout-fresh.yaml` and `sub-start-blank.yaml` itself, and ends with set 1 on the screen. `sub-uat-r358-finish.yaml` skips the rest, runs `sub-finish.yaml` and ends on "Workout complete"; it needs a rest that runs, so nothing may stand between the tick and it.

## 10. Phone test G1: lines added to `qa/uat-lab-1b-icon.yaml`
Directly after `- runFlow: sub-uat-r358-finish.yaml` and before the `scrollUntilVisible` of "^Done$":
```yaml
# R-801 (G1): the app goes away and comes back on the summary (it looks for the offer then): no offer here.
- pressKey: Home
- waitForAnimationToEnd:
    timeout: 3000
- launchApp:
    stopApp: false
- extendedWaitUntil:
    visible: "^Put ${BGYM} on your home screen$"
    timeout: 8000
    optional: true
- assertNotVisible: "^Put ${BGYM} on your home screen$"
- runFlow:
    file: sub-see.yaml
    env:
      FIND: 'Workout complete'
- takeScreenshot: rel-1b-5-00-summary-no-offer
```
The lines that follow (Done, then the offer within 30 seconds) prove the other half. The old file has no such step.

## 11. What the old code shows
| Test | Old code | Is it a proof? |
|---|---|---|
| Unit test (8) | red: `planNoticeTurn` does not exist | yes |
| Phone, pass 1 | the pop-up opened behind or over the update and was marked as seen (`PlanNotice.tsx:32`). Red at the first `assertNotVisible`, or at the latest at the wait after the new start | yes, at the wait after the new start |
| Phone, pass 2 | the pop-up lies behind the update and shows after "Later": can be green | no, it only shows that "Later" still works |
| Phone, pass 3 | the pop-up opens the moment the workout ends: red inside `sub-uat-r358-finish.yaml` or at the `assertNotVisible` after it | yes |
| Phone, G1 | the offer opens on the summary half a second after the app comes back: red at the new `assertNotVisible` | yes |

## 12. After the code review (25 Dec 2026)
A fresh reviewer read the built code: nothing blocks, six points. Sections 2, 3, 4 and 8 above show the first build; the code of now differs in these points.
1. **The app goes away while the 4 seconds run.** Android keeps the timer and fires it at the return, before the page of a gym's QR or of a notification is there. So `planNoticeTurn.ts` has `openAfterQuiet(front, open)`: the wait ends when the app leaves the front and starts from zero when it is back. `PlanNotice.tsx` calls it with React Native's `AppState`. Four unit tests with a made-up clock.
2. **Very short visits.** "5 days left" can be missed by a member who never stays 4 seconds on a main tab. Left as it is: "has ended" stays due until it is seen.
3. **The watch update right after a question closes.** Two pop-ups that change in one frame can lose the new one on Android, and then `up` would hold the free month's pop-up for as long as the app runs. `WatchUpdatePrompt.tsx` now waits for the closing sheet (`sheetWaitNow()`), as `ConfirmHost` and `RestoreChoiceHost` do.
4. **Watch lock test, steps P2 and P3.** A workout is open there, so the pop-up cannot come; the 12 seconds of waiting are gone. P4 keeps its look.
5. **Phone part u673.** It moves the clock 29 days on, so "Your free month ends today" was due. It now sets day 2 of the free month after the clock move, and day 1 at the end, as part u576 does.
6. **"Ends today" open past midnight.** "Has ended" then comes at the next tab change or app start. Left as it is.
