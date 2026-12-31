# Verify: alerts-and-changes-in-time (R-1136)

Written 25 Dec 2026, evening, by a fresh helper from the runs, the tests and the picture review.

Runs (each one read on 25 Dec 2026: ended, and with the result named here):
- **CI** = 51689967952 on e41d90831, green. Its job "mobile" ran 731 test files, 10,005 tests passed, 19 skipped. The run of the landing commit b1ac9876a (51745717568, green) took over these results and did not run the app's tests again.
- **Android** = 51690471644 (default phone, green at attempt 2; attempt 1 was red in one group) and 51690474456 (owner's phone settings, green), both on e41d90831, the whole phone set.
- **iPhone** = 51547602494 on 401cd4f75. This run ended RED (two other tests in it). Its job "gym" is green, and its two plan pictures were read. The files of this part are the same on main.

**Only part 1 counts here** (spec gym-changes-in-time). Part 2 (spec alerts-heard) is not on main. The card holds both parts, so it stays open.

How to read it. "Test" = a test with a fitting title in a file that is green in CI; the title was matched and the file's result was read, not each test body. Pictures were read by the picture review of 25 Dec 2026, not again by the writer of this file. OPEN = no full proof was found. iPhone and Android share this code; where only one phone has a picture, the other one has the test.

**Split, 25 Dec 2026, about 20:32 IST.** Part 2 (tasks 4.1 to 4.7, 5.1 to 5.5, 6.1 and 6.2) is not built. The 32 open scenarios of these parts are now in card R-1290, word for word. Nobody proved them. This list holds only the scenarios of code that is on main.

Count: 46 PASS, 0 OPEN (26 Dec 2026).

## Part 1: gym-changes-in-time

| Scenario | Proof | Result |
|---|---|---|
| a plan that nobody changed | Test: r1136GymChange, "asked 1 minute ago and no pop-up: the gym is not asked again" | PASS |
| a changed plan, the tab was open a minute ago | Test: r1136GymChange, "asked 1 minute ago and a tap: one more ask, and the new plan is saved" | PASS |
| the app was closed | Test: r1136GymChange, "a tap sets the mark before the page opens, for every route" No phone picture of a start from a closed app. | PASS |
| the Workout tab is already open under the pop-up | Pictures rel-r1136-01 (Android, both phones) and ios-r1136-01. The answer of the gym is made up by the test build. | PASS |
| a pop-up arrives and is not tapped | Test: r1136GymChange, "an arrival with no tap asks once more too" | PASS |
| new measurements | Test: r1136GymChange, "with a tap: one more ask, and the new copy is kept", and "the Body page: a new number asks again" | PASS |
| a changed diet plan | Test: r1136GymChange, the same case for diet plans, and "the Diet plan page: a new number asks again" | PASS |
| back in the app with the Workout tab open | Test: r1136GymChange, "a new number asks again, and so does the app coming to the front" | PASS |
| off-line, then on-line | Test: r1136GymChange, "no internet keeps the mark: the next look asks again and saves" | PASS |
| two reads at the same time | Test: r1136GymChange, "a tap during a read: a second read follows" | PASS |
| in no gym | Test: r1136GymChange, "in no gym: an old pop-up asks nothing" | PASS |
| an old pop-up from another gym | Test: r1136GymChange, "one ask, nothing comes back, with the app open and after a cold start" | PASS |
| an older answer comes late | Test: r1136GymChange, "the older answer comes last: the newer copy stays" | PASS |
| a good answer, and a later read that failed | Test: r1136GymChange, "a newer read that ends with no internet or a server error: the older good answer is kept" | PASS |
| the Diet plan page with nothing kept | Test: r1136GymChange, 5 cases of "the Diet plan page while it asks the gym" No picture. | PASS |
| deleted, then changed, then tapped | Android picture rel-r1136-04, "QA Plan (1)" is back and not followed. Test: r1136GymChange. | PASS |
| deleted, then changed, not tapped | Android picture rel-r1136-03. Test: r1136GymChange, "it stays away with no tap". | PASS |
| deleted and not changed | Test: gymPlans, the rule for one plan at most (cases in tasks.md 1.5) | PASS |
| the trainer only gives the plan to one more member | Test: gymPlans, the same exercises with a higher version (case c in tasks.md 1.5) | PASS |
| two deleted plans that changed | Test: gymPlans, only the plan with the higher version (case h in tasks.md 1.5) | PASS |
| the pop-up of a new plan | Test: gymPlans, only the new plan (case f in tasks.md 1.5) | PASS |
| a phone that updates from an older app version | Test: r1136GymChange, "deleted before this app version: a read keeps its print, a tap brings nothing" | PASS |
| the next change after the update | Test: r1136GymChange, the same case: "the next change with a tap does" | PASS |
| a new phone (today) | Test: r1136GymChange, "a new phone (today): the deleted plan shows again there, and stays away once deleted there" (test on build/night-apps-3, green in cloud run 51834730081; the code it tests is the same in bafd26af6 (fresh checker, 26 Dec 2026)) | PASS |
| one changed exercise | Pictures rel-r1136-02 and ios-r1136-02, "Your own changes in Push 1 are kept." Test: r1136GymPlansReal. | PASS |
| two and more routines | Test: gymPlans, the 3 sentences (tasks.md 1.6) | PASS |
| nothing was kept | Test: r1136GymPlansReal, "a version that keeps nothing takes the line away" | PASS |
| a routine of the line is renamed or deleted | Test: r1136GymPlansReal, "the line follows, and goes with the last one" | PASS |
| a routine is open in the editor while the new version comes | Test: r1136GymPlansReal, "a change made with the rows that the editor read is saved, and the next version keeps it" | PASS |
| the exercise in the open editor is no longer in the plan | Test: r1136GymPlansReal, "the change is refused as gone, never saved in silence" Words: routineNew. No picture. | PASS |
| the routine in the open editor is no longer in the plan | Test: r1136GymPlansReal, "a rename is refused as gone" Words: routineNew. No picture. | PASS |
| Follow during the read | Test: r1136GymPlansReal, the same title | PASS |
| the line with a screen reader | The iPhone flow finds the line by its spoken name (ios-r1136-02). Test: workoutTabR4, the spoken name of the folder. | PASS |
| gym news read from the bell | Android picture rel-r1136-05. Test: trayClear. | PASS |
| a trainer's reply read in the app | Android picture rel-r1136-06. Test: trayClear. | PASS |
| a second message arrives during the read | Test: trayClear, "a reply that lands during the read keeps its pop-up" | PASS |
| nobody opened the page | Test: trayClear, "the background jobs never take one away" | PASS |
| read off-line | The pop-up part: trayClear. The gym's part: inboxSeenSent, "read with no internet: the gym hears "seen" at the next read that works, one time" (test on build/night-apps-3, green in cloud run 51834730081; the code it tests is the same in bafd26af6 (fresh checker, 26 Dec 2026)). "Seen" goes at the next good read of the messages, not at the moment the internet is back. | PASS |
| a gym reply with the app open raises the red count | Test: noticeAlertsRun, "the red count on the Gym tab goes to the server's count at once" | PASS |
| still works: every other pop-up opens its own page | Test: r1136GymChange, "they open the same page as before" | PASS |
| still works: a plan that is no longer sent keeps its folder | Test: gymPlans, "no longer sent: relabel once, never delete", and the relabel after a change of gym | PASS |
| still works: measurements and diet plans show off-line | Test: r1136GymChange, "no internet keeps the mark and the kept copy" and "a kept copy shows at once, and stays with no internet" | PASS |
| still works: the member's own folders do not change | Test: r1136GymPlansReal, "the member's own folder, a shared link's and one copied from Hevy are the same" | PASS |
| still works: a tab switch does not ask the gym each time | Test: r1136GymChange, "two looks at one read with no tap: one ask", and "asked 1 minute ago and no pop-up" | PASS |
| still works: the desk sees that the member read the message | App half: inboxSeenSent, "read with internet: the gym hears "seen" at once" (test on build/night-apps-3, green in cloud run 51834730081; the code it tests is the same in bafd26af6 (fresh checker, 26 Dec 2026)). Server half: supabase/tests/uat_shop_orders.sql, checks 3c, 3d, 3f, 3h, "RESULT PASS (66 checks)". Two halves, not one walk. | PASS |
| still works: one message pops up once | Test: noticeAlertsRun, "the same notice is never shown twice" | PASS |

## Part 2: alerts-heard

| Scenario | Proof | Result |
|---|---|---|
