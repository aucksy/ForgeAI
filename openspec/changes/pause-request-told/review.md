# Review of pause-request-told

Fresh critic, 24 Dec 2026. Result: READY AFTER SMALL REPAIRS. The critic's own text is not in this folder: the finds below are as the Admin main chat passed them on, with its decisions.
Each find was checked in the code (main ef4910616, branch desk-small 971080faf) before the repair. All 19 are true and repaired.

| # | Find | Checked in the code | What was done |
|---|---|---|---|
| 1 MUST | An answer found by a read without a pop-up does not refresh the plan card | `PlanRequestPanel` and `MembershipCard` read apart; the last day of the plan stays old | B4: one place takes each fresh list, `answeredSince` bumps whichever read found it; test for the 30-second read. D6, spec |
| 2 MUST | "Their plan is changed already" is wrong or too little for a renewal, and wrong for close and decline | `approve` sells a plan with a due before the server is told; `closeDone` and `decline` give and sell nothing new | A5: `saved: 'days' / 'plan' / null` with its own words; 2 more scenarios; e2e for each |
| 3 MUST | Diet plan and measurement also make a note and were not in the list; the test did not read the database files | 0073 lines 129, 164, 187, 213: 12 kinds in all | A2, D4: both added; the test reads all migrations; every kind has a call or a reason; challenge left out. See the remark below |
| 4 MUST | An old read can bring a taken-back request back; one pop-up is heard twice | `load` has no order; the listener and `onPushArrived` hear the same push; `newestOnly` is at `membershipRecheck.ts:39` | B2, B4: `newestOnly()`, one bump for one noteId; test of the late read. Also for "Got it" and a request just sent (same cause) |
| 5 SHOULD | The 30-second read would call the payment server too | `load` asks `apiPlanRequests` and `apiRenewInfo` together; null removes the pay buttons | B2, B4: only `apiPlanRequests`; null keeps what shows |
| 6 SHOULD | The pause line would come and go when the card opens; nobody was named as the writer of the kept pause | `PlanRequestPanel` is not drawn while the kept plan shows | B5, D10: one home and one writer, the membership card; never from a made-up answer |
| 7 SHOULD | "Check your internet" for a refusal is not true | The call gives other errors too | B3: two sentences, by the kind of error |
| 8 SHOULD | The owner was not told that the button is hidden up to 90 days before the pause | 0044: a pause may start within 90 days | Question 3 says it. Looked at again and kept: hidden from the approval on (D11, mentor view) |
| 9 SHOULD | Question 2 said that the panel has no dates for a pause by hand | desk-small `data/local.ts` `extendMembership` saves from that day on, for that number of days | Question 2: the panel keeps guessed dates |
| 10 SHOULD | One live answer can pass by luck, through the run of each minute | The sender runs every minute | A8: at least 4 answers, each 5 to 40 seconds after such a run; all must pass |
| 11 SHOULD | The live function could differ from 0154 | Not readable from the code | A8: compare the function text before 0199; stop and tell when it differs |
| 12 SHOULD | The builder had to work out the Hinglish | `stillArchived` uses `t(...)` and has its pair in `hinglish.ts:2154`; the row and the "Needs you" lines have none | A5: the 3 pairs are written out; A4 and the row are English only; D9 |
| 13 | A read could wipe the result line | - | B3: only a new focus of the tab clears it |
| 14 | `news` was missing in the card's own check | `MembershipCard.tsx` 92, 107, 108, 166 | B4 names the 4 lines |
| 15 | The old tests that change were not all named | `planRequest.test.ts` 68, 129, 157 | B1 names them with the new values |
| 16 | "Taken back" was said when the desk had answered and the row was gone | `member_cancel_plan_request` answers `cancelled` true or false | B3, D7: `takeBackResult(id, fresh, cancelled)` |
| 17 | "Pause request from A member" | `planRequestRowFrom` writes "A member" | A4: "a member"; scenario |
| 18 | More than 150 requests | 0044 line 276 | D8: accepted, and why the words stay true |
| 19 | A call that meets a running sender is lost | `push.js:327` | A3, D5: wait 3 seconds, one more try, with a test |

**Asked again: a phone flow that names "Take back my request".** None in apps/mobile/qa or .maestro. Its test name stands in `scripts/ci/test-name-exempt.txt` line 312; B3 takes that line out. `uat-rel-14-pass-member.yaml` checks that "Pause my plan" does not show for a pass member; it stays right.

**Remark on find 3.** The reason for the challenge was its size, up to 3,000 notes. A diet plan can also go to everybody on a plan, up to 2,000 list entries (0073:93). A call does not add load (one run, fixed budget), so both choices are safe. The real difference is that nobody waits for a challenge. D4 says both.

**Accepted, on purpose.** A member who took the request back on a second phone a moment before reads "The desk already answered this request." (D7). A renewal that was paid online and taken back in that same second reads "its fee is due"; the payment then stands under it on the same card.

## Fresh code review of part B (27 Dec 2026, on 7a1535b32, by a reader who did not write it)

No serious find: no member data, privacy, money or crash problem. "Ship to phone tests" after finds 1 and 2.

| # | Find | Repair |
|---|---|---|
| 1 | A fault of the server (a 502) on a read hid the whole request part, also after a take back that worked, and stopped the 30-second reads | `PlanRequestPanel.tsx`, `load`: only "the server does not have requests" hides the part. drawnPlanRequest: 2 new tests, red on the old code |
| 2 | The iPhone flow waited for "My gym", which scrolls away | `ios-sub-r1206-pause.yaml`: waits for the gym's name at the top, as the Android flow |
| 3 | "We could not take it back" stayed when a later read showed the answer of the desk | The line goes when its request no longer waits. drawnPlanRequest: 1 new test, red on the old code |
| 4 | No test drew the pause line on the card | New `test/shop/drawnPauseCard.test.ts`: before the answer, no internet, pause gone, pause over, none |
| 5 | With the old server the card says the new last day, not the pause dates | Accepted: the spec says so |
| 6 | One answered pop-up makes two rounds of reads | Accepted: no loop, two rounds at most |
