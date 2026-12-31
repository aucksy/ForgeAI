# Verify: plus-gift-two-pools (R-1409, F652)

Written on 31 Dec 2026 by a fresh reader who did not build it. The commit is 3036a9bb2. Nothing of this is live yet.
Whole run: 52862353065 on exactly 3036a9bb2, green. Its own "database" job ran the database tests: 0231 (116 checks), 0228 (96 checks), security, the access matrix (506 cells) and the race test. The panel job (900 and 685 server tests, `legalPages.test.ts`), the mobile job and "journeys (3 of 4)" (both browser files, 10 tests) ran the other tests named below. All passed.
Live step rehearsed in the cloud: run 52801104633 (offer on, 60 gifts, the file, the undo, the file again) and run 52823643727 (the look before and after). The file 0231 and the undo file in both runs are the same, byte for byte, as in 3036a9bb2.
The app code of the gift (`apps/mobile/src/plan`) is the same in the tag v0.89.0 and in 3036a9bb2.
"Own check" = a small throw-away test of this reader on 31 Dec 2026 with the code of 3036a9bb2, 5 of 5 passed. It is not in the repo.
Short names: DB231 = `supabase/tests/0231_plus_gift_two_pools.sql`; DB228 = `supabase/tests/0228_plus_for_life.sql`; ASK = `apps/mobile/test/plan/plusForLifeAsk.test.ts`; ALARM = `deploy/hq/plusLifeAlarm.test.mjs`; CARD = `apps/hq/test/plusLifeCard.test.mjs`; WORDS = `apps/hq/test/logic.test.mjs`; HQ-PAGE = `apps/dashboard/e2e/r1409-hq-plus-life.spec.mjs`; hq.png and app.png = the pictures in `D:/Apps/_tmp/websites/gift31/whole2`.

## The gift (specs/plus-gift-two-pools)

| Scenario | Proof: test file and test name, run or picture | Verdict |
| --- | --- | --- |
| 4th workout on an Android phone | DB231 "2android" (answer "given") and "2android taken" (5 and 7 become 6 and 7) | PASS |
| 4th workout on an iPhone | The count is proven: DB231 "2iphone" and "2iphone taken" (only the iPhone number goes up). The name of the phone goes through our server: `deploy/panel/proxy.test.mjs` "R-1409: the phone names its own type". But the tests write the name of the iPhone by hand. To look at live: one ask of a real iPhone after the step, and that its request says "CFNetwork" or "Darwin" | PENDING |
| the Android pool is full and the iPhone pool is not | DB231 "3android full" (full) and "3iphone gives" (given, 200 and 192) | PASS |
| the phone does not say its type | DB231 "2nothing sent", "2nothing taken" (Android goes up), "2bad headers" | PASS |
| the same member asks from the other phone type | DB231 "2other phone" (given, both numbers stay) | PASS |
| signed out, offline, or the app is closed in the middle | DB228 "15signed out" (refused); ASK "signed out or no account: sends nothing", "no answer changes nothing", "no kept answer: an empty list first, then the 4 workouts at once". The place and the gift are written in one database call, so a half gift cannot exist | PASS |
| a gym member with a running plan finishes the 4th workout | DB231 "8a plan runs" (off, 5 and 7 stay) and "8a nothing written"; ASK "R-1409: "off" while Plus comes from a gym, then the plan ends: no page before, the page after"; `apps/mobile/test/plan/plusForLife.test.ts` "no fresh answer: 24 hours old, off, ..." (no line) | PASS |
| the gym plan ends and a place is free | DB231 "8a plan ended" (given, one place) and "8a left the gym"; ASK "R-1409: "off" while Plus comes from a gym ..." (the page is due, the same 4 workouts are sent) | PASS |
| the gym plan ends and all places are taken | DB231 "8a all taken, plan gone" (full, no place); ASK "full asks nothing for 24 hours" (then it asks) | PASS |
| the plan starts later | DB231 "8a a plan that starts later" (off, no place), "8a it does not run yet", "8a the booked plan is cancelled" (given) | PASS |
| a member of two gyms | DB231 "8a only the second gym" (off) | PASS |
| a pass, or a Google sign-in without a number | DB231 "8a a pass" and "8a the sign-in that joined" (off) | PASS |
| the number is not proved | DB231 "8a not proved" (given, one place) | PASS |
| the team of a gym | DB231 "8c team staff", "8c team owner" (off), "8c left the team" (given). The code does not read the role (`_plus_life_by_gym`), so a trainer in the team list gets the same answer | PASS |
| a test number of the owner | DB231 "8a test number in a gym", "8a test number in a gym, no gift row", "8a test number, no plan" (given while the offer is off, no place) | PASS |
| a gift that the member never saw | DB231 "8b not shown, plan runs" (off), "8b still not shown", "8b plan ended" (show true); one time only: "8b shown, plan runs" (show false) and `apps/mobile/test/plan/plusLifeHostDrawn.test.ts` "the page opens once over the tab ... it never comes again" | PASS |
| a gift that the member saw | DB231 "8b shown while a plan runs" and "8b shown, plan runs" (given) | PASS |
| still works: a member with no gym | DB231 "8c no gym" (open, then given); DB228 checks 1 to 11 with the full answers; time: DB231 "9b answer, 5000", 34.3 ms in run 52862353065 | PASS |
| a gift member joins a gym | DB231 "5first" and "5second" (200 taken, 2 asleep: 2 new members get it), "5third" (the next one does not); the gift member still has it: "8b shown, plan runs" | PASS |
| a gift member comes on a pass | DB231 "4state 7" and "4same as my membership 7", counted in "4asleep" | PASS |
| the first and the last day of the plan | DB231 "4state 2" (last day) and "4state 3" (first day), counted in "4asleep" | PASS |
| no running plan | DB231 "4state 4" (ended), "4state 5" (starts later), "4state 6" (cancelled): all count as in use | PASS |
| the gym cannot tell who it is | DB231 "4state 9" (not proved), "4state 11" (two people, one number), "4state 12" (archived): all count as in use | PASS |
| the name on the gym's list is written in another way | DB231 "4state 10" and "4same as my membership 10" | PASS |
| the desk named the person | DB231 "4state 14" (not proved, named) and "4state 15" (shared number, named) | PASS |
| a plan in two gyms | DB231 "4two gyms" (the count stays 8) | PASS |
| a gift that took no place | DB231 "4no place" (five test gifts and one second account leave the count: 8 becomes 2) | PASS |
| a Google sign-in without a number | DB231 "4no bridge yet" (7), then "4the sign-in that joined" (8) | PASS |
| joined while signed out | DB231 "4no bridge yet": the gift is not counted as asleep. The server sees this account as one with no gym; such a gift stays "given": "2other phone" | PASS |
| the account is deleted while the gift sleeps | DB228 "12gone", "12taken" (the count does not go down), "12others" (another member keeps the gift). The deletion does not look at gym plans, and a row that is gone cannot be counted as asleep. No test deletes a gift that sleeps (weak place 1) | PASS |
| the member leaves the gym while the pool is full | DB231 "5awake" (given) and "5over" (inUse 201) | PASS |
| the gift wakes up while the offer is off | DB228 "7kept" (offer off, still given) and DB231 "5awake" (left the gym, still given). The answer for a gift is sent before the switch is read. No test has both at once (weak place 1) | PASS |
| more than 200 in use | DB231 "5over full" (201: no), "5at 200" (200: no), "5renewed" (199: yes) | PASS |
| a place comes back | DB231 "5at 200" (full) then "5renewed" (the same member: given); ASK "full asks nothing for 24 hours"; `plusForLife.test.ts` "full: at most every 24 hours, both sides" | PASS |
| 400 gifts are given | DB231 "6closed": 400 given and a sleeping gift leaves room, still "full"; without the limit the same member gets it ("6no limit"), so the limit is the reason. Members keep the gift: DB228 "8full kept". Each pool reads only its own number: "3iphone gives". The test has 3 sleeping gifts, not 250 (weak place 2) | PASS |
| the file goes live while the offer is on | Run 52801104633, step "The live step while the offer is on, and its undo": "400 48 true, android given 60 asleep 12 inUse 48, iphone given 0"; a gift from before still answers "given" | PASS |
| the way back | The same run: after the undo 62 gifts are there, a new one is given, and HQ reads one pool "200 63 true". The old HQ words for one pool: WORDS "R-1405: the card ..." | PASS |
| a visitor on an iPhone while the offer runs | `deploy/panel/linkPages.test.mjs` "R-1408 MettleUp Plus: no line while the offer is off; each line only on its own phone, both on a computer"; `apps/dashboard/e2e/r1408-app-page.spec.mjs` "R1408-1 the app page, ios"; `deploy/hq/plusLifeStatus.test.mjs` "R-1409 each phone type has its own yes" (10 free = yes). The English words stand in `get-app.html` (plusTitle, plusIphone), letter for letter; picture `small/sheet2.png` shows the Hinglish card | PASS |
| the offer is off, or fewer than 10 iPhone places are free | `plusLifeStatus.test.mjs` "R-1409 each phone type has its own yes" (9 free = no, off = no); linkPages test as above (no card); picture `small/sheet2.png`, "ios-offer-off-en" | PASS |
| HQ does not answer | `deploy/panel/appLink.test.mjs` "R-1408 the card about MettleUp Plus follows the switch in HQ; no answer, a slow or an older HQ = no card" and "R-1408 /get-app: every device gets the page ..." (status 200, both cards false). The time is `PLUS_WAIT_MS = 1_500` | PASS |
| still works: the Android card on the page | r1408-app-page "R1408-1 the app page, android"; app.png: "200 places for members who finish 4 workouts."; 10 free = yes: `plusLifeStatus.test.mjs` | PASS |
| a member reads the terms | Section 3a read in `apps/dashboard/public/terms.html`: all five facts stand there. `apps/dashboard/test/crm/legalPages.test.ts` "R-445: each published page is exactly what its approved source builds". No test names these sentences (weak place 5) | PASS |
| a member reads the privacy notice | Section 4A read in `apps/dashboard/public/privacy.html`, English and Hindi: all three facts stand there. `legalPages.test.ts` "R-445 ..."; `apps/mobile/test/shop/termsReask.test.ts` "TERMS_AGREED_VERSION is the "Last updated" date ..." fails when the words change without a new entry in the list | PASS |
| still works: the app of 0.89.0 | DB231 "8a the form of the answer"; DB228 "4three", "7off", "8full" (whole answers) and "3shown"; the app code is the same as in v0.89.0 and its tests passed: `plusForLife.test.ts` "reads the four good answers" | PASS |
| still works: two phones for one place | `scripts/ci/plus_life_race.sh` in run 52862353065: 20 rounds, always one "given" and one "full"; each round waits until both asks stand at the same row | PASS |
| still works: my membership | The file 0231 does not change `member_membership`. `supabase/tests/0055_pass_members.sql` (20 checks) and `0196_member_told_right.sql` (116 checks) passed with 0231 in | PASS |
| still works: delete my account | DB228 "12account", "12gone", "12kept gift", "12others", "12old rows" | PASS |
| still works: the legal pages in English and Hindi | Proven in the files: `legalPages.test.ts` "R-445 ..." (each page holds its whole source) and termsReask (the same date in English and Hindi, 31 Dec 2026). No test opens the two pages in a browser. To look at live: `/terms` and `/privacy` open, with the date of the live step and the Hindi part | PENDING |

## HQ (specs/hq-plus-gift-two-pools)

| Scenario | Proof: test file and test name, run or picture | Verdict |
| --- | --- | --- |
| the card | WORDS "R-1409: the card says both phone types, the paused gifts and the limit"; HQ-PAGE "R1409-1 ..." (3 screens); hq.png: the state stands first and in bold, then the four lines | PASS |
| no gift sleeps | WORDS, same test: "no line when no gift is paused" | PASS |
| starting the offer | The card asks exactly the words of the spec: hq.png, browser test "R1409-1" in `r1409-hq-plus-life.spec.mjs` and `apps/hq/test/logic.test.mjs` (the whole question), run 52862353065. (The fresh reader said FAIL on 31 Dec 05:34, because the spec did not have the sentence about people with a gym plan. The card was right, task 1.8; the spec and design D9 got the sentence at 05:35, by Websites.) | PASS |
| HQ cannot read the numbers | CARD "the change fails and the state cannot be read either: both are said, with "Try again"" (the words). The button: own check (a tap reads `/api/system` again and draws the new numbers). No test in the repo taps it (weak place 3) | PASS |
| no names | DB231 "7keys" and "7pools" compare the whole answer: only numbers, the phone type, the switch and a time | PASS |
| still works: the HQ of today with the new file | DB231 "7old names" (400, 40, true). Own check: the HQ code of commit 1a968d4da, fed with the new answer, says "40 of 400 places given. 360 left.". The switch: DB228 "13start" and "13stop" with 0231 in | PASS |
| still works: the new HQ before the file | HQ-PAGE "R1409-3 HQ with a gym server of before the two pools: the card of today"; ALARM "180 places at day ...", "200 places: at once ..."; `plusLifeStatus.test.mjs` "R-1408 open only while the offer runs and 10 or more places are left" | PASS |
| still works: the switch and its log line | DB228 "13start twice" (one line, with the address of the person) and "13stop log"; `deploy/hq/plusLife.test.mjs` "start and stop: the gym server gets the switch and who tapped ..." | PASS |
| a bigger limit | CARD "the limit: the number of now stands in the box ..."; HQ-PAGE "R1409-2 ..." (all four lines with 600); DB231 "7limit", "7limit log" (one line, from and to); `plusLife.test.mjs` "R-1409 the limit: the gym server gets the number and who tapped ...". The name in the log line is proven for the switch only; the code is the same call (weak place 4) | PASS |
| a number that does not fit | CARD "a number below the 200 places, a part of a number or an empty box ..." (nothing is sent); HQ-PAGE "R1409-2"; hq.png | PASS |
| a gift is given while he types | DB231 "7limit under the given gifts" (TOO_LOW); `plusLife.test.mjs` "R-1409 the limit ..." (the "no" goes back); CARD "not saved: the card says it with the fresh numbers ..." (60 given in place of 49) | PASS |
| the limit is bigger after all gifts were given | DB231 "6closed" then "6no limit" (the same member gets it when the limit moves), "7limit" (the new number counts for both); ALARM "R-1409 a bigger limit with many free places takes the note away ..." (400 to 1000, and 400 to 420 rings again) | PASS |
| 180 Android places at day | ALARM "R-1409 one phone type: 180, 200, places come back, and then 180 rings again"; every 10 minutes: "the every-minute run: at :06, :16 ... only" | PASS |
| 180 places at night | ALARM "R-1409 at night only ..." (180 Android places at 23:36: silent); "180 places at night: after 08:00" for one pool; own check: with two pools the same 180 rings by day | PASS |
| 200 places | ALARM "R-1409 one phone type ..." and "R-1409 at night only ..." (rings at 23:36) | PASS |
| places come back | ALARM "R-1409 one phone type ..." (29 free: silent, 30 free: rings, then 180 rings again); 200 again: own check | PASS |
| members come and go around 200 | ALARM "R-1409 one phone type ...": 0 free, 5 free, 0 free, no new alert | PASS |
| many gifts given, few places in use | ALARM "R-1409 385 given and 285 asleep: one alert with the true number, and none about few places" ("15 of 400 gifts are left") | PASS |
| no place is free after "20 gifts are left" | ALARM, same test, second part: one alert in two looks | PASS |
| no limit | ALARM "R-1409 no limit: no word about gifts that are left"; WORDS "R-1409 ...": "Gifts given in all: Android 5, iPhone 0." | PASS |
| both pools ring in one look | ALARM "R-1409 both ring in one look ..." (2 emails, 2 rings). The pop-ups go first: `deploy/hq/worker.js` waits for `runPush`, then starts this look, and takes the calls of two rings off the budget. No test runs both parts together (weak place 6) | PASS |
| 400 gifts | ALARM "R-1409 at night only ..." ("all 400 gifts are given") and "R-1409 a bigger limit ..." (after "closed": silent) | PASS |
| the two pools do not disturb each other | ALARM "R-1409 at night only ..." and "R-1409 both ring in one look ..." (each pool has its own note); the exact pair, iPhone full and Android 180 by day, each one time: own check | PASS |
| still works: the other HQ alarms | ALARM "the every-minute run ...; still works: the run ends well when this check fails" (the same result as without it). Slow: the look stops after 10 seconds (`ASK_MS`) and starts after the pop-ups; no test for slow (weak place 6) | PASS |
| a signed-in member calls the new functions | DB231 "8 public._plus_life_phone()" and the five others; `supabase/tests/security.sql` 4e; `supabase/tests/uat_access_matrix.sql` "plus for life" (real calls by each kind of person, and direct reads and writes of both tables) | PASS |
| the public answer | `plusLifeStatus.test.mjs` "R-1408 the answer is two yes or no and no number ..." compares the whole text | PASS |

Count: 72 PASS, 0 FAIL, 0 NOT BUILT, 2 PENDING (74 scenarios). The fresh reader counted 71 PASS and 1 FAIL; see the row "starting the offer".

## What only the live step can show

- A real iPhone: its request says "CFNetwork" or "Darwin", and its gift counts for the iPhone. Design D14 has counts of 29 Dec 2026 from the iPhone app of the cloud tests (585 requests, all with both words); this reader did not see them. If a request has no name, the gift counts for Android; the member still gets it while an Android place is free.
- `/terms` and `/privacy` open with the date of the live step. The pages say 31 Dec 2026. On another day the date must change first, also in `docs/legal/no-tick-needed.json`.
- The look after the step: the gifts in all are the same as before, all are Android, the offer keeps its state, and the rights are right.
- The live HQ card with the real numbers, and `/plus-life/status` with two values.

## Weak places

1. No test deletes a gift that sleeps, and no test wakes a gift while the offer is off. Each half is tested alone.
2. "400 gifts are given" is tested with 3 sleeping gifts, not 250, and no iPhone asks while Android is at 400.
3. No test in the repo taps "Try again" on the HQ card, and none feeds the new answer to the old HQ. Only the own check did.
4. The log line of the limit is checked for the numbers, not for the sign-in.
5. No test names the sentences of terms 3a or privacy 4A. The tests only compare the page with its source, so a wrong source would pass.
6. Two rings together with the members' pop-ups, and a slow look, are read in the code, not tested.
7. The browser tests check which card shows, not its words. The words were read in the page and in the pictures. The picture of the iPhone card in English was read after this, 31 Dec 05:35 (r1408-ios-offer-on-en.png of run 52862353065).
8. The speed test compares two sizes. It has no limit in seconds; the 34.3 ms come from the log.
