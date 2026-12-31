# Verify: small-true-parts (R-1303)

A fresh checker who did not build it, 31 Dec 2026, on commit 15d2e737e (branch build/audit-phone-11). The code and the body of each named test were read.

**Count: 10 scenarios. 10 PASS, 0 NOT PROVEN, 0 failed (row 5 graded on 147a61fed, the other 9 on 4e0c0fa03).**

## Last rows graded on 147a61fed
A fresh checker who did not build it, 31 Dec 2026, on commit 147a61fed (branch check/build/audit-phone-11). Only the rows named here were graded: 5. All other rows keep their grade from 4e0c0fa03. Between 4e0c0fa03 and 147a61fed no source file of the app changed (git diff): only 3 test files and papers, so those grades still hold.
- **WEAR 52920322335** = wear-build.yml on 147a61fed. Its step "Watch unit tests + watch screens (rendered)" is green and runs `:forge-phone:testDebugUnitTest`, the module of GymWidgetTest.kt. The later steps of that run (building the apps) were still going when this was written.

## Graded again on 4e0c0fa03
A fresh checker who did not build it, 31 Dec 2026, on commit 4e0c0fa03 (same branch). Each open row was graded again, and each PASS row whose code or scenario text changed after 15d2e737e. **Rows that were not touched keep their old run numbers.**
- **UNIT 52910572019** = quick check on 4e0c0fa03, green: all unit tests of the member app. Each test file named with this number has a green mark in its log.
- **WEAR 52899861462** = wear-build.yml on 86bc045a4, green, with GymWidgetTest.kt (the real widget layout, drawn with Robolectric and tapped). No file of forge-phone changed between 86bc045a4 and 4e0c0fa03 (git diff).

## Where the older proof comes from (rows that were not graded again)
- **UNIT** = quick check run 52882822229 on 15d2e737e, green (all unit tests of the member app).
- **OWNER** = phone run 52861898698 (large text, large display) and **NORMAL** = phone run 52861970745, both on 67d728536. The app code of the two commits is the same (git diff on apps/mobile/src and apps/mobile/android is empty).
- "Drawn" = the test draws the real part of the app with made-up native parts (test/helpers/draw.ts). "Read" = seen in the code, not run.
- No phone part that was read for this file opens the text of a shared routine, the note with "Open Profile", the widget, or a list of plans with online pay.

**The rule for PASS:** a phone showed it, or a test ran the app's real code up to the text that the member gets. A test of a word alone, or a test that searches the source text, is not enough: it stays green when the page does not show the word.

Nothing FAILED. What is not proven is a missing test, not a fault that was seen. It is at the end.

## Every scenario

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 1 | the member chose a rep range in Settings | src/tracker/services/plansService.ts `sharedRoutinesOf`; routineShare.ts `shareRoutinesAsText` | sharedRanges.test.ts, "Rep range" on strength, muscle and higher: a real database and the real share; the message that goes to the phone's share list has the range of each exercise (UNIT 52882822229). Limit: the test takes the page's range from `rangeForRow`; read: the routine's page (routines/view) uses the same function. The page itself was not drawn beside the message | PASS |
| 2 | still works: "Match my goal", a timed hold, and the routine file | plansService.ts `sharedRoutinesOf`, `routineFileOf`; routineShare.ts | sharedRanges.test.ts: "Match my goal" sends 7–9 and 11–13, the routine's own ranges; the hold is "Plank — 2 sets"; the file keeps the routine's own ranges with goal, strength and higher (UNIT 52882822229). Limit: no second phone opened the file | PASS |
| 3 | the note after a member went straight into the gym | src/onboarding/components/StraightInNoteCard.tsx; src/app/edit-profile.tsx; src/lib/goBack.ts | The note says "You can change both in Profile." (straightInNoteCard.test.ts). test/onboarding/straightInNoteOpens.test.ts, on a real database: the tap on "Open Profile" asks for /edit-profile; the real page of that address is drawn, has the title "Your profile", the goal "Build muscle" and "New to lifting"; its Back goes to the page before (UNIT 52910572019). The note stands on the Workout tab, so that is the page before. Limit: the router is a stand-in; not seen on a phone | PASS |
| 4 | a member whose saved profile came back | src/onboarding/phoneSignInApi.ts `finishStraightIn`; straightInNote.ts | unitsAndGymComeBack.test.ts, the real sign-in and set-up with a stand-in server: "a saved profile that came back: no mark", "pounds on a new phone, WhatsApp number" (a mark left by a first try is taken away), and "still works: no saved profile, the app picked both: the mark is due". The card, drawn, shows the note with the mark "due" and nothing when it is done (straightInNoteCard.test.ts) (UNIT 52882822229) | PASS |
| 5 | the widget "Gym right now" has no fresh reading | modules/forge-phone/android/.../Widgets.kt `gym`; GymTap.kt | GymWidgetTest, the real layout, filled and tapped. A reading of 31 minutes: "Not known now" and "The Gym tab in MettleUp shows how busy it is now"; the button says "Check in" and its tap opens the scanner. No reading: "Not known yet" and "It shows here as soon as we know"; the button says "Check in" and its tap opens forgeai://scan, the scanner (test "no_reading_yet_says_so_and_opens_the_gym_tab_and_check_in_opens_the_camera") (WEAR 52920322335). Limits: not tapped on a real home screen; the log could not be read yet, so the proof is the green step that runs all tests of this module | PASS |
| 6 | a result appears on the page | src/components/settings/BackupCard.tsx; BootErrorScreen.tsx; WelcomePhone.tsx; phoneSignIn.ts `signInResultLine` | Drawn, with what the phone is told to say written down, drawnResultsSpoken.test.ts: a gym found, no gym found, a failed join (the reason only, not "We found you"), a second try; the history and the measurements with nothing to save; the Drive backup with nothing found, an error, and back; the start-up error page with a saved file and without (UNIT 52882822229). Each line one time. Limits: "found several" is proven only as a sentence (resultsSpoken.test.ts), and "Couldn't save your history" was not made; read: both go through the same line of code as the drawn ones. No real screen reader was heard | PASS |
| 7 | the calendar of the monthly report | src/tracker/components/MonthGrid.tsx | monthGrid.test.ts runs the real calendar and reads the labels of all 31 days: "5, trained", "6", "30, today", "30, today, trained" (UNIT 52882822229). Limit: no real screen reader was heard | PASS |
| 8 | a member who renews while the plan runs | src/shop/planRequest.ts `joiningFeeDone`; MembershipCard.tsx; PlanRequestPanel.tsx | Drawn from the plan card to the open list, with online pay: drawnRenewList.test.ts "a running plan of a month" and "the fee is behind her": "No joining fee." one time. The limit of 7 days: renewPay.test.ts, 7 days yes, 6 days no (UNIT 52882822229) | PASS |
| 9 | a person whose fee the app does not know | planRequest.ts `joiningFeeDone`, `isNoPlanYet`; PlanRequestPanel.tsx | Drawn: "a day pass", from the plan card to the open list: no "No joining fee."; and the list of a person with an unknown fee: no word about a joining fee, the plan can be picked, and the help line and "Send and pay" are as before (drawnRenewList.test.ts). A PT pack, a plan with PT sessions and an ended plan give "not known" to that same list (renewPay.test.ts) (UNIT 52882822229). Limit: these three were not drawn from the plan card | PASS |
| 10 | a first plan paid online | PlanRequestPanel.tsx (`noPlanYet`); planRequest.ts `isNoPlanYet` | Drawn: drawnRenewList.test.ts "a first plan": "The desk may add a joining fee." one time, "No joining fee." never, with "Send and pay" (UNIT 52882822229). That a person with no plan gets the "Choose a plan" list was seen on both phones at a desk gym, part uatr1014n, Passed (OWNER 52861898698, NORMAL 52861970745). Limit: no phone opened the list with online pay | PASS |

## What is still missing (0 rows)
Nothing. The limits stand in the rows.
