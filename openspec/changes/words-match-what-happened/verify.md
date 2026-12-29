# Verify: words-match-what-happened

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026 00:45, built nothing

Runs: A = 52311252438 (Android round, pictures). U = 52273798018 (unit tests, job mobile, 818 files green). W = 52178994975 (wear build, :forge-phone tests green; GymReading.kt and its test are the same today). Tests are in apps/mobile/test. The app code of U and of b531552d5 is the same but for the What's new text. "Page: code only" = the words and the rule are tested, but no test or picture ran the page in that state.

| Scenario | Grade | Proof |
|---|---|---|
| still works: typed text stays on the Help page, in the floating help button and on Message your gym | PARTLY | Message your gym: A rel-r1145-07 (text stays, Send works again), rel-r1145-08. Help page and floating button: page code only |
| no internet, a message to the gym | PASS | A rel-r1145-07-no-internet: airplane mode, the exact line; U shop/talkOnce "no internet names the internet" |
| the gym server gives no answer in time | PASS | U shop/talkOnce "no answer in time says so, and the second try carries the same once id"; exact line in words/wordsMatchState (message and question) |
| a message that ends in a way the app does not know | PASS | U shop/talkOnce "a removed member, a refusal that the app does not know, and a known one"; words/wordsMatchState |
| a member that the gym removed writes to the gym | PARTLY | Words for message, question and reply: U shop/talkOnce, words/wordsMatchState. That her text stays after this refusal: page code only |
| writing back with no answer | PARTLY | Line and "look first": U shop/talkOnce "Write back with no clear answer". The new read of the conversation: shop/gymMessages reads only the source text. Text stays: page code only |
| writing back with no internet | PARTLY | Line: U shop/talkOnce "Write back with no internet". Text stays: page code only |
| a paused gym | PASS | U words/wordsMatchState (exact line, message and question), shop/askTrainer; the reply uses the same talkErrorWords |
| a question that could not be taken back | PARTLY | Exact line in U words/wordsMatchState; the tap itself only as source text in shop/gymMessages |
| a question that was taken back with a lost answer | PARTLY | Only source text in U shop/gymMessages "a take-back reads the questions first, then speaks" |
| Find my gym while our server fails | PASS | U shop/r1145NumberSearch (503, timeout, slow server give SLOW), words/wordsMatchState. The line ends "in a moment", as the newer plan version-088-joins says; this spec still says "in a few minutes": repair the spec |
| still works: Find my gym on the Welcome and the verify page with no internet | PARTLY | U shop/r1145NumberSearch gives OFFLINE; the line is tested only for the word "internet". No picture of it: A rel-r1134-23 is the join page, with its own offline card |
| sign-in with a number while the gym server is slow | PASS | U shop/r1145NumberSearch "the sign-in with a number: the same" and "an older gym server"; "in a moment", as above |
| a number for the backup while our server fails | PASS | U shop/r1145NumberSearch "a fault of our server is no answer" and words/wordsMatchState (checkProblemWords, which this page uses); "in a moment", as above |
| the help server has a fault | PASS | U words/wordsMatchState "the help box: a server fault never names the internet"; lib/feedback |
| help with no internet | PASS | U lib/feedbackOnce "with no internet the words name the internet" |
| a help question with a lost answer | PASS | U lib/feedbackOnce "sending the same words again after a lost answer keeps the id" |
| a list that could not be read | PARTLY | Exact line in U words/wordsMatchState; the pull with a failed read: page code only |
| still works: the unread count on the Gym tab | PASS | U shop/talkOnce "the unread count stays when it cannot be read" (no internet and slow); shop/noticeAlertsRun |
| still works: a number for the backup in Settings, Backup and restore, with no internet | PARTLY | U shop/r1145NumberSearch gives OFFLINE; exact line and page not seen |
| still works: refusals on Message your gym | PASS | U shop/talkOnce (too many, full), shop/gymTalk "SUSPENDED", shop/askTrainer |
| the switch in Settings | PARTLY | On: A rel-r1145-02-gym-messages, exact line with the gym's name; U shop/noticeAlertWords. Off: no picture |
| the kind in the phone's settings | PARTLY | A rel-r1136-b0-phone-page-on shows the exact text. After an update from an older app: not run |
| still works: the member's own choice for the kind | PARTLY | U shop/noticeAlertsRun holds the same kind id and importance; no update run with the kind switched off |
| still works: Gym news, replies and push while the app is closed | PARTLY | A rel-r1136-05 shows one pop-up of a reply; U shop/noticeAlertsRun "ONE pop-up", same kind and page. Not on an updated app, sound not proven |
| the help box before a question | PASS | A rel-r1145-01-help; U words/wordsMatchState |
| a question with no quick answer | PASS | U lib/feedback "the plain thanks of the help box is no quick answer"; words/wordsMatchState |
| an answer from the help pages | PASS | U lib/feedback, the same test (sentNote gives the text of the help pages) |
| the way to Muscle tips | PASS | A rel-r482-a1c-why-calves-end; U words/wordsMatchState makes the path from the rows of Settings |
| routines from Hevy or Strong | PASS | A rel-74-import-strong-steps, rel-75-import-hevy-steps-and-link |
| an import with no routine | PARTLY | Line, number and 60 "Evening workout": U words/wordsMatchState. The line on the page after an import: no picture |
| badges | PASS | A rel-r1145-03-early-badge (both big days and Early bird) |
| home programs | PASS | A rel-r1145-04-calisthenics (4 days in both lines); U words/wordsMatchState for Home Upper / Lower |
| machine steps in pounds | PASS | A rel-r1145-06-steps-row-pounds; + 5 lb: U words/wordsMatchState (weightStepShown), tracker/r1143Step tests the button (+ 10 lb for 5 kg) |
| the page for machine steps in pounds | PASS | A rel-r1145-05-steps-sheet-pounds: all three facts |
| machine steps on Automatic in pounds | PASS | A rel-r1145-05 (the choice Automatic); U words/wordsMatchState "still works: machine steps on Automatic, and in kilograms" |
| still works: machine steps in kilograms in Settings, Plates and bars | PASS | A rel-r1143-plus-5 (+ 5, next weight 55 kg), rel-f194-f-target-2-5kg (52.5 kg); row: U words/wordsMatchState |
| the first-routine card | PARTLY | U tracker/firstRoutine "Skip is always offered on the card" (the word is "Skip"); no picture of the card |
| still works: the Workout tab of a new member | PARTLY | U tracker/firstRoutine "never twice: Skip or a saved routine leaves the mark"; the tab after this tap: no picture |
| a known fee, then a fault | PASS | U shop/r1145PayNotRead (a fault gives "missed") and shop/r669OrderPaid "a failed refresh keeps the last answer" |
| still works: no fee is known and the payment read fails | PARTLY | U shop/r1145PayNotRead gives "missed"; that the card then shows no line: page code only |
| Pay for this order while the payment server fails | PARTLY | U shop/r1145PayNotRead gives noAnswer; the line and the button are checked as source text only |
| Pay for this order with no internet | PARTLY | U shop/r1145PayNotRead gives offline; the line and the button are checked as source text only |
| an order that the payment server refuses | PARTLY | U shop/r1145PayNotRead gives refused; the line "Ask the desk about this order." is in no test or picture |
| still works: the Plan card when payments are off | PARTLY | U shop/r1145PayNotRead gives null; both sides of the page: code only |
| still works: a paid order stays paid | PASS | U shop/r1145PayNotRead "a paid order stays paid when the next read fails" |
| a workout open since another day | PASS | U words/wordsMatchState "an open workout names its day only when it is from an earlier day" (day, year, place before the name) |
| a past workout being logged | PARTLY | Only source text in U words/wordsMatchState "a past workout being logged never says Started" |
| still works: a workout from today | PASS | A 12-workout-in-progress-card; U words/wordsMatchState |
| photos a year apart | PARTLY | U words/wordsMatchState (exact, both orders); the title and the shared picture with a year between them: not seen |
| still works: photos less than a year apart on the Compare page | PASS | A 58-photo-compare ("1 week apart", 1 and 8 Nov); U words/wordsMatchState (12 weeks) |
| an old reading on the gym widget | PASS | W GymReadingTest: weekday to 6 days, date from 7 days, year; U tracker/r320Widgets holds the words "Last checked" in front |
| still works: a fresh reading on the gym widget | PARTLY | Only source text in U tracker/r320Widgets; no picture of the gym widget (A 132-home-screen-widget is the workout widget) |
| a screen fails while saving fails | PASS | U components/screenErrorBoundary (exact line while a save problem is up) |
| still works: a screen fails and all is saved | PASS | U components/screenErrorBoundary (the old line after the problem ends; "Try again" works) |
| help on the start-up error page | PASS | A ub-04-file-saved-note; U onboarding/startup |
| a Drive restore with one step open | PARTLY | Exact line in U cloud/backupWords (Settings page). On the welcome the app opens with no such line. No Drive restore was run |
| Drive needs a new sign-in | PASS | U cloud/backupWords: the line, and both names are labels on that page |
| Google asks for a new sign-in on the welcome | PARTLY | Line: U cloud/backupWords. The button "Continue with Google": source text only |
| a version with no Google Drive, on the welcome | PASS | U cloud/backupWords "on the welcome: two lines of its own" |
| still works: a Drive restore on the welcome that fails for another reason | PARTLY | Line: U cloud/backupWords. "Restore my backup" stays: source text only |
| bring back my workouts while our server fails | PASS | U cloud/accountWords (exact line), cloud/cloudCopy "a full bring-back waits and there is no internet" |
| a bring-back that fails on the phone itself | PARTLY | Exact line in U cloud/accountWords; no test makes this fault |
| still works: the welcome after a sign-in that brings the workouts back | PASS | U cloud/restoreChoice R-942 (3 workouts back, no question); A rel-r998-1-welcome-back ("Your 12 workouts are back", with a made-up WhatsApp answer) |
| still works: the line under the account in Settings, Backup and restore | PASS | U cloud/accountWords "says what is true now, most urgent first"; cloud/cloudCopy |
| still works: Delete my account while our server fails | PARTLY | Exact line in U cloud/accountWords; cloud/deadAccount runs only "a copy does not stop", not "no answer from the server" |
| a file with the new name | PASS | U tracker/phase4Plans "opens the old and the new inside name" |
| still works: files for older apps | PASS | U tracker/phase4Plans: the file still has the old name inside and version 1, which the code of v0.86.0 asks for; A 97-share-file. Not opened on a 0.86.0 phone |
| a file that is no routine file | PASS | U tracker/phase4Plans, exact line |

## Screen finds

| Screen | What | Picture | Bad: high/middle/small |
|---|---|---|---|
| Coach | The row of quick buttons ("Next workout", "Log workout") is cut through the middle of the words by the typing bar; "Ask your coach anything" is cut in its box too | A rel-r795-f-first-routine | middle |
| MettleUp could not start | "Details" shows words for developers: "Call to function 'NativeDatabase.execAsync' has been rejected" | A ub-04-file-saved-note | small |
| Import from Strong | The title "Bring your Strong history in" touches the right edge of its card | A rel-74-import-strong-steps | small |
| Plates and bars, in pounds | The choices and the value say "2.5 kg" to a member who uses pounds; the line below explains it | A rel-r1145-05, rel-r1145-06 | small |
