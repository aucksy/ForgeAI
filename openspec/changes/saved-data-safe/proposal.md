# saved-data-safe: a member's data is never lost or changed with no word (F462, R-947 app part, audit C-46, C-67, D-87, D-68)

**Split on 25 Dec 2026, by the order of the main manager:** rows 4 to 7 of the table below (deletes, repairs, failed reads, own workouts only) are not built and are now card R-1289, openspec/changes/deletes-and-own-workouts. This plan now stands only for code that is on main. The split proves nothing.

## Owner summary

**Your words (23 Dec 2026):** "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md."

**My view:** do it now. Real members save workouts since 23 Dec. Each fault here is rare, but each one loses data or money with no word. All fixes are small and in one part of the app, so one test run proves them together.

| # | Today | After |
|---|---|---|
| 1 | MettleUp Plus paid on another phone can go away at app start, when the app cannot tell who is signed in (payments are off, so nobody is hurt yet) | Plus stays. The app asks again a minute later |
| 2 | A very long workout (about 500 sets) is not saved to the account, and Settings says all is saved | It is saved up to about 2,000 sets. Above that, Settings says so |
| 3 | Two phones, one with an old app: the old phone can remove new details (speed, incline, level) from the saved workout | A phone with this version or a later one never does. A phone with an older app does it until it updates |
| 4 | A delete that stops half-way keeps the workout but loses its records | All or nothing |
| 5 | A repair after an update that stops half-way can lose a lift's records | All or nothing, one lift at a time |
| 6 | One failed read can move imported workouts by hours, or import a workout twice | The app stops, changes nothing, and tries again |
| 7 | With the sample data loaded, "Save my history", the gym's report and "Ask your own AI" mix sample workouts with real ones | Only the member's own workouts |
| 8 | A workout that runs can be lost when the phone cannot read it at the app start (rare) | The app tries 3 times, and never writes over it |

**Words that change:** one new line in Settings, only for a workout that is too long to save. "Start over" also warns about such a workout. No new screen.

| Who | Sees | Can do |
|---|---|---|
| Member | the same screens; true words about what is saved | as now |
| Member with a too-long workout | "1 workout is too long to save to your account..." | save it as a spreadsheet |
| Gym desk that asks for a report | only the member's own workouts | as now |

**Questions for you:** none. One line for your yes list: the database step 0141 (bigger limit) goes live before or after this version; nothing breaks in between.

## Mentor view

- Right problem: yes. Data loss is the worst fault for a workout log.
- Simpler way: we do not build warning screens for a full phone here. Those need your design yes (R-947, T172).
- Not built: a sample-data label on the home screen widget. The app itself shows the sample as data too, with a "Demo data" strip. The widget is only redrawn at once when the sample goes away.
- Cost: no money. Risk: the copy to the account; so Full lane.

## What changes

Member app (Android, iPhone): the Plus answer when the sign-in is not known, the item limit of the online copy, what an older phone remembers after a bring-back, deletes and record repairs in one step, no guess after a failed read, sample workouts out of files and texts.

Goes away for users: nothing.

Out of scope: warning screens for a full phone and the 25 MB phone backup (R-947), clip storage, the watch parts of C-46 (Watch Apps), the switched-off coach, telling members that a repair moved a workout.

## Root cause

F462. What: at each app start the app logs "could not tell whether this phone has an account" and then answers "nobody is signed in". Stage that should have caught it: the build of R-633 and its fresh review (G5). The review had already found "an expired sign-in is could-not-tell, never nobody" and fixed that one line, but not the check before it and not the clear at the end. Why: wrong judgement; one case was fixed, not the family. Type: UNREAD-AS-EMPTY (gap register, 18 Dec 2026, a hook had the same type), so a repeat in app code. The same type is in D-87 (a failed read of a "done" mark = not done) and C-46. Fix of the stage: a lint in this change (tasks 6.1) refuses a caught read that answers "nothing" for a mark or a sign-in; today's hits are counted and may only go down. Proof: the lint names the old lines of plusServer.ts, importClockRepair.ts, linkFolderRepair.ts and importKeys.ts.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | "The Plus check waits until the phone's data is ready. If it still cannot tell whether the phone has an account, it keeps what it knew and asks again later, so a paying member never loses Plus at app start." | tracker F462 | Plus stays when the sign-in is not known |
| L2 | A server that is never reached never locks a paying member (A4); a record of another account does not count (A2) | R-633 | still works scenarios |
| L3 | The backup line names the internet only when the internet is the reason (R-942) | 9 Dec 2026 | still works scenario |
| L4 | MAX_PACKED_CHARS stays 32,768 until 0141 is live | 0141 file note | changed here, with the reason in design D2 |
| L5 | "Workouts on demo data are never sent" | Health Connect | Own workouts only |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (audit of 21 Nov 2026, and F462 found 20 Dec 2026)
- Critic review: done 23 Dec 2026 by a fresh goldfish-critic: 15 findings, all answered in review.md
- Preview: no: one line of words in Settings, all else is not visible
- No new design: one line in the same place as the present backup line
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
