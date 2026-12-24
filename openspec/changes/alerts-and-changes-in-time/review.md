# Critic review

A fresh goldfish-critic (extra high effort), 24 Dec 2026, by reading. 12 findings, all answered in the plan. The critic's own text is under the table.

| # | Part | Finding | Answer |
|---|---|---|---|
| 1 | 2 | the record sound stops on normal phones | YES. `ringerAllowsSound` and the rest store stay as they are. Only the record and the end of a plank ask the phone's real ringer (D12, 4.6). The test uses the real restCard.ts with a rest handed over and the ringer normal: the record plays; silent and vibrate: no sound |
| 2 | 1 | a tap brings back the wrong deleted plans | YES. At most one plan: the one with the highest version in the answer, and only when it changed (D5, 1.5, 4 scenarios). A plan deleted before the update has no print, so nobody can know whether it changed: it stays away, its print is written at the first read, and its next change can come back |
| 3 | 1 | flow 3.1 contradicts the design and passes by luck | YES. New step=4: "QA Plan" version 4 with other routines, and a new plan "QA Extra" whose place on the screen proves that the read is done. "QA Plan is not there" is read only after that; the tap then brings it back with the same label (D14, D15, 3.1) |
| 4 | 1 | an old pop-up from another gym counts as a tap | YES, in another place than the critic named. The tap keeps the gym that it named, and the sync compares it with the gym of the ANSWER, not with the gym link. So a cold start needs no link (D1, D2, D3, 1.3) |
| 5 | 2 | the app rings although the member chose "None" | YES. High importance is asked only on OPPO, OnePlus and realme (D9, 4.1). The spec says that "None" cannot be told apart there, and the Reminders page names the switch that stops the sound (D8, 3 scenarios) |
| 6 | 1 | a deleted plan still comes back on a new phone | YES, not repaired here: it is in "Not in this plan" (P3), the sentence in the proposal is corrected, and the scenario "a new phone (today)" says what happens |
| 7 | 1 | saving "kept" can undo a member's own setting | YES. The kept names are written inside the transaction of `saveImportedFolder` (D6, 1.6). Found on the way: today's call already does the same harm, because gymPlansSync.ts:125 hands the old settings back in and they win over the fresh ones (routineMerge.ts:305). It now hands in `fromGym` only |
| 8 | 1 | the "kept" line is silent for screen readers | YES. The line is in `folderA11y`, with a test, and flow 3.2 reads that label (D6, 1.6, 3.2) |
| 9 | 2 | decisions left to the builder | YES. PhoneCard: "all" and "kind" with their captions and buttons in a table (D8, 4.3). Flow 5.1: 4 flows with the adb commands between them, and it switches the workout reminders on first (D15, 5.1). r590GymRing.test.ts:178 is replaced, with the new line (4.1) |
| 10 | 2 | GymSettings.tsx is planned twice | YES. Named in "Border with other work" with the lines of each plan: part 2 lands after iphone-gym-alerts, or that plan rebases on part 2. Also named: pushPlan.ts, which part 1 now shares with it (one new function) |
| 11 | 2 | a gym message can cut off "Rest is over" on OPPO | YES. No gym sound within 2 seconds of a rest sound that the app plays; the longest one is 1.25 seconds (D9, 4.1). The neighbour row and its scenario are there |
| 12 | 1 | an older answer can overwrite a newer one | YES, for measurements and for diet plans, which have the same fault (D3, 1.3) |

The 3 false claims of the critic's list are corrected: auditC5RestBell stays green because the store is not touched (4.6), "None" (D9), "never comes back" (proposal).

Part 1 has 1.1 to 3.4 and lands alone: no file under android/ or modules/. Part 2 has 4.1 to 6.4.

## The critic's own text

I found no security fault in what I read. Everything below comes from reading code; I ran nothing. Short file names are resolved in the list at the end.

## Findings

**1. The record sound stops on normal phones (D12). Proven by code. Likely, for every Android member with a working rest alert.**
- `ringerAllowsSound()` does not read the phone's ringer. It calls `ringerMode()`, which answers "silent" whenever the native alert rings and a rest was handed to the card (restCard.ts:678-682).
- `handed` becomes true when a rest is handed over. Only skip or the end of the workout clears it, not a rest that ends naturally (restCard.ts:172, 342; restTimerStore.ts:122-140, 237-241).
- So from about the second set, a record on a ringing Pixel or Samsung makes no sound. The end of a plank also loses its bell (HoldTimerSheet.tsx:143).
- The 4.6 test passes by luck if it stubs `ringerMode` as "normal", as the existing tests do.
- Two tests go red. They replace `playWorkoutSound` and count its calls, so the check must stay in the store: auditC5RestBell.test.ts:25-28, 93-105 (4.6 says it stays green) and phase2RestTimer.test.ts:165-178.
- **Repair:** leave `ringerAllowsSound` and the store as they are. For the record and the plank only, check `phoneRingerMode()` (restCard.ts:664). Add a test with a rest handed over, the bell "native" and the ringer normal: the record plays.

**2. A tap brings back the wrong deleted plans (D5). Proven by code. Likely after the update.**
- The tap carries no plan: only kind, route, `noteId` and `gymId` (push.js:127). `noteId` is the note's own id (0168:59). `planTap` therefore applies to every deleted plan.
- Plans deleted before the update have no print, so one tap brings all of them back.
- "New workout plan from your gym" has the same kind (0073:129-134), so tapping a new plan's pop-up does it too.
- Later, a deleted plan A that changed without a tap returns when the member taps plan B's pop-up.
- This breaks the scenario "deleted and not changed" for updated phones. Task 1.5 passes only if its plan A has a print.
- **Repair:** after a tap, bring back at most one plan: the one with the highest `version` in the answer, if it is deleted and its print differs or is missing. `version` is the gym-wide counter (0024:150-159). Add two tests: two old deleted plans with no print and B changed (neither returns), and a "new plan" tap.

**3. Phone flow 3.1 contradicts the design, and one step passes by luck. Proven from the plan's own text.**
- The member deletes "QA Plan" at version 2. Steps 1 and 2 then send version 2 again. D5 keeps a plan away when its routines equal the deleted ones, so "tap the pop-up: it is visible" fails and the run goes red from a faulty test.
- "Do not tap: not visible" passes even with D5 broken. `postPushInFront` sets no mark, so the 10-minute window can stop any read.
- **Repair:** add step=4 (version 3, different routines) that also calls `gymSaidChanged(data, false)`. Assert "not visible" after that read.

**4. An old pop-up from another gym counts as a tap. Proven by code. Rare.**
- D1 ignores `gymId`, although the data has it (push.js:127). A member who changed gyms and taps the old gym's pop-up can bring back a deleted plan of the new gym.
- **Repair:** in D2, set the mark only when `gymId` is empty or equals the linked gym, as `onPushArrived` does (noticeAlertsRun.ts:405). Handle a cold start, when the link may not be read yet.

**5. The app rings although the member chose "None" (D9). Code proven; the phone behaviour is suspected.**
- `plan()` obeys "None" only while importance is at least the asked importance (AlertRing.kt:69). With HIGH asked, a member who also turned the banner off sits at DEFAULT, so the app rings against their choice.
- On OPPO the phone has already lowered the importance, so "None" can never be obeyed there. The scenario "the member chose no sound" is false on exactly these phones.
- **Repair:** ask HIGH only on OPPO, OnePlus and realme (by maker). Say in the spec that "None" cannot be told apart there, and that the app's own switch is the way to stop it.

**6. A deleted plan still comes back by itself on a new phone. Proven by code. Happens today.**
- The known list is deliberately not in the backup (backupCoverage.ts:128). After a restore, or on a second phone, a deleted plan counts as new and returns with no tap. The plan says "A plan never comes back by itself".
- **Repair:** put the known list in the backup, or move this to "Not in this plan" and correct the sentence. Either way, add a scenario.

**7. Saving "kept" can undo a member's own setting (D6). Proven by code. Rare.**
- `saveImportedFolder` re-reads the settings inside its transaction (routineMerge.ts:304-309). D6 then overwrites all settings with the older `before.settings`. If the member taps Follow during the sync, the start day is lost. The new sync under an open tab makes this more likely.
- **Repair:** write `keptIn` inside that transaction, or re-read the settings and change only `fromGym` in one queued job.

**8. The new "kept" line is silent for screen readers, and the iPhone flow may not find it.**
- The line sits inside a button with its own label (WorkoutRoutines.tsx:733). `folderA11y` contains only the name, count, open/shut and tag (workoutTab.ts:72-74). Silent for screen readers: proven. Flow 3.2 failing: suspected, because iOS treats such a button as one element.
- **Repair:** add the line to `folderA11y`, with a test. Let flow 3.2 match that label.

**9. Decisions left to the builder.**
- **PhoneCard:** it has one yes/no `blocked`, which feeds both the caption and the button (PhoneCard.tsx:481-502). D8 needs "all off" and "only this kind off" separately, and gives no caption for the second. Name both.
- **Flow 5.1:** it runs adb commands in the middle of a flow. Say how it is split and in what order.
- **Flow 5.1:** it never turns workout reminders on. If they are off, Settings says "Reminders off" and the step fails.
- **Task 4.1:** r590GymRing.test.ts:178 pins the exact old call `ringIfMuted(c, channelId)` and goes red. Say "replace this line".

**10. GymSettings.tsx is planned twice. Proven.**
- iphone-gym-alerts changes the "Notifications are off" hint and the ask in this file (its design.md:63-65, 182-187; tasks.md:22). D8 adds rows under the same hint. "Border with other work" does not mention it.
- **Repair:** name the file there, and say which plan lands first and that the second one rebases.

**11. A gym message can cut off "Rest is over" on OPPO. Proven by code. Rare.**
- Both app-made sounds share one player, and a new sound stops the old one (AlertRing.kt:171). D9 makes gym rings more common there.
- **Repair:** skip the gym ring while a rest sound plays. Add the missing "still works" row: a gym message during a rest with the screen off.

**12. An older answer can overwrite a newer one (measurements). Proven by code. Rare.**
- `syncGymMeasures` has no "already running" guard. Today the 10-minute window hides that; D3 opens it.
- **Repair:** save only when no newer read has started.

## Your questions with no fault found
- **Server calls:** one extra read per arrival and one per tap, plus at most one per 10 minutes on the Workout tab. For 1,000 members on one changed plan, that is up to about 2,000 extra reads. The sender is capped at about 45 outside calls per run (push.js:23-24), so they are spread out. I saw no limit in `member_gym_plans` (0024:170-222), but did not check whether a later migration changes it.
- **Double sound on a normal phone:** no. `hasSound` answers "channel-rings".
- **Do Not Disturb, silent, vibrate:** obeyed (AlertRing.kt:70-71). There is no separate night rule.
- **Updated phones:** they get the D9 repair, because it is read at each ring and changes no channel.
- **Undo covering a button:** no. The bar is in the page flow under the rest timer (active.tsx:1112-1152).
- **restDone.ts and restDoneRun.ts:** not touched.

## Claims checked and true
- The 10-minute windows (gymPlansSync.ts:91; gymBodySync.ts:33-38).
- The tap handler never asks for a fresh read (WorkoutPresenceHost.tsx:48-53).
- A deleted plan is skipped (gymPlanSteps.ts:44), and `keptEdits` is unused (gymPlansSync.ts:125).
- The gym row version rises on every save, so a print is the right idea.
- Pop-up ids `gym-notice-`, `trainer-reply-`, `gym-gym_reply-` and `gym-talk-reply-` are right.
- The only place in noticeAlertsRun.ts that clears a gym pop-up is line 407.
- `ringIfMuted` does not pass the asked importance (ForgeRestModule.kt:198).
- `remindersBlocked` reads "off" but not "silent" (reminders.ts:309-325).
- The rest bar checks only `notifications === false` (RestTimerBar.tsx:131), and `restAlertStatus` gives "off" for a blocked channel.
- The record sound has no silent-mode check, and Undo lasts 4 seconds (active.tsx:568).
- Edit marks are in the backup, so own changes survive a restore.

**False claims:**
- auditC5RestBell stays green (finding 1).
- "None" is still obeyed (finding 5).
- A plan never comes back by itself (finding 6).

## Not checked
- The D14 page's pattern file, run-device-qa.sh and qa_shards.py.
- `settingsLines.ts`.
- What OPPO really does to the gym channel. Only his phone can prove that.

## Verdict
**Build after repairs.** Findings 1, 2 and 3 must be fixed first. Part 1 needs 2, 3, 4, 6, 7, 8 and 12. Part 2 needs 1, 5, 9, 10 and 11. The review is complete, so no follow-up helper is needed.
