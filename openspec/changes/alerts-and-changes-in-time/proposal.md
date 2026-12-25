# alerts-and-changes-in-time: the member sees what the gym changed, and hears the alert (audit D-57, C-57, D-62, C-27, D-51, C-58)

**Split on 25 Dec 2026, by the order of the main manager:** part 2 (the alerts are heard, Undo stays longer) is not built and is now card R-1290, openspec/changes/alerts-are-heard. This plan now stands only for code that is on main. The split proves nothing.

## Mentor view

- Right problem: yes. Members train with the app each day since 23 Dec 2026. A pop-up that says "Tap to see it" and then shows the old plan makes the gym look wrong.
- Not all of it: the six families hold 32 findings. 17 are in this plan. 15 are left out, each with its reason in "Not in this plan". One of those is repaired already.
- Not worth doing now: making the watch buzz at the end of a plank, a warning for each phone maker's battery rules (the app cannot read them), and a louder kind for "plan ending" reminders (it would reset each member's own sound setting).
- Simpler way for a plan that the member deleted: no new card. The member taps "Your gym changed your workout plan", and that tap brings the changed plan back: at most one plan for each tap, the one that the gym changed most recently. On the same phone a deleted plan that did not change never comes back, because the member deleted it on purpose and trainers share one plan between many members. A new phone does not know what was deleted (see "Not in this plan").
- What we cannot repair: OPPO and OnePlus phones take the sound and the banner off most apps. The app can ring for a gym message itself. It cannot ring for a reminder that comes while the app is closed. So the app says so, and one tap opens the right phone setting.
- Cost: no money, no database change, no server change. A few lines of Android native code, in part 2 only, so the phone tests of the whole app run once, for part 2.
- My recommendation: build it, part 1 first. Part 1 (the app shows the change) goes into the main code alone.

## Owner summary

**Your words (23 Dec 2026):** your yes to "every fix for the audit list".

**My view:** do it now. It is about trust: the gym says something, and the app must show it and ring for it.

| # | Today | After |
|---|---|---|
| 1 | You tap "Your gym changed your workout plan". The old plan can show for up to 10 minutes | The new plan shows after one read of the gym (about 2 seconds) |
| 2 | The same for new measurements and a new diet plan | The same repair |
| 3 | The Workout tab is open and you come back to the app: it does not ask the gym | It asks, at most each 10 minutes |
| 4 | You deleted a gym plan, and the trainer changed it. The pop-up leads to nothing | A tap on the pop-up brings the changed plan back. A plan that did not change stays away |
| 5 | You changed an exercise in a gym plan, and the trainer sends a new version. Your exercise stays old, and nobody says so | Your change still stays. A line under the plan says "Your own changes in Push 1 are kept." |
| 6 | You read a gym message in the app, but its pop-up stays in the phone's list | The pop-up goes when you read it |
| 7 | OPPO, OnePlus and realme: a gym message can be silent | The app rings for it. The choice "None" in the phone's settings cannot stop it there; the switch "Messages from my gym" in MettleUp stops it, and the Reminders page says so |
| 8 | You switched one kind of alert off in the phone's settings. The app still says it is on | The Reminders page says it, and one tap opens the right setting |
| 9 | Settings says "Reminders on, 6:00 pm" while the phone blocks them | "Reminders on, but your phone blocks them" |
| 10 | Android: the record sound plays loud when the phone is on silent | It stays quiet, as the rest sound does |
| 11 | "Set removed, Undo" goes after 4 seconds in a workout | It stays 6 seconds, and longer with a screen reader |

| Who | Sees | Can do |
|---|---|---|
| Member in a gym, app closed or in the background | the pop-up, as now | tap it and see the new thing at once |
| Member in a gym, app open | the pop-up, and the open page reads the gym again | go on |
| Member in no gym | only 9, 10 and 11 | as now |
| Trainer and desk | no change in the admin app | as now |

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| The trainer changes a plan, measurements or a diet plan | the member | Workout tab, Body page, Diet plan page | the pop-up, as now | 5 seconds after the tap |
| The member reads a message | the gym | the "seen" number in the admin app | as now | as now |

**Questions for you:** none that stop the work. Three things wait for your yes; they are not in this plan. See "Needs the owner's yes".

## What changes

Member app, Android and iPhone: the Workout tab, the Body page, the Diet plan page, Messages, "Message your gym", the Reminders page, Settings, and the Undo bars. Android only: the ring for gym messages, the lines about one kind of alert (an iPhone has one switch for the whole app), and the record sound on silent (an iPhone already stays quiet).

Goes away for users: nothing.

No change: the admin app, HQ, the gym server, the database, the watches.

## The findings in this plan

Each one was opened in today's code (branch build/fresh-app at b065ac3e3). Paths are under apps/mobile/.

| Item | Finding | Who meets it in a normal week | Where in the code |
|---|---|---|---|
| A1 | C-57 lib-a-02, C-57 services-1-a-01, D-62 services-1-b-02 | each member whose trainer changes a plan, measurements or a diet plan while the app was used in the past 10 minutes | src/tracker/services/gymPlansSync.ts:91; src/tracker/services/gymBodySync.ts:33; src/tracker/components/WorkoutRoutines.tsx:427; src/app/measures/index.tsx:165; src/shop/DietPlanScreen.tsx:46; the tap handler src/tracker/components/WorkoutPresenceHost.tsx:49 never asks for a fresh read |
| A2 | D-62 lib-a-01, D-62 lib-b-01 (one cause) | a member who tidied the folder list | src/tracker/lib/gymPlanSteps.ts:44 |
| A3 | D-62 services-2-b-01 | a member who tapped "Update routine?" on a gym plan | src/tracker/services/gymPlansSync.ts, the call of saveImportedFolder: its answer keptEdits is not used |
| A4 | D-57 screens-1-b-02, D-57 screens-2-b-01 | each member who opens the app from its icon and not from the pop-up | src/shop/InboxScreen.tsx:47; src/shop/GymTalkScreen.tsx:139; the only place that clears a gym pop-up is src/shop/noticeAlertsRun.ts:407 |
| B1 | C-27 phone-native-1-01 | OPPO and OnePlus members, with each gym message | modules/forge-rest/android/src/main/java/com/forgeai/rest/ForgeRestModule.kt, ringIfMuted: it does not say that the kind was made at high importance; AlertRing.kt, plan: then "member-set-sound" |
| B2 | D-51 components-2-a-01, C-27 native-a-01, C-27 shop-1-a-01 | a member with one kind off; OPPO and OnePlus members with a workout reminder | src/components/settings/GymSettings.tsx, the two checks read notificationsGranted only; src/tracker/phone/reminders.ts:309 reads "off" but not "silent" |
| B3 | D-51 screens-2-a-01 | a member who said no to notifications | src/components/settings/settingsLines.ts:180 |
| B4 | D-51 tracker-components-2-a-01 (the "off" part) | a member who switched the rest alert off in the phone's settings | src/tracker/components/RestTimerBar.tsx, useAlertChecks: only a.notifications === false |
| B5 | C-27 tracker-services-2-a-01 | Android members with the phone on silent, at each record | src/tracker/services/tickFollowUp.ts:58; src/tracker/services/workoutSounds.ts:103 (no look at the phone's silent mode) |
| B6 | C-58 phone-screens-2-01, C-58 phone-components-2-02 | each member who removes a set by mistake; members with a screen reader | src/app/session/active.tsx:568 and 1119-1142; src/components/ui/undoClock.ts:8 |

## Not in this plan

| Finding | What it is | Reason |
|---|---|---|
| Critic finding 6 (P3) | on a new phone, or after a restore, a gym plan that the member deleted comes back with no tap | it happens today. The phone's list of known gym plans is not in the backup (src/backup/backupCoverage.ts:128). It needs a new phone and a deleted plan, and the member deletes the plan once more. The list in the backup is its own small change. The spec says what happens today |
| D-57 tracker-components-2-b-01 | a gym reply does not raise the red count | Repaired already (R-764, 1 Dec): noticeAlertsRun.ts:397-402 reads the count from the server at each reply. The triage of 23 Dec named the line but not the call. This plan adds the test that holds it |
| C-27 tracker-components-1-a-02 | the end of a plank does not buzz the watch | small; the watch lane owns it |
| D-57 components-2-b-03 | the MettleUp team's reply stays in the phone's list | rare: few members write to the team. Clearing it safely needs the reply's own number, which the phone's own pop-up does not have |
| D-57 screens-1-b-01 | the server marks a trainer's reply as seen too early | no screen shows this mark, so nobody meets it. It needs a database change |
| C-57 server-database-2-1-02 | a leaderboard send within 15 seconds of the one before is dropped | rare: the app must come to the front and the workout must be saved within 15 seconds. The next opening after 10 minutes repairs it. It needs a database change |
| C-27 phone-native-2-02 | a wrong hint when workout sounds are off | only with workout sounds off on a phone that removes the buzz |
| C-27 shop-2-a-03 | gym reminders make a sound but show no banner | Android does not let an app raise a kind that exists; a new kind resets the member's own sound setting |
| C-27 tracker-data-a-01 | a rest can end with no bell when the app was busy | only with all notifications off, and the rest alert is another lane's work now |
| C-27 server-ci-workflows-a-01 | the cloud tests use a plain Google phone | about our tests, not about a member. It goes to the test lane |
| C-58 panel-brand-shell-a-02 | a long note in the admin app goes after 3 seconds | the admin app, seldom used |
| D-51 cloud-backup-ai-a-02 | a restored backup does not ask for notifications | only on a new phone |
| D-51 native-a-04 | "Ring through Do Not Disturb" with alarms blocked too | rare setting |
| D-51 shop-2-a-01 | "Messages from my gym" off also stops answers to the member's own requests | the words of this switch change in the plan iphone-gym-alerts; the hint goes there |
| D-51 tracker-components-1-a-01 | battery rules of phone makers | the app cannot read them |
| D-51 watch-app-a-02 | the watch's own notifications are off | the watch lane owns it |
| D-51 tracker-components-2-a-01 (the "muted" part) | the rest sound was taken by the phone | the app rings for the rest itself there (R-590), so a warning would be wrong |
| More than the 32: the design R-803 also names routines that change place in a plan | a routine that the trainer swaps keeps the old one's link | past workouts keep their own names (activeWorkoutStore.ts:3235), so nothing is lost. Only "Previous" from the same routine can compare with another one. Its own change, after the owner's pick |

## Needs the owner's yes (not in the tasks)

1. **A card for a changed plan that the member deleted.** A member who does not tap the pop-up has no way to the changed plan. Option A: a card on the Workout tab, "Ravi changed Fat loss 4 days, which you removed", with "Get it" and "Not now". Option B: only the tap brings it back (this plan). My pick: B now; A when a gym asks for it.
2. **A button "Use Ravi's version".** The new line says that the member's own changes are kept. Option A: also a button that takes the trainer's exercises. Option B: only the line (this plan). My pick: B now. The member can delete the plan and tap the next pop-up.
3. **Tell the trainer.** The trainer does not see that a member kept a change or deleted the plan. Option A: a line on the member's page in the admin app; it needs a server change. Option B: leave it. My pick: B until a trainer asks.

## Border with other work

- `openspec/changes/iphone-gym-alerts` owns: the iPhone's address, Apple's question, the banner in the open app, the iPhone handler in src/tracker/services/workoutAlerts.ts (setupIphoneAlerts), the tap reader routeOf in the same file, and the words of the switch "Messages from my gym". This plan edits none of these.
- `src/components/settings/GymSettings.tsx` is in both plans. iphone-gym-alerts changes the ask of the switch "Messages from my gym" (line 126) and the read behind the hint "Notifications are off for MettleUp" (lines 114, 128 and 134); it is built on its own branch and not in the main code yet. Part 2 of this plan adds one row or one text under that hint (D8) and changes no line of the ask or the hint. Part 2 lands after iphone-gym-alerts; when that plan is still not in the main code, part 2 lands first and iphone-gym-alerts rebases on it. The one that lands second keeps both. Part 1 does not touch this file.
- `src/shop/pushPlan.ts` is in both plans too: iphone-gym-alerts changes `noteKindFromTap` for the iPhone; part 1 adds one new function at the end of the file and changes none.
- This plan works on an iPhone as soon as that plan is live: the tap comes through the same handler (WorkoutPresenceHost.tsx). Until then an iPhone gets no gym pop-up, and items 3, 5 and 11 work there from the first day.
- The rest alert's "Done" (restDone.ts, restDoneRun.ts) belongs to another lane and is not touched.
- The designs docs/designs/R-799.md, R-800.md and R-803.md (26 Nov to 2 Dec) covered families D-57, C-57 and D-62 and were never built. This plan takes their smallest parts and replaces them for these items.

## Root cause

- Found by our audit of 26 Nov 2026, not by the owner. No member report.
- Stage that missed it: the impact map of the server pop-ups (0073). It added "Tap to see it" and did not ask "what does the page behind the tap do in the first 10 minutes?".
- Why: no rule asked that a message and the page it opens are planned together. The alert part has the same cause: each alert was planned alone, and "what does the phone allow?" was asked only for the rest alert.
- Type: ALERT-AND-ITS-PAGE-PLANNED-APART, new row in the gap register (24 Dec 2026).
- Repair of the stage: the "Other side" table gets one more question for each pop-up: "tapped in the first minute, does the page show the new thing, and does the app know when the phone blocks this alert?". One line for the owner's yes, in the weekly review.
- Proof: with this question the 0073 plan has no answer for the 10-minute window, so the stage flags it.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | A changed gym plan merges in, and the member's own edits are kept | docs/overhaul/plans/gym-workout-plans.md (his inbox item 6, 18 Oct 2026) | The member's own changes stay, and the app says so |
| L2 | A gym plan is never followed by itself | the same plan | A changed plan that was deleted comes back after the tap |
| L3 | A gym message over an open workout makes no sound | R-501 | A gym message rings on a phone that takes the sound |
| L4 | "Words, colours, spacing, or one more button in a style we already have are not major. You decide those." | his message, 23 Dec 2026 | no preview round |
| L5 | The app asks for notifications only at the agreed moments, never at start | F450, 19 Dec 2026 | One kind of alert is off: no new question |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (the audit families D-57, C-57, D-62, C-27, D-51, C-58)
- Critic review: done 24 Dec 2026 by a fresh goldfish-critic: 12 findings, all answered in review.md
- Preview: no: words, one more line in a style we have, and behaviour with the same layout; his words of 23 Dec 2026 leave these to me
- No new design: no new screen, card or page; the new lines use the row and caption styles that these screens have today
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
