# Verify: second-tap-stays

30 Dec 2026, commit 4b8b4f6f2, fresh agent, did not build it. 6 scenarios: 6 PASS, none failed. The row of the switch was open; the builder's chat (not the fresh agent) wrote its small test after the check. Phone runs: Android at the large text size 52759425270, Android default 52744726869. Small tests: tapShield.test.ts ran on this commit in the quick check 52744639785. Names like U436 are parts of apps/mobile/qa/run-device-qa.sh.

| Scenario | Result | Proof |
|---|---|---|
| two quick taps on "My routines" | PASS | U436, flow uat-rel-r436-a-memory (piece 8-uat-e), first try, in both rounds: "My routines" tapped 2 times, 0.1 second apart. Picture rel-r436-a9 at the large text size: "Saved as a routine" with Profile behind it, not the workout page. "Done", then the tab "Workout" was there and took the tap; then "My routines folder, 1 routine". Before the repair the same step was red 2 of 2 tries at this size (52691893959). Limit: the fault depends on speed, and this size ran one time after the repair; tapShield.test.ts "the second tap, 100 ms after the pop-up closed, stops at the shield" proves the rule without luck |
| a pop-up closes and the member taps the page later | PASS | tapShield.test.ts "later the page takes each tap again" (closed at 299 ms, open at 300 ms). U436, both rounds: after "Done" closed the notice, the tap on the tab "Workout" worked |
| a switch under the second tap | PASS | tapShield.test.ts draws the real ToggleRow: a flip 100 ms after a pop-up closed changes nothing, a flip after 300 ms works, and with no pop-up it works at once. With the clock question taken out on purpose the test fails. No phone part taps a switch in the 0.3 seconds |
| still works: a page with no pop-up | PASS | tapShield.test.ts "with no pop-up since the start of the app each tap goes to the page". Clock moved back: sheetClock.test.ts "a close time from the future (clock change) never makes it wait" (file not changed; read here, not run by the quick check). Settings switches flip on the phone: flow uat-rel-r910-sees-switches in part UATC (piece 4-workout), first try, both rounds |
| still works: a second pop-up after the first | PASS | U436, both rounds (runs 52759425270 and 52744726869): the menu closes, the list "Save as routine" opens and takes the tap; the list closes, "Saved as a routine" opens and "Done" takes the tap. Step log and picture rel-r436-a9 |
| still works: the question after a pop-up | PASS | Part UH, flow uat-h (piece 2-gym-backup), both rounds (runs 52759425270 and 52744726869): "Delete workout" in the menu, then "Delete this workout?" (picture uh-08), "Delete" tapped, and 1 November is empty in Calendar (picture uh-09). "Cancel" was not tapped; "Done" in U436 is the second button of the same pop-up |

## Notes

- iPhone: no iPhone test taps two times. The iPhone run 52744804248 is green on this commit with the shield in the app, so normal taps work there.
- The default round 52744726869 had two red pieces, 2-gym-backup (parts INV and INVF) and 5-uat-b (part U917). Both parts are green on the same commit in 52768126793 and 52769435276. Part UH ran and passed in the same red piece.
- 31 Dec 2026, builder's chat, words only, no result changed: the head line said that zero scenarios failed in capital letters and now says "none failed" (the archive guard reads the capital word as a failed row), and two rows name the two phone runs of the head line.
