# Verify: join-no-dead-ends (R-1298)

Written 26 Dec 2026 by a fresh helper that built nothing. The release commit 66f92b20d ran again on the phones: Android 51920173147 and 51920174798 (settings of a real phone), iPhone 51920518882 and 51920515698.

Runs:
- **CI** = 51904015808 on 60116dc7d, read: ended, green, job "mobile" green.
- **Android** = 51901529828 (part u1140 and others), **iPhone** = 51901554318 (ios-r1140), both on e9be862f6. The result of these runs comes from the brief; their pictures were opened and read here.
- Commits fb081beb2, 36c86afa9 and 60116dc7d came after these phone runs. What only they changed is never claimed from a picture.

How to read it. "Test" = the body of the test was read, and its file is in the green CI run. "Source test" = a test that only reads the text of the code; it never gives PASS alone. "PARTLY" names what has no proof yet; "NOT PROVEN" = only a source test, or nothing. The sign-in and its answers on the phones are made up by the test build.

Test files: before = test/onboarding/joinBeforeRelease.test.ts; again = test/shop/joinFindGymAgain.test.ts; words = test/shop/joinTrueWords.test.ts; kept = test/onboarding/keptProof.test.ts; ask = test/onboarding/findGymAsk.test.ts; address = test/cloud/address.test.ts.

**Second grading, 26 Dec 2026.** Rows that were open were graded again with new tests of commit 5de45da48 (the app code of 926c26ace, plus tests and two exact spec sentences). "Drawn" = the test draws the real page with test/helpers/draw.ts, taps it and reads its words; native parts, the phone's storage and the answers of the servers are made up; the look of the page is not proven by it. Quick check 51912803307 (on 1938c1c07) ran drawnSignIn, drawnJoin, address, d46Outbox and launchLink. The full code check 51920083887 ran every test named here with the app code of this release: green.

## find-my-gym

| Scenario | Proof | Result |
|---|---|---|
| the search fails after her message | Drawn, drawnFindGym, "the gym search was too slow" and "the number check gave no answer": her next tap with the same number searches again and opens no WhatsApp. Green in the cloud: 51920083887. | PASS |
| another number | Test again, "another number, no number and another account need a new WhatsApp" (no proof is given for it) | PASS |
| the server refused the proof | Drawn, drawnFindGym, "it is old" and "it was used five times": it is dropped, the words name the button "Verify with WhatsApp", and that button opens WhatsApp. Green in the cloud: 51920083887. | PASS |
| the phone closes the app during WhatsApp | Drawn, drawnFindGym, "she opens "Find my gym" again: the waiting card shows, and the same check goes on with her number" and ""Start again" on that card opens the form with her number in the box". The card itself does not print the number; the sentence of the spec was made exact. Green in the cloud: 51920083887. | PASS |
| another person on the phone | Test again, "another account (u2) never sees her number, and the record goes", the same with no account, and "a finished check, a sign-out, an erase and Leave gym remove it". Test kept, "an erase drops both proofs" and "a sign-out drops both proofs". | PASS |
| the code is too old | Drawn, drawnFindGym, "too old" and "too many messages": "Start again" is the one big button; no code and no "Open WhatsApp" (all words of the page are read). Green in the cloud: 51920083887. | PASS |
| a wrong number | Drawn, drawnFindGym, "a wrong number: the code and "Open WhatsApp" stay, and the same code still works". Green in the cloud: 51920083887. | PASS |
| still works: Connect your gym, verify pop-up, sign-out, erase, Leave gym | Drawn, drawnFindGym, ""Verify with my phone number" on the Gym tab opens it, and her gym is found", "the pop-up "Verify your gym membership" opens it, and her gym is found" and "Leave gym: the running check, her number and the proof go; the next page starts empty". Sign-out and erase: test kept. The page "Connect your gym" is now the card on the Gym tab. The test offers the pop-up by hand: no code of the app offers it now. Green in the cloud: 51920083887. | PASS |
| still works: phone backup list | Test test/backup/backupCoverage.test.ts, "AsyncStorage keys, saved stores, the key-value store and SecureStore"; the key of the kept wait stands in its list of what is left out, with the reason. | PASS |

## join-start

| Scenario | Proof | Result |
|---|---|---|
| a returning gym member signs in with no gym link | Test before, "the store names the account first: the page stays while the copy is on its way". Pictures rel-r1298-01-welcome-back (Google) and ios-r1298-01-welcome-back (Apple): "Welcome back, Priya", 3 seconds after the account is known. | PASS |
| a new member signs in with no gym link | Drawn, drawnJoin, "a new member with no gym link: no question before the answer, then they open one time and never jump back". Green in the cloud: quick check 51912803307. | PASS |
| the copy of the workouts does not come | Drawn, drawnSignIn, ""Try again" and "Continue without waiting" show on the page, and no line says to sign in later" and "with no internet too: the line says why, and changes when the internet is back". Green in the cloud: quick check 51912803307. On iPhone the line names Apple's own button: drawnSignIn, "R-1299: with Apple the line names Apple's own button, and that button tries again". | PASS |
| the workouts take longer than 15 seconds | Drawn, drawnSignIn, "the account is known and the server is slow: after 15 seconds the page says that it looks for her saved workouts" and two "never" cases. Green in the cloud: quick check 51912803307. | PASS |
| "Try again" on a very weak signal | Drawn, drawnSignIn, "the wait starts again: 15 more seconds, then the card with "Start a workout" comes again; the ended request lets a new one start". The end after 30 seconds: test address, "no answer in 30 seconds: the request ends, so "Try again" can start a new one". Green in the cloud: quick check 51912803307. | PASS |
| the sign-in gets a busy answer | Test address, "the second try goes to the own address of Supabase, one time, and its answer counts" and "no answer in 10 seconds there: the second try ends, and the first answer stands": a sign-in refused because of the number of calls is asked one time at the direct address. Green in the cloud: quick check 51912803307. | PASS |
| the slow sign-in answers during setup | Drawn, drawnJoin, "she stays on her setup step, and her typed name stays" and "the answer comes while she is still on the name: the same step, and not the name of the account". Green in the cloud: quick check 51912803307. | PASS |
| the app was closed before the workouts came | Drawn, drawnJoin, "the app was closed before the workouts came: "Try again" shows, not the setup questions" and its "never" case. Green in the cloud: quick check 51912803307. | PASS |
| a gym code comes while she signs in | Drawn, drawnJoin, "a gym code comes after her tap on the sign-in button: the join page of that gym opens, not the questions". Green in the cloud: quick check 51912803307. | PASS |
| sign-in with a gym code | Test before, "with a gym code the join page comes at once, as before". Flow uat-join-signin-order (STEP other and noname) and its iPhone copy: green, the join page opens after the sign-in. | PASS |
| setup with no gym | Test before, "never says \"You joined\" without a gym" | PASS |
| verify later with a typed name | Drawn, drawnJoin, ""Verify later" with a typed name: the app is set up with that name, and nothing is joined" (the first name is read, as the design says). Green in the cloud: quick check 51912803307. | PASS |
| she wants another gym | Pictures rel-r1298-03-other-ways and ios-r1298-03-other-ways: "Scan the poster at your gym" and the box for the gym code | PASS |
| she goes back | Drawn, drawnJoin, ""Not your gym?", then Back: the page of her gym again, with the name that she typed". Green in the cloud: quick check 51912803307. Flow uat-join-signin-order (STEP other), green on both phones. | PASS |
| she wants no gym | Drawn, drawnJoin, ""Continue without a gym", also after she typed a code: no gym is kept, and the setup goes on with no gym". Green in the cloud: quick check 51912803307. Pictures rel-r1298-04 and ios-r1298-04. | PASS |
| a second QR while the first check waits | Drawn, drawnJoin, "a check for gym A waits and nothing is joined: the tap ends it, and the check of gym B starts with the number that she typed". Green in the cloud: quick check 51912803307. | PASS |
| a join on its way | Drawn, drawnJoin, "never: gym A is joined already: the tap for gym B does not stop it". Green in the cloud: quick check 51912803307. | PASS |
| the internet comes back | Drawn, drawnJoin, "the internet comes back: the line "No internet" on the page goes by itself" (the join page). The words of a refusal stay: test before, "negative: still offline, no answer yet, no line, or the words of a refusal". Green in the cloud: quick check 51912803307. | PASS |
| "Try again" with no internet | Drawn, drawnJoinMore, "the page says that she is signed in with no internet, and the line changes by itself when the phone is online again" (the whole welcome page; only the made-up phone goes offline and online, and the page hears it by itself). Green in the cloud: 51920083887. | PASS |
| a search fails after her WhatsApp | "Welcome back": test kept, "M1: ... gives no answer: the next tap searches with the same proof, with no second WhatsApp". Phone number page: Drawn, drawnJoinMore, "the server was too slow" and "there was no internet": her next tap with the same number searches again and opens no second WhatsApp; and "never after 15 minutes: WhatsApp is needed again". Green in the cloud: 51920083887. | PASS |
| the phone closed the app during "Find your gym" | Drawn, drawnJoinMore, "ios" and "android": she opens the app again, "Find your gym" opens and the same check goes on to her gym. Green in the cloud: 51920083887. | PASS |
| a slow server | Test words, "no server reached: OFFLINE; too slow, or stopped by the server: SLOW; another error: OTHER", "the words", "phone sign-in: OFFLINE only when no server was reached, also through the older search", "the check start: our own 15 seconds are SLOW, no server at all is OFFLINE", "check-in: a server that answered slowly is not \"Your phone is offline\"" and "a server that answered with an error never reads \"No internet\"; the retry still sees no answer" | PASS |
| too many tries for one number | Test findGym, "F465 negative: too many tries of one number keep their own words, and an unknown refusal is \"try again\"" (at least an hour, and the front desk). Test before, "Settings (no gym there) says the limit without the front desk". | PASS |
| camera refused, no gym | Drawn, drawnJoinMore, "no gym, she refuses the camera" (also for good): the card speaks about joining, and "Type a gym code" opens the box for the code. Green in the cloud: 51920083887. | PASS |
| camera refused, in a gym | Test words, "negative: in a gym the check-in words stay" | PASS |
| the workout summary | Drawn, drawnJoinMore, "the gym icon offer waits while the summary is open, and comes on the next main page". Green in the cloud: 51920083887. | PASS |
| two members, one number | Test test/shop/verifiedNote.test.ts, "the card says what the Gym tab says, and who can help"; the words say that more than one member has the number and to ask the desk for an own number. | PASS |
| still works: gym link sign-in, phone number sign-in, restore from backup | Gym link sign-in: flows uat-r1140-link-late and uat-join-signin-order, green; pictures rel-r1140-01 and ios-r1140-01. Sign-in with a number: flow uat-rel-f203-phone-sign-in (part u203). Restore: flow uat-rel-r1054-restore (part u942). Both are in the whole Android round 51920173147 and 51920174798, both green. | PASS: u203, u942 |
| still works: Verify later, returning member | Pictures rel-r1298-05-name-asked and ios-r1298-05-name-asked: after "Verify later" the gym still waits ("Verify your number anytime on the Gym tab to join {gym}"). Pictures rel-r1298-01 and ios-r1298-01: her name stands on "Welcome back" (Priya Sharma). | PASS |
| still works: held join | Drawn, drawnJoin, ""Not your gym?" while a join is held: the held join, its check and the code go". Green in the cloud: quick check 51912803307. | PASS |
| still works: retry rules, check-in, gym messages | Test words, "a server that answered with an error never reads "No internet"; the retry still sees no answer" and "check-in: a server that answered slowly is not "Your phone is offline"". Drawn, drawnJoinMore, "the phone is offline" and "the server answered with an error": the messages of before stay on the page, and a line says so. Green in the cloud: 51920083887. | PASS |
| still works: join verify page, number sign-in, wrong number | Drawn, drawnJoinMore, on both pages: "the code is too old" and "too many messages": the card has "Start again" only, and it opens the form; and "a wrong number: the card stays with its code and "Open WhatsApp"". Green in the cloud: 51920083887. | PASS |
| still works: check-in scanner, notification question | Drawn, drawnJoinMore, "in a gym, she refuses the camera: the check-in words stay", "in a gym with the camera on: ... the poster opens the check-in" and "the notification question waits while the summary is open, and comes one time on a main page". Green in the cloud: 51920083887. | PASS |

## The page after a sign-in with no workouts yet (R-1299)

Graded 26 Dec 2026 by a fresh code reader that built nothing, on the release commit 66f92b20d. The code check 51920083887 ran these tests: green. "Real database" = the sign-in, the copy and the setup of the app run on a real database; the servers are made up.

| Scenario | Proof | Result |
|---|---|---|
| the slow sign-in answers during setup, and she has a saved profile with a gym | Drawn, drawnJoin, "she has a saved profile with a gym: "Welcome back" takes the place of the questions, and her new answers are not used" | PASS |
| the app was closed when "Welcome back" came | Drawn, drawnJoin, "the app was closed at that moment: it opens on "Welcome back", not on the kept answers" | PASS |
| she continues without waiting | Real database, comeByThemselves, "the internet comes back, and her workouts and her saved profile are there with no tap" (Android with Google, iPhone with Apple); the line: drawnSignIn; on the phones: uat-join-signin-order and ios-join-signin-order | PASS |
| the internet comes back while she still answers the questions | Real database, comeByThemselves, "the internet comes back while she still answers the questions: her saved profile stays the one that counts" (both phones) | PASS |
| a sign-in with the WhatsApp number, and the app is closed before the setup is ready | Real database, comeByThemselves, "the app closed before the setup was ready: new answers do not take its place". The test clears the memory in place of a real restart | PASS |
| the iPhone line names the button of the page | Drawn, drawnSignIn, "R-1299: with Apple the line names Apple's own button, and that button tries again"; no internet: "signed in, then the internet goes before the workouts come: the line says that there is no internet" | PASS |
