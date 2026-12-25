# Fresh review of the plan (24 Dec 2026, 08:27 IST)

A fresh critic read the plan and the code. Nothing was run. The direction is right; 4 points must change before the build. Paths start in apps/mobile.

## Must fix
1. Task 4.5 adds a `useRef` and a `useState` to src/shop/PlanRequestPanel.tsx but does not say where; line 134 returns early while the answer loads. Hooks below that line break the card when the gym's answer arrives, and no test would see it (suspected). Change: both go directly under `payProblem` (line 77), before any return; name the ref `payTap` (`paying` is a local in `send`, line 193); task 6.2 also runs `u1014` and `ios-r1014`.
2. A guard already sticks: Repeat and Edit return `'left'` (src/tracker/lib/useWorkoutActions.ts:73,77,93,104), so `runGuarded` never releases (src/lib/guardedAction.ts:36), and the Profile feed menu stays mounted (src/app/(tabs)/profile.tsx:650). After one Repeat or Edit from Profile's menu, the next Repeat, Edit or Save as routine there does nothing until the app restarts. It is against design line 17 ("Safe today"). Change: when `show` is passed (a tab), wait 700 ms and return `undefined`; add the scenario "Repeat from Profile, come back, Save as routine works", with a phone check.
3. The source check of 4.1 stays red after a correct build: it wants `holdAtLeast(` in session/[id].tsx and FeedMenu.tsx, but 4.4(c) puts it only in useWorkoutActions.ts. Change: for those two files check that `SLIDE_MS` is passed to `onSaveRoutine` and that no `setTimeout` wraps it; the wrapper at src/app/session/[id].tsx:102 passes `waitMs` on.

## Should fix
4. Pay, then "Take back my request" (suspected, rare): Pay can wait 12 seconds (src/shop/memberPayApi.ts:17), Take back stays live and closes only payments that exist (deploy/panel/pay.js:1689-1700), so the payment page can open for a request that she took back. Change: `takeBack` goes through the same `payTap` guard; add the scenario.
5. "The next tap tries again at once" is not what gets built: neither the duplicate chain nor `startPay` offline rejects (PlanRequestPanel.tsx:175-178), so the 700 or 1000 ms hold applies. Change: `setAsking(null)` as soon as `startPayNow` answers; both scenarios say "after 1 second from the first tap".
6. Save as routine has the largest logic change and only a source check. Change: the folder tap in uat-rel-r454-a-history.yaml becomes a `doubleTapOn`, then one routine is there.

## Small
7. Design line 12 "The other way does not happen" is false, very rare: a slide can start a member's own workout exactly at midnight (src/tracker/services/sessionTiming.ts:55-56), and an edited length then ends on a whole second (activeWorkoutStore.ts:3625). Add to the known limits.
8. The routine page is not in the impact map: test/tracker/routineNew.test.ts:563 pins the order notes, name, copy inside `onDuplicateTo`. Name it in 4.4(b); keep the call text `duplicateRoutineTo(id, folderId)`.
9. The file picker of Import has no time cap: state it as an accepted limit.
10. The card's screen list leaves out Profile.

## Checked and right
The note rule is used in exactly two places; live and past starts never fall on a whole second; the backup carries the times and the source; no saved note is written; the sample in shareText.test.ts reads as an import; `shareOnce` is sound; leaving out saveDataFile.ts and ShareSheet.tsx is right; the unguarded taps are real; the pay guard cannot stick; the words of T3 match.

## Answers
Each point was checked in the code on 24 Dec 2026. None was refused; point 6 is done in another flow.

1. Right (PlanRequestPanel.tsx:134 returns before the handlers). Task 4.5 names the exact place and `payTap`; 4.1 checks the order; 6.2 runs u1014 and ios-r1014.
2. Right, and live in 0.86.0 (the tag has the same lines). New part 0: design D0, tasks 0.1 to 0.4, two scenarios, a red test first, a phone check. One more place with the same cause was found and is in it: src/app/session/pick.tsx:202.
3. Right. Task 4.1 checks `SLIDE_MS` and no `setTimeout` for the two files; 4.4(c) passes `waitMs` through the wrapper.
4. Right by reading (memberPayApi.ts:17; pay.js `renewCancel` reads only open payments). Design D3a, task 4.5, a new scenario; both buttons are greyed, so no tap is silent.
5. Right. "Opening…" ends with the answer; both scenarios say "more than 1 second after the first tap".
6. Right that it needs a phone proof. Not in uat-rel-r454-a-history.yaml: flow b starts on the routine page where flow a ends, so a look at the folder there breaks it. T6 is in uat-rel-r436-a-memory.yaml, step 8 (tasks 0.3 and 5.4).
7. Right (sessionTiming.ts:55, activeWorkoutStore.ts:3625). It is in the known limits, and the false sentence is gone.
8. Right. The impact map has the routine page, with a "still works" scenario; task 4.4(b) keeps the order and the call text.
9. Right. Stated as an accepted limit under design D3a.
10. Right. The card lists Profile, and Pick exercises for part 0.
