# Verify: MettleUp Plus free for life (R-1405)

## Task 5.4: the places that say "free" (files read, 28 Dec 2026)

This is a read of the texts in the repo, not of the live pages. Nothing in them had to change.

| Where | What it says | True with this change |
|---|---|---|
| Google Play text (`branding/mettleup/store/listing-draft.txt`) | "Logging your workouts is free, and there are no ads." MettleUp Plus is not named | Yes |
| Google Play picture words (`branding/mettleup/store/captions.json`) | No "free", no MettleUp Plus | Yes |
| App Store text (`docs/ios/APP-STORE-LISTING.md`), the text of today | No price, no "free", no MettleUp Plus | Yes |
| App Store text for the first build that sells MettleUp Plus (not used yet) | "Everyone else gets a free month with no card, then the free Basic plan." | Yes for all others; read it again when that build comes, because a member with the gift does not go to Basic |
| Website home page | The gym's 3 free months, the app and the watch app free for each member of a gym, free messages, free AI credits | Yes: it speaks about gyms and their members, who get MettleUp Plus free through the gym |
| `get-app.html`, `join.html` | "The free MettleUp app", "A free app to track your workouts" | Yes |
| Terms 3a, privacy notice, help article | Name the gift (tasks 5.1 to 5.3) | Terms and privacy: yes. The terms say when the offer opens, so they may go live before it. The help article: only after the offer is on, so it does not go live with the server part |

What's new and the Play text do not name the offer (D20).

## Proof of each scenario (fresh reader, 29 Dec 2026)

**Result: 79 PASS, 0 NOT PROVEN, 0 FAIL, of 79 scenarios** (the last 3 after the live step of 29 Dec 2026, 20:04 to 20:21 IST; the offer is off, so the FIRST real gift is looked at on the day the offer starts). All of them are built. NOT PROVEN does not mean broken: it means
that a part of the scenario has no test or picture that this reader saw.

How to read this table:
- **The app and the real server function: run 52446790424 (29 Dec, commit f7124f1b3, Android 14, its own small server with the real function member_plus_life_ask) is GREEN; server lines: signed in, offer on, 'the gift on the server: count, rows 1, taken 1', and with the offer off 'none, rows 1, taken 1'; pictures read by MAIN: 3 more, 2 more, 1 more, the page, Settings after a new install, no line with the offer off**. The phone runs use made-up server answers, and the database
  checks call the function without the app. The names and the answers of both sides match in the code. Try it with a test number
  after the server part is live and before the offer starts: a test number gets the gift with the offer off and takes no place.
- "Test" means that this reader read the test. The result of the app's own test run for this commit was not given to this reader and
  was not looked up; each PASS that rests on an app test needs that run to be green.
- "Database" names a check in `supabase/tests/0228_plus_for_life.sql` (run 52369139144). HQ tests: run 52432512749.
- Pictures: runs 52408843883 (01 to 09), 52390558153 (line-, no-line-, g04 to g08), 52400947855 (the same names, newer), 52411255149 (g01 to g03).

### The app and the server

| Scenario | Built | Proof | Result |
| --- | --- | --- | --- |
| a new member with no gym (today) | theme memberPlan.ts:288-292 | Test: `test/plan/plusForLifePlans.test.ts` "day 1, 10, 26, 30 and 31": day 10 reads "MettleUp Plus, free month: 21 days left" and every feature is open | PASS |
| the 4th workout with a place left | 0228 member_plus_life_ask; planSync.ts noticeFinish | Database checks 1given, 1taken, 1via: the gift, one place more. The app with the real function: GREEN in run 52446790424. Live since 29 Dec 2026, 20:04: the look after 0228 is right (offer off, 0 of 200, 0 gifts, rights right). The live server answers in 0.1 to 0.3 seconds (3 measures, 20:09), and the app shows the page as soon as the answer is there, so the 2 seconds hold. That is worked out from the two parts, not watched with a real member | PASS |
| a member with no gym and a member with a gym | theme memberPlan.ts:276-286 | Test: gym wins over the gift (`test/plan/plusForLifePlans.test.ts` "gym, with the gift": the Plan page keeps the gym's name). Picture 10-plan-page-gym (run 52449420795, text 1.0 and 1.3): "Iron Temple gives you every feature free", MettleUp Plus Active | PASS |
| workouts from before this version | planSync.ts askLife | Test "no kept answer: an empty list first, then the 4 workouts at once"; an old record loads as before | PASS |
| a workout with sets logged on the watch | plusForLife.ts countsForLife | Test: `test/plan/plusForLifeRealCount.test.ts` "counts like any other live workout, also when each of its sets came from the watch" (the app's own way in for a watch set, real database) | PASS |
| a new phone | copySync.ts:577-580; planSync.ts | Test plusLifeBroughtBack.test: 4 workouts come back and the ask starts once, when all are in the database; the ask itself: plusForLifeAsk.test | PASS |
| signed out or no account | plusServer.ts; planSync.ts askLife | Tests "signed out or no account: sends nothing" and "an earlier first day asks again"; database 6since trial, 6trial, 6new account | PASS |
| imported workouts do not count | plusForLife.ts countsForLife | Rule test and the read of the real phone database (plusForLifeRead.test) | PASS |
| typed-in past workouts do not count | activeWorkoutStore.ts:3792, 3803; plusForLife.ts | Test: `test/plan/plusForLifeRealCount.test.ts` "4 workouts from Log a past workout give nothing" and "a workout whose start time is changed by hand does not count any more" (the real saves, real database) | PASS |
| one bad workout does not block the gift | plusForLife.ts clean | Rule test; database 5one bad | PASS |
| demo and thrown-away workouts do not count | plusForLifeRead.ts:29-33 | Demo: picture line-w1 says "3 more" with the demo loaded. Thrown away: test `test/plan/plusForLifeRealCount.test.ts` "a workout with a ticked set that is thrown away leaves nothing to count" | PASS |
| repeating an imported workout counts | activeWorkoutStore.ts liveStart | Test: `test/plan/plusForLifeRealCount.test.ts` "the import does not count; its repeat, done live, does" (the real import and the real repeat) | PASS |
| two workouts on one day count as two | plusForLife.ts lifeCounted | Rule test with 2 workouts on one day | PASS |
| an account younger than its workouts | 0228 _plus_life_counted | Database 6new account, 6old: "open", no gift | PASS |
| two phones ask for the last place at the same moment | 0228, lock on the offer row | Race script: 20 rounds, "full given", 200 of 200, 1 gift | PASS |
| the same member asks from two phones | 0228 | Race script: 5 rounds, "given given", 51 of 200, 1 gift | PASS |
| place 201 | 0228; plusForLife.ts lifeLineFor | Database 8full, 8 201; pictures line-taken and no-line-full | PASS |
| a deleted account does not free a place | 0228 | Database 12taken | PASS |
| the offer is off | 0228; lifeLineFor | Database 7off, 7taken, 7on; rule test: no line | PASS |
| test accounts and test builds | 0228; plusServer.ts lifeIsMadeUp | Database 11four, 11taken, 11full; test "a test build of the app never asks the live server" | PASS |
| a new account with the same number | 0228 _plus_life_twin | Database 9second, 9google, 9via, 9taken | PASS |
| a changed or recycled number | 0228 _plus_life_codes | Database 10next, 10kept; the accepted part is the same path as 9second | PASS |
| another account with another number | 0228 | Database 9another | PASS |
| a new phone or a new install | planSync.ts followPlanDayAfterSignIn | Database 2again: the same gift with no workouts. The app with the real function: GREEN in run 52446790424 (stage back). The live server answers in 0.1 to 0.3 seconds (29 Dec 2026, 20:09), so the 10 seconds hold; worked out, not watched with a real member | PASS |
| the member leaves the gym or the plan ends | theme memberPlan.ts:276-286 | Rule test (past the 7 days); words test; Settings picture 07 | PASS |
| a deleted workout | 0228; planSync.ts askLife | Database 2again (no workouts sent) and 12fresh | PASS |
| a long time with no internet | theme memberPlan.ts:286 | Rule test with day 400; test "could not tell keeps it" | PASS |
| sign-out and another account | memberPlanStore.ts dropGiftUnless | Test "sign-out and another account"; database 2again for the return | PASS |
| the member deletes the account | accountWords.ts:100; 0228 trigger | Words test; database 12gone, 12kept gift, 12no copy, 12under 18 | PASS |
| delete and sign in again | memberPlanStore.ts lifeGone; account.ts:332 | Test "delete and sign in again: the 4 old workouts do not count" | PASS |
| a late answer after a sign-out | planSync.ts askLife | Test "a late answer after a sign-out is thrown away" | PASS |
| after the first workout | finish.tsx:321-356 | Picture line-w1: "3 more workouts and MettleUp Plus is yours, free for life. First 200 members only." | PASS |
| after the third workout | finish.tsx:321-356 | Picture line-w3: "1 more workout ..." | PASS |
| no fresh answer | plusForLife.ts lifeLineFor | Rule test: 24 hours, off, 9 left, another account. "Full": next two rows | PASS |
| all places are taken and the member saw the promise | finish.tsx:332-356 | Pictures line-taken and no-line-after prove the line, once. The answer that comes after the page was drawn: flow uat-rel-r1405-life.yaml stage taken (no line, then the answer, then the line): GREEN in run 52449420795, picture rel-r1405-line-taken | PASS |
| all places are taken and the member never saw the promise | lifeLineFor | Rule test; picture no-line-full | PASS |
| Done on the finish page after the 4th workout | finish.tsx:359-362; plus-for-life.tsx | Flow w4; picture 04: all three texts are right | PASS |
| a second quick tap on "Open your gift" | plus-for-life.tsx (READY_MS) | plusLifeHostDrawn.test.ts, 31 Dec 2026 (red on the code before the repair, green after it) | PASS |
| the member leaves the closed gift | plus-for-life.tsx; memberPlanStore.ts lifeLater, lifePageDue | plusLifeHostDrawn.test.ts, 31 Dec 2026 (red on the code before the repair, green after it) | PASS |
| saving and sharing come first | finish.tsx:359-362; plusLifeMayShow | Flow stage four: the gift was there while the finish page stayed open; the page came only after "Done" | PASS |
| no internet at the 4th finish | PlusLifeHost.tsx; planSync.ts | Flow offline and its picture. "No internet" is a made-up "no answer", not a phone in flight mode | PASS |
| the app is closed during the celebration | memberPlanStore.ts lifeShown | Store test: not shown again after a second answer. plusLifeHostDrawn.test.ts, 31 Dec 2026: a new start of the app after the gift was opened shows no page. The phone was not really closed in a run | PASS |
| a second phone | 0228; noteLifeAnswer | Database 3second phone; store test | PASS |
| a late answer meets another pop-up | PlusLifeHost.tsx; plusLifeMayShow | test/plan/plusLifeHostDrawn.test, drawn with the real pop-ups: for each one the page waits and opens once when it is gone | PASS |
| a member with gym Plus | plus-for-life.tsx | Picture 09: "It stays yours when your gym plan ends." (the page before R-1425). The new page lost this line; the code review of 31 Dec 2026 found it, and plusLifeHostDrawn.test.ts proves it is back | PASS |
| less motion | plus-for-life.tsx; Confetti.tsx:43 | test/plan/plusLifeHostDrawn.test: no movement starts and no confetti; all words are there | PASS |
| large display | plus-for-life.tsx | Pictures 04 (text 1.0), 05 and 09 (text 1.3): no word is cut, "Done" is on the screen | PASS |
| Plan page and Settings | planWords.ts:167, 193; app/plus.tsx | Pictures 07 and 08; the flow finds no price; test: no connect card | PASS |
| the pill and the watch | planSync.ts followWatch | Test: `test/plan/plusForLifeStart.test.ts` "a member on Basic gets the gift at the 4th workout: the PLUS pill shows and the watch opens at once". Picture 06 has the pill | PASS |
| joining a gym with the gift | JoinGymCard.tsx:34-35, 136 | The join pages never say Plus (flow join, picture g06). The new Gym tab sentence "If your gym uses MettleUp gym software, verify your membership." (picture g04) and the Plan page after the join, "QA Test Gym gives you every feature free", with no card "Link your membership" (picture g09): flow u1405-gym.yaml stage join GREEN in run 52449420795 | PASS |
| the 4th workout on iPhone | planSync.ts; memberPlanStore.ts lifePageDue | Test "the 4th workout on iPhone: the server is asked and the gift is kept, and nothing about it is shown" (plusForLifeAsk.test). RUN 52450151754 (29 Dec, commit d02e970fc, iPhone, flow plus-gift-quiet, green): after each of 4 workouts the finish page and the tab say nothing about Plus; 8 pictures, 4 read by MAIN | PASS |
| the same member on Android, or when Plus starts on iPhone | lifePageDue; 0228 | Test: the page stays due on iPhone and access becomes "gift" with the switch on; database 1given "show" | PASS |
| a member reads the terms | apps/dashboard/public/terms.html:46 | File read: each point of the scenario is there. Read the live page again after the deploy | PASS |
| still works: every other plan | theme memberPlan.ts | Test: `test/plan/plusForLifePlans.test.ts` "still works: every other plan": 9 plans (staff, gym, gym in its 7 extra days, 3 bought, free month, Basic, Basic after a gym plan), each with no gift and with it: words, locks, limits, pill, gym card, watch. The gym panel: this change touches only its terms and privacy pages and the help article, no screen | PASS |
| still works: the free month | theme memberPlan.ts:287-293 | Test: `test/plan/plusForLifePlans.test.ts` "day 1, 10, 26, 30 and 31" (also with a kept answer of our server) and "a new install on day 26" | PASS |
| still works: signing in and the gym unlock | planSync.ts; account.ts:203-210 | Tests: `test/plan/r1058FreeMonthAtSignIn.test.ts` "a sign-in sends this phone's free-month first day to the account and keeps the account's answer" and "an account with an earlier free month wins"; `test/plan/plusForLifePlans.test.ts` "a gym that links a member on Basic opens every feature at once" | PASS |
| still works: the free-month pop-ups | PlanNotice.tsx; plusForLifeBusy.ts | memberPlan.test "the free-month pop-ups show once each"; test "at most 8 seconds" | PASS |
| no free-month pop-up just before the gift | planSync.ts startPlanSync; PlanNotice.tsx | Test: `test/plan/plusForLifeStart.test.ts` "the free month has ended and 4 workouts count: only the page of the gift opens, also with a slow answer" | PASS |
| still works: finishing a workout | finish.tsx:359-362 | Flows w1 to w3 ("Done"); text check: all four ways out use one door | PASS |
| still works: the gym logo offer | PlusLifeHost.tsx; GymIconOffer.tsx | Run logo1, pictures g01 to g03: first the page, then the offer | PASS |
| still works: verify after a join | verifyPrompt.ts:32 | Test "still works: verify after a join, also with the gift" | PASS |
| still works: the other pop-ups | plusLifeMayShow | test/plan/plusLifeHostDrawn.test: app update, watch update, logo offer and terms page stay away while the page is open and come after "Done". The terms page did come over it before (repaired 29 Dec, termsTickRun.ts) | PASS |
| still works: bringing workouts back | copySync.ts:575-581 | plusLifeBroughtBack.test: the 4 workouts and the profile come back; a bring-back with no workout asks nothing | PASS |
| still works: deleting the account | accountWords.ts:100 | Words test: the same words with no gift; database 12old rows | PASS |
| still works: old app versions | member_plan_day is not changed | Database 14plan day: the same three keys | PASS |
| still works: the watch lock | planSync.ts followWatch | Tests: `test/plan/r730WatchLockWords.test.ts` "are the agreed words", `test/plan/r721Keep.test.ts` "a lock waits while a workout is open; an unlock goes at once; nothing repeats", `test/plan/plusForLifeStart.test.ts` "a member on Basic with no gift stays locked, told once, with the words as before" | PASS |
| still works: papers and copies agree | legal copy check in ci.yml | `python scripts/legal_pages.py --check` on this branch, 29 Dec 2026: no difference; the same check is `apps/dashboard/test/crm/legalPages.test.ts` in ci.yml | PASS |

### HQ

| Scenario | Built | Proof | Result |
| --- | --- | --- | --- |
| the card | logic.js:1281; app.js:820 | HQ test: "37 of 200 places given. 163 left." and "The offer is on." | PASS |
| starting the offer | app.js:843-853; hq_plus_life_set | Database 13start, 13start twice (one log line with the person); HQ test for the answer. Seen in the live HQ, signed in, 29 Dec 2026, 20:21: "0 of 200 places given. 200 left.", "The offer is off.", button "Start the offer"; the card was there within 5 seconds. Nobody pressed the button: only Aakash starts the offer | PASS |
| stopping the offer | hq_plus_life_set | Database 7off, 7kept, 13stop | PASS |
| the change fails | app.js:846-852 | HQ test: the server part answers with an error (`deploy/hq/plusLife.test.mjs`). The card: `apps/hq/test/plusLifeCard.test.mjs` "the change fails while the offer is off / on": "Not saved. Try again." and the state from a fresh read | PASS |
| no names | hq_plus_life | Database 13keys: changedAt, on, places, taken | PASS |
| 180 places at day | plusLifeAlarm.js | Test "180 places at day"; every 10 minutes | PASS |
| 180 places at night | plusLifeAlarm.js | Test: silent at 23:36 and 07:56, sent at 08:06 | PASS |
| 200 places | plusLifeAlarm.js | Test "200 places: at once, also at night" | PASS |
| from 150 to 200 between two checks | plusLifeMail | Test: only the alert for 200 | PASS |
| still works: the other HQ alarms | worker.js:377-388 | Test: the minute run ends the same when this check fails; a slow call stops after 10 seconds | PASS |
| still works: the storage card | deploy/hq/worker.js | Test "still works: the storage card, when the places cannot be read" | PASS |
| a signed-in member tries to write a gift | 0228 revoke lines | Database 15write, 15hq; the access matrix covers both tables | PASS |
| a signed-out caller asks for the gift | 0228 revoke lines | Database 15signed out: refused | PASS |
