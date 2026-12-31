# Verify: challenge-days-right

Checked by a fresh helper that built nothing of this, on 1 January 2027, commit 7a76047ad.
Runs: B = big check 53012472435 (unit, database and browser tests). J = desk and phone run 53004473902. D = files 0236 to 0239 together, with undo, 52970472131. P = pictures of the landed commit. R = the real panel on the real database functions, GREEN to its end: run 53025195265 (1 January 2027, 01:02), with 79 checks of 0236, 54 of 0237 and 34 browser tests in the same run.
In the table, "db 0236 `label`" is a check in supabase/tests/0236_challenge_days_right.sql (the same way for the other numbers). "winners", "replace" and "ready" are apps/dashboard/e2e/challenge-winners, challenge-replace and challenges-ready-uat (.spec.mjs). "unit" is a file in apps/dashboard/test/crm. The browser tests use a pretend server, so where a case needs both sides, both are named. All tests named here are in B.

| Scenario | Grade | Proof |
|---|---|---|
| a workout sent the next morning | PASS | db 0236 `2lateWon`: 3 of 4, the owner looks, the phone sends the 4th before noon, the member is a winner |
| a workout sent after noon | PASS | db 0236 `2tooLate` (no line) and `2lateNumber` (3, goal not reached) |
| the member looks between the end and noon | PASS | db 0236 `1memberMorning` and `1stillEnded` (also with a new challenge that day); app words: apps/mobile/test/shop/boardWords.test.ts "the goal is hit" |
| the owner looks between the end and noon | PASS | db 0236 `1ownerMorning`; winners "between the end and noon"; P f673-winners-before-noon-phone-dark; R picture 6 |
| the first day of a 31-day challenge | PASS | db 0236 `1firstDay` |
| a new challenge starts the next day | PASS | db 0236 `2run` and `2alert` with the next challenge already running; winners "between the end and noon" shows both cards |
| a new phone without old workouts | PASS | db 0236 `5newPhone`, then `5new`: one more day on the new phone, one more in the count |
| a number verified on the new phone joins two entries | PASS | db 0236 `5join`, `5joined` |
| a wrong workout made on the new phone | PASS | db 0236 `5newMoved`, `5newDeleted` |
| a workout on the day of the change | PASS | db 0236 `5newPhone`: a workout of that day is sent and every missing old day still counts |
| a push and a join at the same moment | PARTLY | code only: the row lock in member_board_push. No test runs the two at the same time |
| the same workouts on the new phone | PASS | db 0236 `5back`, `5again`, `5hadAll`, `5hadAllGone` |
| a workout deleted on a later day | PASS | db 0236 `5deleted`; the leaderboard reads the same rows (db 0037 `2gone`) |
| a workout deleted on the same day | PASS | db 0236 `5newDeleted`: the workout of today leaves, one less |
| a workout finished some seconds after the app opened | PASS | db 0037 `15ignored` (same days skipped), `15other` (other days count at once) |
| a workout moved to another day | PASS | db 0236 `5newMoved` |
| a wrong weight put right | PASS | db 0236 `5deleted`: 500 becomes 50, the workout stays |
| a new phone in a paused gym | PASS | db 0236 `5paused` |
| known limit: a phone set up from its own backup | PARTLY | db 0236 `5deleted` shows that days leave when the same key sends fewer. That they come back when the phone has them again is not asserted |
| two phones in use | PASS | db 0236 `3lines`, `3once`, and NEW `9twoPhones`, `9twoPhonesOnce`: each phone reaches the goal alone, one line, days one time (R) |
| the workouts are on two phones | PASS | db 0236 `3both`: different days are added, the same day counts one time |
| two people on one number | PASS | db 0236 `3lines`: two lines for the two people |
| a person known only later | PASS | db 0236 `3same`, `3guard`; words on the line: winners "the owner: the alert, the line on Today" |
| the second entry verifies after the first Give | PASS | db 0236 `3same` (0 waiting), `3guard` (plan has the days one time) |
| the first line was marked by hand | PASS | db 0236 `3guard`, the second person: plan unchanged |
| the other phone after noon | PASS | db 0236 `3otherPhone` |
| a pass member reaches the goal | PASS | db 0236 `4app` (reached, 0 free days), db 0237 `5pass`; app words with 0 name no days: boardWords.test.ts "the goal is hit" |
| the owner sees the pass member | PASS | db 0236 `4lines`, `4alert`; winners "the owner: the alert ..." (no button); P f673-winners-past-phone-dark; R picture 9: 2 reached, 1 waiting |
| a pass and a membership | PASS | db 0236 `4app`, `4lines` (names 7 days, can be given); days on the plan of a member with a pass mark: `4boughtGive` |
| an old pass mark on a paying member | PASS | db 0236 `4app` (7 days), `4lines` (waits); that plan ended one day before the end |
| a pass member buys a membership after the end | PASS | db 0236 `4passGive`, then `4bought`, `4boughtGive` |
| a winner who can not get the days yet | PASS | db 0236 `4honest` (exact words); number not verified: db 0198 own limit `7bothWords` |
| an old panel gives to a pass member | PASS | db 0236 `4passGive`: still open, no message |
| three winners | PASS | db 0236 `1noon`, `8job` (every 10 minutes, also at 12:00), `4alert`; winners "the owner: ..." ("3 challenge winners to check"); P f673-winners-today-phone-dark |
| more members reached the goal than wait | PASS | db 0236 `4alert` (a pass is not counted), `3same` (a second phone is not counted); winners: "5 reached the goal, 3 waiting for you"; P f673-winners-list-phone-dark and f673-winners-bell-phone-dark agree |
| nobody won, or no free days | PASS | db 0236 `4nobody`; no line on Today at 0: winners, last step of the first test |
| the front desk | PARTLY | desk: db 0236 `2today` (0), winners "the desk sees the winners", unit gymAlerts "only the owner is told". A trainer: code only |
| all winners are done | PASS | db 0236 `2byHand`, `2give`; NEW `9alertDone`: the last Give closes the alert (R) |
| the alert could not be made | PASS | db 0236 `2alertFails`, `2run`, `2alert` (one alert) |
| a paused gym | PASS | db 0236 `4paused`, `4onAgain` |
| a late renewal | PASS | db 0236 `4renewed`, `4given`; winners "a winner who renewed after the end"; NEW `9oneYear`: 365 days, not 366 (R) |
| a late verification | PASS | NEW db 0236 `9notVerified`, `9verified`, `9verifiedGive`: no days before the verification, 7 days after it, one time (R) |
| Give when it is still not possible | PASS | db 0236 `4honest` (Give two times, one message), `4waitsNot` |
| two taps | PASS | two Gives one after the other (db 0236 `2give`, `4given`); NEW six Give calls at the same moment in the joined test (R) |
| Give all asks first | PASS | winners "Give all leaves out who got days by hand": question, Cancel, nothing sent |
| A skip asks first | PASS | winners "the owner: ...": Cancel sends nothing, OK skips; server: db 0236 `2skip` |
| it was the reward | PASS | db 0236 `2byHand`, `2undo`; winners: the line says "7 free days given by hand."; P f673-winners-past-phone-dark shows Undo |
| the days have the word "medical" | PASS | winners "the owner: ..." (the box names "Freeze - medical"); unit workoutOffer "F673, for a challenge the reason says nothing" |
| it was something else | PASS | winners "Give all leaves out ...": "No" sends Give; what Give does: db 0236 `2give` |
| Give all with one such member | PASS | winners "Give all leaves out ...": 2 sent, "1 waiting for you" |
| the records can not be read | PASS | winners "Give all leaves out ...": the read fails, a message, nothing sent |
| many workouts on few days | PASS | db 0236 `2days` (4 workouts, 2 days); winners and P f673-winners-list-phone-dark: "12 workouts on 4 days" |
| the same line months later | PARTLY | db 0236 `2daysKept`: the stored number stays after the days are deleted. The list is not read 100 days after the end |
| the owner copies the list for the members' group | PASS | unit challenges "the winners as text to copy" (the whole text), "the copied list says nothing about ..."; winners "Give all leaves out ..." reads the clipboard. R |
| still works: the desk sees the number | PASS | winners "Give all leaves out ..."; P f673-winners-list-computer: number on the page |
| a challenge beside an offer | PARTLY | "Turn on": replace "a workout offer runs too", server db 0236 `6both`. By the form: the question is tested alone (unit challengeReplace), the tap in the form is code only |
| an offer beside a challenge | PASS | db 0236 `6both` (a planned one counts); replace "a workout offer runs too" |
| a challenge without free days | PASS | unit challengeReplace "a workout offer that runs too"; server: db 0236 `2today` names no challenge while one with 0 days runs |
| 7 free days for 12 workouts | PASS | replace "the promise of the gym with its real dates"; server: db 0237 `2list`, `2seven`; R pictures 2 to 4 |
| a big number | PASS | replace "the numbers: 45 is asked in words" |
| the edges | PASS | the same test; server: db 0237 `1n` rows for 365 and 366 |
| a goal nobody can reach | PASS | the same test; db 0237 `1n` rows for 21 and 22; P f673-replace-goal-too-high-phone-dark |
| more than 60 free days in an app of today | PASS | db 0237 `5hundred` (reached, 0 sent); boardWords.test.ts "the goal is hit" (0 names no number) |
| 100 free days are given | PASS | db 0237 `2seven`; NEW `5hundredGiven`: 100 days are added (R) |
| from 30 December | PASS | replace "... with its real dates" (words and dates); a first day 21 days back, whose own workout counts: db 0237 `2list`, `2counts` |
| one day too far | PASS | unit challenges "starts up to 21 days back"; db 0237 `1n` row for 22 days |
| it would be over already | PASS | the same two: unit, and db 0237 `1n` row that ends yesterday |
| a finished challenge used the days | PASS | replace "a finished challenge used the days"; db 0237 `1used`, `1free` |
| what the owner sees first | PASS | replace "the promise of the gym: 7 free days, replaced in one step"; P f673-replace-form-phone-dark |
| replaced with a later one in the way | PASS | db 0237 `2list` and the move case "the case of 30 December"; R pictures 3 and 4: 6 to 19 Feb, with the reason |
| the winners still see their free days before the moved one starts | PASS | db 0237 `2list` (7 free days between the two); the app sees an ended one on its 7th day: db 0037 `9recent` |
| the later one is cancelled | PASS | db 0237 `3cancel` (another later one stays); replace "Cancel the later challenge" |
| a refusal changes nothing | PASS | db 0237 `2refused`, `2nothing` |
| two taps, two devices | PASS | db 0237 `2again`: the second is refused, the list is the same |
| a later challenge was added on another device | PASS | db 0237 `2refused` (CHANGED) and `2changed`; words: replace "Cancel the later challenge ..." |
| the member sees the new challenge | PARTLY | the card: db 0237 `2counts`, R (2 workouts since the first day). The one message: db 0073 `7who` proves it for a plain new challenge; no test reads it after a replace |
| a member who had reached the old goal | PASS | db 0237 `2told`, `2whom` |
| the answer is lost | PASS | replace "the answer is lost after the server did it"; second tap: db 0237 `2again` |
| a moved challenge far ahead is changed | PASS | db 0237 `1far`, `1farther`; unit challenges "a first day that did not change" |
| a new challenge while one runs | PASS | replace "New challenge while one runs"; P f673-replace-new-phone-dark |
| the desk and the trainer | PARTLY | desk: db 0237 `2refused` (OWNER_ONLY), replace "the desk has no Replace". A trainer: code only |
| still works: the new panel before the file | PASS | winners "a server of before" (neither file); NEW winners "the minutes between the two files of the live day" (R) |
| still works: a visits challenge | PASS | db 0223 and 0091 (for example 0223 `2kid`, `2dad`, `3hit`, `4entrants`, `4hitters`) |
| still works: the leaderboard | PASS | db 0037 `4me`, `4phone`, `5ten` |
| still works: a reinstall joins up | PASS | db 0151 `1live`, `1same`, `1alerts`, `3bell` |
| still works: give, skip and mark | PASS | db 0047 `2plan`, `3asha`, `4once`; db 0222 `prize`, `prize undo`; e2e done-another-way |
| still works: the workout offer | PARTLY | counting and giving: e2e offers "J37 workout offer" (10 of 10, 3 days added, one call), server db 0025 (`6 not earned`, `9 desk regive`). The reward line on Today: no test found that reads its words |
| still works: the other alerts | PASS | made and shown: db 0075 `2line`, `4asha`, `5instant`; closed: db 0098, 0222; page: e2e bell-a-uat (6 waiting, each in its own group) |
| still works: turn on, change, turn off | PASS | ready, all tests; P phone-challenges-ready-1 to 5 |
| still works: the other lines of Today | PASS | e2e today-calm, today-calm-rest; P f673-winners-today-phone-dark |
| still works: leaving deletes the numbers | PASS | db 0037 `11gone`, `12now`, `13leftGone` |
| still works: the 62-day clean-up | PASS | db 0236 `5cleanup`; db 0037 `7read`, `7push` |
| still works: the prize messages | PASS | db 0198 own limit `7winners`, `7once`, `7tenth` |
| still works: the message about a new challenge | PASS | db 0073 `7who`, `7line`, `7old` |
| still works: a pause request | PARTLY | unit requestDoneByHand: challenge days do not count as the pause. No test taps Approve after challenge days are on the plan |

## What is not proven

| Scenario | Missing half | Cheap proof |
|---|---|---|
| a push and a join at the same moment | two calls at one moment | a small CI step with two database sessions: hold the row of the member in one, push from the other; assert that the old key gets BAD_KEY and the kept days stay |
| known limit: a phone set up from its own backup | the days come back | 0236 test, part 5: after `5deleted` push the full list again; assert the first count |
| the front desk | a trainer | 0236 test, `2today`: add a trainer session; assert 0. Unit gymAlerts: the same list for 'trainer' is empty |
| the same line months later | the list at 100 days | 0236 test, after `2daysKept`: move the challenge back by 99 days; assert value 4 and days 2 in owner_challenges |
| a challenge beside an offer | the form | replace, "a workout offer runs too": open "New challenge", save, dismiss; assert the same question and nothing saved |
| the member sees the new challenge | the message after a replace | 0237 test, after `2told`: give one member a push address; assert one row of member_push_notes for the new challenge and none for the moved one |
| the desk and the trainer | a trainer | 0237 test, `2refused`: the same call with a trainer session; assert OWNER_ONLY |
| still works: the workout offer | the reward line on Today | today-calm: a gym with one earned reward; assert the line and its button |
| still works: a pause request | Approve after challenge days | 0236 test: an open pause request, Give, then approve; assert that the request was open and the plan got both |

Copy and Give with the real panel on the real database are proved now (R): 7 days on the plan (11 April to 18 April), the message to the 2 winners, the alert closed, the line on Today gone, no mobile number in the copied text, and six Give calls at the same moment that add 7 days one time.

**Result: 95 cases, 86 PASS, 9 PARTLY, 0 FAIL.** The 9 are small: the main half of each is proved, and the table above names the missing half.

## Finds

No serious find. I read the SQL of the money paths (one person on two phones, Give twice, by hand, pass member, late renewal, Give all, replace) and found no path that adds a prize two times without a question or gives it to another person. Give and "by hand" lock the gym first and read the line again after that. A challenge that has ended can not be cancelled, and its days can not be used again, so the same workouts are not paid by two challenges.

1. **Days by hand from before the challenge was made are not asked about.** An owner starts a challenge 21 days back. A member got 7 days by hand 5 days ago, inside the challenge but before it was saved. Give adds 7 more without the question. The text of the requirement says "since the first day of the challenge"; the plan (D11) and the code say the later of the first day and the day it was made. Sure (code). Small. Make the two texts agree. apps/dashboard/src/crm/ui/screens/Challenges.tsx line 632.
2. **The guard for a line marked by hand needs the same first name and the old entry still in the gym.** If the old phone left the gym after the mark, or the two entries have different first names, the server does not see the same person, and Give adds days. The question about days by hand still comes on the panel, if the days were typed on the plan. Suspected from the code, rare. supabase/migrations/0236_challenge_days_right.sql, the last part of _challenge_same_person, line 392.
3. **After "Undo" of a by-hand mark the bell stays quiet.** The alert was closed by the mark and is not opened again. Today and Challenges show the winner again. Sure (code), small. Same file, owner_challenge_prize_by_hand.
4. **Hinglish: English words in the question box.** The owner reads "Nahi, 7 more days de do" and "7 extra days mile". Everywhere else it is "7 free din". Sure (picture f673-winners-question-phone-hinglish). Challenges.tsx lines 777 and 785.
5. **The round buttons cover words while the page is scrolled.** "AI Assistant" and the QR button lie on the line of the pass member and on "Open Members" (pictures f673-winners-list-phone-dark, f673-winners-renewed-phone-dark). A scroll frees them, and at the end of the page nothing is covered. Not new with this change. Sure, small.
6. **Help: "set What counts".** The form shows the three choices (Workouts, Kg lifted, Visits) but not the words "What counts"; they are only read aloud. Sure (picture f673-replace-form-top-phone-dark). deploy/panel/helpArticles.js, challenges-and-leaderboard.
7. **Help: "The owner then gets an alert."** True only when a winner waits. With no winner, or only pass members, there is no alert. Sure, small. deploy/panel/helpArticles.js, challenge-winners-and-free-days.
8. **The picture f673-winners-list-end-phone-dark does not show the button that it is about.** "Copy this list" is far above the screen there, so the check of "nothing covers it" passes easily. A fault of the proof, not of the page.

Pictures: words and numbers agree with each other and with the spec: 3 on Today, 3 in the bell, "5 reached the goal, 3 waiting for you" on the page; the real run says 1, 1 and "2 reached the goal, 1 waiting for you". Plurals are right for 1 and for more. No cut word on a page or in a form. Contrast looks fine in dark and light, seen by eye, not measured.

Help against the code: 12 noon, pass members, "Replace this challenge", 21 days back, Mark as given and the new phone say what the code does, but for finds 6 and 7.

F683: the copied text is the name, the days, the goal, and for each winner a number in the list, the name and the result. There is no mobile number, no plan and no state in it (unit test on the whole text, and the clipboard in the browser test).
