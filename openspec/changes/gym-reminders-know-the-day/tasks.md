# Tasks: gym-reminders-know-the-day

Read design.md first. Build after 0.88.0 is on main. Nothing heavy on the laptop: one small test file at a time.

## 1. Member app
- [ ] 1.1 `apps/mobile/test/shop/autoReminders.test.ts`: with a fixed `now`, one case for each of these scenarios, by its exact title: "The gym is closed on Sunday", "A special day is closed", "No opening hours", "Closed for a week", "The plan or the offer ends first", "Other reminders on a closed day", "In the pause", "One pause runs, another is booked", "A reminder that was due before the pause", "After the pause", "Back after a long break", "Renewed with no gap", "Never visited", "still works: plan ends, fee due, birthday, welcome and offer reward". Five cases for `keepPauses`: no answer, no key, null, a new pause, an ended pause after a visit. One table of all `AUTO_CASES` with "needs an open gym" yes or no; a case with no row is red. Proof: test red on the code before 1.2 for the closed day, the pause, the new plan and the end of the offer.
- [ ] 1.2 `apps/mobile/src/shop/autoReminders.ts`: design D1 (`closedOn`, `NEEDS_OPEN_GYM`, `latest`), D2 (`pauses`, `inPause`, `keepPauses`) and D3. The note at the top gets one line for each rule. Proof: test of 1.1 green, and test `apps/mobile/test/r893.feeDue.test.ts` green.
- [ ] 1.3 `apps/mobile/test/shop/planRequest.test.ts` and `apps/mobile/src/shop/planRequest.ts`: the key `pause` of design D2: a pause, null, no key, and a broken value (= no key). Proof: test red before the change, green after it.
- [ ] 1.4 `apps/mobile/test/shop/gymTimings.test.ts` and `apps/mobile/src/shop/gymTimingsSync.ts`: two asks at the same time give one call and the same hours ("The hours arrive together with the reminders"); after `forgetGymHours` the next ask calls again. Proof: test red before the change, green after it.
- [ ] 1.5 `apps/mobile/test/shop/gymReminders.test.ts`: `apiGymTimings` and `apiPlanRequests` come into its fake of `gymApi`. Cases: `miss_you` on: both are asked and the pause is kept; both reminders off: neither is asked, `pauses` is empty (negative test); a second read in 60 minutes asks no request; "After \"Got it\"" (empty `requests`, `pause` set); "A pause that waits or was refused" (a pending and a declined request, `pause` null); "The gym takes the pause back"; "The read fails" (`ok: false`, and an error); the member leaves while the gym answers: nothing is kept; "Nothing comes two times" (an old history entry `away:<last visit>`). Proof: test red before 1.6.
- [ ] 1.6 `apps/mobile/src/shop/gymReminders.ts`: design D1 and D2 in `askGym`, `readKeptAnswer` and `scheduleNow`. Proof: test of 1.5 green, and test `apps/mobile/test/shop/gymRemindersErase.test.ts` green.

## 2. Phone proof
- [ ] 2.1 `apps/mobile/qa/uat_gym.py`: three commands for the made-up gym: `miss-you U <days>` (`owner_save_auto_reminders`, only `miss_you` on), `closed U <date>` (`owner_save_gym_timings`: each day of the week open all day, one closed special day), `visited U "<full name>" <date>` (`crm_push`, one record of kind 'visit' with `memberId` and `visitedOn`). Each prints `CHECK OK <command>`. Proof: phone flow part `u1344`, the three CHECK lines in its log.
- [ ] 2.2 `apps/mobile/qa/run-device-qa.sh`: a new part `u1344`, alone: the same seed and `setup` as `part_u763`; before the join `visited` 20 days ago, `miss-you` 14, and `closed` on the first morning that is still ahead (today before 9:30, else tomorrow); then the join with a new flow `apps/mobile/qa/uat-rel-r1344-join.yaml` that only calls `sub-join-gym.yaml` with `CODE` and `NAME: "Uma Desk"` (no check-in); then the app's log line "gym reminders set" must name `miss_you@` with the day after the closed one, and not the closed day; then `sign-out`. Proof: phone flow part `u1344` green in a try-out run on `lab/r1344`, the run id and the line. On code before 1.2 the same line names the closed day.

## 3. Papers
- [ ] 3.1 `docs/changes/R-1344.json`, row F492 in `docs/OWNER-INBOX.md`, `docs/system-map/features.json` rows F-phone-335 and F-phone-408, and the waiting list in `PROGRESS.md` with the draft, `androidOnly: true`: "“We haven't seen you” from your gym now waits for a day your gym is open, and stays quiet while your plan is paused." Proof: test `scripts/ci/card_check.py` with 0 problems.

## 4. Close
- [ ] 4.1 A fresh helper reviews the code against this plan. Proof: `openspec/changes/gym-reminders-know-the-day/review.md`.
- [ ] 4.2 Push to a `land/` branch: the parts `u763` and `u1344` and the reminder tests run. Proof: the run ids.
- [ ] 4.3 A fresh helper that built nothing writes `openspec/changes/gym-reminders-know-the-day/verify.md`, one PASS row for each scenario by its exact title. Proof: verify.md.

## Open from build
