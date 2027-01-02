# Other time lost (not faulty tests)

Delays that were not a faulty test: cloud machines, release paperwork, process mistakes. Faulty tests have their own file: `time-lost-to-faulty-tests.md`. This file was `running-log.md` until 15 Dec 2026.



## 2 Jan 2027 (00:00 to 03:50 IST): the night of the video button and the Gym feed tests, main chat
- No release and no live step was late. The video button (R-1437) came to main at 01:57 with all tests green.
- FAULTY TESTS, in time-lost-to-faulty-tests.md: TF-684 (run 53182107269, 30 minutes) and TF-686 (run 53182409729, 5 minutes). Run 53183510023 (10 minutes) had one more wrong step of the same picture script; its row comes with its repair. TF-681 (run 53156861534, 293 minutes) began on 1 January and is counted there.
- PROCESS, no red run: the plan for one test report of the Gym feed had a gap. A member can share only with a plan at the gym and a proven number, and the plan did not say so. The test report waits for the owner's answer.
- PROCESS, no cost: a chat wrote a file into the folder of the live gym guard with a shell command, and the guard did not stop that write. The live tool was not changed. It goes to the weekly review of 5 January.
- FAULTY TEST, 22 minutes: run 53195145073, the landing of the system map (TF-685). The cause is proven now (Mobile chat, 03:49): a fixed wait was too short on a slow machine. Three tests are repaired (6125b7465); the repair lands with the Gym feed. The system map is not on main yet.
- REAL BUG: F690, small and old. After a wait ends, the big orange button tells a screen reader only "busy" and not its name.
- FAULTY TESTS, 40 minutes together: TF-689 (run 53212213804) and TF-690 (run 53212277174), Mobile chat, 05:49. Both parts run outside the whole round. Two changes of 31 December (R-1425 and F671) broke them, and nobody ran them then. The test app check of 2 January asked for them.
- FAULTY TEST, no time lost: TF-691 (run 53222867091), Mobile chat, 06:30. The repeat of the real feed test touched the tab Shop and not the row under it. Repaired before the whole round.
- FAULTY TEST, 15 minutes: TF-693 (run 53226942478), Mobile chat, 06:41. A new test knew only the Indian way to write a big number. Repaired, and the laptop runner counts like the cloud machine now.
- FAULTY TEST, 15 minutes: TF-694 (run 53244531938), Mobile chat, 09:32. A stand-in in one feed test did not know the name of a post. Repaired. I had run 4 of the 15 feed test files before the push; now all of them run first.
- PROCESS, 6 minutes: TF-692 (run 53222831433), Mobile chat. A check commit brought 8 old commit titles with no card number. The app tests in it were green.
- FAULTY TESTS, 14 minutes together: TF-687 (run 53183510023) and TF-697 (run 53237423142), Admin chat. Three wrong steps of one picture script, in two rounds. All are repaired. Nothing waited for these runs.
- PROCESS, 2 minutes: TF-698 (run 53238959318), Admin chat. A name that no code used any more stayed in one file, and the build refused it. Repaired in the next commit.
- Stops next time: a test that waits for the app waits until the loading parts are in, and not for a number of turns (as the repair of TF-527). A plan for a live test names what the server asks first.

## 1 Jan 2027 (00:04 to 01:10 IST): the new year broke a test, and two quick checks of my own work were red, Mobile chat
- No release and no live step was late.
- FAULTY TEST, 13 machine minutes: run 53017861309 (the robot's landing of the system map). Since midnight a test of "Share as text" waited for "(9 Oct)", and the app rightly writes "(9 Oct 2026)" for an earlier year. TF-654. It would have stopped every landing of this night; the repair (84b83276c) went to the Watch chat a few minutes after it was found.
- PROCESS, 16 machine minutes: run 53018855874, the sixth quick check of the Gym feed. The new iPhone test was on none of the lists.
- PROCESS, 7 machine minutes: run 53023815665, the app package. Three fault rows named a commit of another branch as their lock. The same kind as TF-608.
- PROCESS, 15 machine minutes: run 53025767093, the seventh quick check of the Gym feed. The same three rows, the new iPhone test had no line in the verdict step, one reason stood one line too low, and one help sentence of the challenge days got lost in a join. All tests of the member app were green.
- CLOUD, 4 machine minutes: run 53021386470 (Admin's try-out of the challenge days). The store of the test database refused the download ("Data limit exceeded"). Admin pushed it again at 00:46.
- REAL BUG: none that a member would meet. The lost help sentence was found before main.
- Stops next time: my push script runs the check of the lock commits, the fault lint of each changed phone flow and the list test of the iPhone names before the push.

## 1 Jan 2027 (31 Dec 23:34 to 1 Jan 01:00 IST): slow start of the cloud and one list that was too long, exercise films chat
- No release and no live step was late. None of the five cloud runs of this chat was red.
- CLOUD, about 9 minutes of waiting: run 53013676725 (one film) was asked for at 23:34 and its first machine started at 23:44. GitHub reported no problem at that time. The four later runs started within 10 seconds.
- PROCESS, 0 machine minutes, about 20 minutes of waiting: the test of the older films did not start at 00:08, because its list had 158,918 letters and the start of a cloud run takes 60,000. Twelve changed tools travelled inside the list. They went to the test branch first, and then run 53021437456 was green.
- FAULTY TESTS of this date are in time-lost-to-faulty-tests.md: TF-652 (27 machine minutes) and TF-653 (28), both of the Mobile chat, no app fault.
- NOT READ by this chat: four more red runs of this night belong to other chats: 53017861309 (landing of the system map), 53018855874 and 53023815665 (quick checks), 53021386470 (try-out of the challenge days). The chat that started each run adds its cause here.
- REAL BUG: none in the runs of this chat.
- Stops next time: the script of the film tests pushes the changed tools first and then sends only the list (pose_after_push.sh).

## 31 Dec 2026 (14:36 to 15:40 IST): a green landing was tested again 3 times, 66 minutes (no fault of a test)
- PROCESS, no red run. land/gate-same-files was green at 14:35 (run 52933523908). The robot tested it again in runs 52936577859, 52939857942 and 52942750236, all green, 22 minutes each.
- Cause, read in scripts/ci/land.py: tracker lines came on main with "[skip ci]". GitHub starts no check for such a commit, so the robot found no green main. It looked past the fix-me list only.
- Repair: the robot looks past a commit of papers only that asked for no check (a04ce135f, 10 small tests; goes to main with the next app landing). Until then: no push to main while somebody lands, or papers without "[skip ci]".
- Also my fault: I guessed the cause two times and told it to the other chats before I read the robot's code.

## 31 Dec 2026 (about 09:00 IST): why the Android phone tests are slow, measured by the Blood research chat
- PROCESS, no red run. Last 40 finished runs of qa-device.yml: short runs build 19 min (15 of 34) and slowest phone 39 min; full runs slowest phone 170 min.
- Causes: a fixed 10-second pause before almost every flow (about 4 min of run 52883702962, about 12 min of the slowest full group); the report job reads old runs again (161 s in that run); uneven groups (108 to 170 min in run 52691889026, and 5 parts in one 75-min piece in run 52861970745); the app build keeps no finished steps (938 of 938 run).
- OPEN: the owner chooses which fixes are planned. Savings are estimates until a cloud run proves them.

## 31 Dec 2026 (00:00 to 03:30 IST): the night of three landings for the evening step, main chat
- No release and no live step was late. The first landing (calm Today page, free offer numbers) came to main at 03:23, about 2.5 hours later than planned.
- FAULTY TESTS, in time-lost-to-faulty-tests.md: TF-622, two red whole runs of the first landing (52810081702, 49 machine minutes of red parts; 52822100047, 31), and TF-623, a try-out of the look at the database (52822882697, 1 machine minute, 6 minutes of waiting).
- REAL BUG, 20 machine minutes, found before main: run 52805486865, the whole run of the new gift rule (30 Dec, 23:14). On a small Android phone, in Hinglish, the Google Play button of the page "Get the app" ended 24 points under the first screen. Repaired in e21915552; the next whole run (52814635587) is green.
- PROCESS, 8 machine minutes: run 52839079890, the quick check of the second landing. Two join commits change a test file, but their titles named no row. The card of R-1424 names both commits now.
- PROCESS, about 35 minutes of waiting: one push of a try-out branch did not go up, because one check on the laptop took more than its limit of 10 minutes. The same tests ran on a build branch.
- Stops next time: a change of the pretend gym server runs all browser tests in a try-out before the landing; each join commit names its row in the title; the slow laptop check is measured in the weekly review of 1 January.

## 31 Dec 2026 (03:37 to 04:21 IST): one red quick check of the phone repairs, Watch chat
- PROCESS, 7 machine minutes and about 40 minutes of my own work: TF-624 (run 52849748109). The rule of 29 December, that a new test may not read our code as text, came into the branch with the join of main, and I did not ask it at home. All tests of the app were green.
- No release and no landing was late. REAL BUG: none.
- Stops next time: the quick check asks this rule at home, in 7 seconds, before it pushes (e43111248). The three newer tests draw the page or call the code now.

## 30 Dec 2026 (04:22 to 04:45 IST): two red quick checks of three small desk batches, Admin and HQ chat
- PROCESS, 15 machine minutes and about 25 minutes of waiting. No release and no landing was held up.
- Run 52631526494 (TF-598): the list of counts that are never 1, a hidden name used by no test, and a button that could stay grey. Run 52633990833: only the three work cards were missing; all tests were green.
- REAL BUG: none that a user would meet. The grey button is written in a safer way now.
- Stops next time: my push script runs the five cheap checks at home before the push (browser test lint, grey buttons, hidden names, cards, fault log).
- TF-607, PROCESS, 10 machine minutes: run 52664110961, a try-out of the daily alert. Two word rules rightly stopped my own new lines; the words are right now. In the same run the time test of a big gym asked before the database had counted its 120,000 rows; it counts them first now (19c4635d7, row TF-610).

## 30 Dec 2026 (04:03 to 05:36 IST): two red quick checks of two server batches, Websites chat
- Run 52628434137 (R-1416): CHECKER, 9 machine minutes. Our guard for old words read a price writer inside a test as a text to look for. TF-597, in time-lost-to-faulty-tests.md. Repaired in 3bf56e421, with a test.
- Run 52632864433 (R-1416 and R-1418 together): PROCESS, 10 machine minutes (TF-599). The test was right: three new Hinglish lines translated words that only the server had, not the panel. Repaired in 42c3fe69f.
- Cost: 19 machine minutes and about 1 hour of waiting. No release and no live step was late.
- REAL BUG: the three Hinglish lines, found before main.
- What stops it next time: the push script of the Websites chat runs the guard for old words and the dictionary test (6 seconds) before each push.
- Run 52661437675 (30 Dec, 07:46; the websites with the news of the evening): PROCESS, 7 machine minutes (TF-608). All page tests were green. The list of test faults was red: a row that came with the news named a commit of a branch that is not on main yet. The row now says that its own card owes the lock. Next time: the push script of the Websites chat stops when a new row names a commit that is not in the branch.

## 30 Dec 2026 (10:59 to 11:36 IST): paperwork held the tag of 0.89.0, main chat
- All tests of 0.89.0 were green at 10:59. The tag came at 11:36. No release day was missed.
- PROCESS, 8 minutes: the release tool stopped because 7 cards named old run numbers. The rehearsal of 10:38 did not look at that.
- PROCESS, about 19 minutes: the release tool did the same long check that the rehearsal had passed 40 minutes before.
- PROCESS, about 20 minutes of one push, nobody waited: the main chat typed a wrong branch name (check/release-no-paper-stop). Its push script takes the front part off now.
- Fix (owner, 30 Dec, "We made them, we can change them"): old run numbers are notes, the long check is not done twice within 30 minutes, a red iPhone run does not stop Android, an old owed lock only warns (R-1050, land/release-no-paper-stop).

## 30 Dec 2026 (04:30 to 07:30 IST): audit batches 2 and 3 of the phone app, Watch chat
- Faulty test, 6 minutes of 1 cloud machine, nobody waited: TF-600 (run 52632861979), in time-lost-to-faulty-tests.md.
- Red on purpose, tests before the repair: runs 52627110172 (R-1301) and 52633714404 (R-1302). Only the tests of the plan were red.
- WAITING, 15 minutes for 1 push: the push of the last papers of 0.89.0 had the disk. The review and the code of batch 3 were done in that time.
- PROCESS, 16 minutes of 1 cloud machine: TF-605 (run 52654265094). An old test pinned a line that my join changed. The same check runs on the laptop before a push now.
- PROCESS, about 2 hours of my own work: 3 repairs of batches 2 and 3 stood already on my own waiting branch. Now I look at my waiting branches first.
- REAL BUGS: the ones that these batches repair; no new one came from a red run.
- PROCESS, 8 minutes of 1 cloud machine, evening of the same day: TF-614 (run 52745208578). The help texts were one letter too long after the join with main. The letters are counted after each join now.
- Next time: a test of a kept answer changes the line before the time in which the next try runs.

## 30 Dec 2026 (00:00 to 05:05 IST): the last night of 0.89.0, main chat
- 0.89.0 was on main at 05:05 (afbb1c765), in time for the release list of 08:00. No release was late.
- FAULTY TESTS, in time-lost-to-faulty-tests.md: TF-591 (run 52557970816, two old tests did not scroll far enough at the big text size), TF-594 (run 52597486618, 55 minutes, the no-internet test knew one of two correct messages).
- REAL BUG: TF-595 (runs 52557974669 and 52617818602, about 75 minutes of one Mac): on an iPhone with a dead line, "Check in" says "Your phone is offline" in place of "We could not reach the gym". The test was written on 24 Dec and nobody ran it before its change went out. Repair: first job after the release (R-1142).
- PROCESS: the iPhone group "join" ran 11 trials on one Mac for 5 hours; every other group was done in 2. Fix: the group goes on 3 Macs by measured minutes (972bb5a24, tests green on the laptop, cloud proof still to come).
- PROCESS, about 8 minutes: the main chat's push ran beside the release push (04:48 to 04:56). Its waiter read only board lines with "-> all". Fix: the waiter also looks for a running git push.
- PROCESS, short checks of the audit batches, nothing of the release waited: TF-596, TF-597, TF-598, TF-599, TF-600.
- Stops next time: a new iPhone test runs one time before its change lands; a long group is seen by its minutes, not at the end of the night.

## 30 Dec 2026 (00:30 to 05:08 IST): the last tests of version 0.89.0, Mobile chat
- The version reached main at 05:08. The first plan was 05:45, so nothing was late.
- Faulty tests, no app fault: TF-591 (two parts at the big text size) and TF-594 (phone conditions), in time-lost-to-faulty-tests.md. TF-594 is repaired on lab/checkin-offline-test and lands after the release.
- REAL BUG, small, iPhone only: TF-595, runs 52557974669 and 52617818602. With a dead internet line the check-in page says "Your phone is offline" in place of "We could not reach the gym". The button stays and nothing is lost. Repaired in 0.89.0 (R-1142, 13a0d5897 and 213d69509), because the release check does not let a fault of a card of the version pass. That costs both whole phone rounds one more time, about 3 hours.
- PROCESS, about 7 minutes of 26 phones: a lab push without [skip ci] started a try-out by itself; stopped by hand. PROCESS, about 8 minutes: the push check refused a new flow, because its small guards were not run on the laptop first.
- PROCESS: 11 new parts are not in the whole phone round, so the release check wants them alone on the commit of the release. I saw that only at the release check of 05:32.
- CLOUD, 29 Dec, TF-602, run 52505652336: one cloud Mac had no safe connection to the internet (ios-gate-qr), and Apple's test shop gave no prices to one phone (ios-r899-plus). No app fault.
- PROCESS, about 80 machine minutes, nothing waited for it: TF-604, runs 52650911082 and 52651132982. The part u1405real was started without the small server that it needs. The release check named the run in that way and could not count the right one; repaired in R-1293 (ba78bb46aee54db755d688da2da94f7d54d49dae).
- CLOUD, about 30 minutes: TF-609, round 52653411115, part h and part h3. The cloud phone's own Bluetooth app stopped, and its window lay over the rest timer. No app fault. Only these two parts run again (52677066640).
- Stops next time: a phone test that is written but never run may not stay open when its change goes into a version. A flow that scrolls is tried at both sizes before a round. A changed flow goes through the flow guards on the laptop before its push.

## 29 Dec 2026 (16:55 to 17:38 IST): the next gym panel landed later, Admin and HQ chat
- Faulty test, 30 machine minutes on 1 phone, and about 40 minutes of waiting: TF-582, in time-lost-to-faulty-tests.md.
- REAL BUG: none that stops the desk. Rows of the page More move when the server answers; that is a small thing for later.
- No release was late: this panel is not in the step of this evening.

## 29 Dec 2026 (15:26 to 15:56 IST): a slow download server stopped one part of the browser tests of the gym panel, Websites chat
- Run 52495125385 (main 3cf56f6f1): "journeys (1 of 4)" was stopped after 30 minutes. 264 tests were green, the last 20 had no time. No test failed (TF-580).
- CLOUD, 30 machine minutes and about 20 minutes of waiting. Only the two red parts ran again. The live step of the evening was not late.
- Cause: the download server for Ubuntu system parts gave 30 kB per second, so the install of the browser took 14 minutes. The install script knew a server that does not answer, but not one that answers slowly.
- My first line on the board said "a slow machine". That was a guess; the clock times in the log showed the real cause one minute later.
- Fix: each way of the install has a limit of 3 minutes, then the next way runs (574fb567d, with a self-test).

## 28 Dec 2026 (09:50 to 11:45 IST): the first tries of the iPhone member reset proof, Mobile chat
- No release and no landing was held up. The whole check of 0.88.0 went on beside it.
- PROCESS, about 40 minutes of waiting, no phone and no Mac: (1) the push check on the laptop refused my new flows two times (they stood in no list, and a test had no step); (2) my commit had the mark [skip ci], so the quick check in the cloud never began; (3) the quick check 52226757601 was red, because the three flows were missing in the map IOS_TRIAL.
- Faulty test, 49 minutes: TF-534, in time-lost-to-faulty-tests.md.
- REAL BUG: none found by a red run in these hours.
- Stops next time: a new iPhone flow has 3 places: the whole-run allow list, the map IOS_TRIAL in flows_to_check.py, and a step of ci.yml for a new test file. A commit that goes to check/ never has [skip ci]. Before a new flow types on an iPhone page, look how the older flows close the keyboard there.

## 28 Dec 2026, 09:39 IST: one part of the browser tests of the gym panel ran into its time limit, Websites chat
- Run 52218117799 (check/gym-choices-stay, Watch chat): "journeys (1 of 3)" was stopped after 30 minutes with 376 of 405 tests done. No test failed. No landing and no release was held up; that part ran once more.
- PROCESS, about 55 min of waiting for the Watch chat (30 min, and about 25 min for the second run).
- Cause: the list of tests grew, and the number of parts stayed 3. On the four runs before, a part took 18 to 25 of its 30 minutes. One slow machine was enough. Nobody looked at the minutes of a part that was green.
- Fix: 4 parts in place of 3 (R-1068), the limit stays 30 minutes. A part then holds about 300 tests in place of 405. The part that joins the pictures reads the number of parts from their names, and a test refuses fewer than 4 parts.

## 25 to 28 Dec 2026 - a small HQ fix waited for its push place, and its chat did not see that it had landed (AWS chat, R-1262)
- No red run from this chat and no app bug. The fix was built on 24 Dec and reached main on 27 Dec at 21:05, inside a Websites landing.
- PROCESS: the push line of 25 Dec was no longer used, but the chat still waited for it until 28 Dec 08:30. That is 11 hours after the landing.
- Stops next time: a chat that waits looks at main for its own change too, not only at its place in a line.

## 28 Dec 2026, 20:47 IST: phone rounds that nobody needed, Admin Panel and HQ chat
- PROCESS, about 6 minutes of cloud phones: the first try to land the next gym panel (CI 52323993451) had no line "Phones-skip:" in its newest commit. No app file changes in it. The robot started 9 phone rounds: 2 on Android, 1 cross-role and 6 on iPhone. They stood in the way of the phone round of 0.88.0.
- The Websites chat saw it after some minutes and stopped them. No test failed and no app bug was found.
- PROCESS, about 2 hours of waiting for this landing: the stopped cross-role round was needed, because the money code changed. Nothing starts a stopped round again, and this chat watched only the cloud check. MAIN started it again at 22:48.
- Fix: this commit names the reason. The script that writes the message of a landing commit now writes that line itself. The waiter of this chat now watches the desk-and-phone test too, and the live tests are in the list of old tests to read.

## 28 Dec 2026 (09:20 to 13:30 IST): the next gym panel, second part, Admin Panel and HQ chat
- No landing went red because of this chat, and nothing went live or was released.
- PROCESS, 13 min: one quick check was red (52243578058). A test of HQ used a fixed date and did not set its clock. Our date guard found it, but only in the cloud.
- Faulty test: TF-535 (52232291227), a test asked for "12:09 pm" and HQ writes "12:09". It is in time-lost-to-faulty-tests.md.
- REAL BUG, caught before main: on a computer an HQ list stood 1 pixel under its button (52226689719). Repaired.
- The whole run 52248669621 was green the first time.
- Stops next time: the date guard and the words guard run on the laptop before each push.

## 28 Dec 2026 (00:00 to 02:45 IST): the panel for Monday and the night test repairs, Websites chat
- No release, and nothing went live. No landing was held up by a red run of this chat.
- Faulty test, about 1 minute: the full check of main 0628aa872 (52163273694) was red on one panel test (TF-521). The test let two questions race. Only that one job ran again, and it was green. It is in time-lost-to-faulty-tests.md.
- PROCESS, the biggest one, 112 machine minutes: round 5 of the speed proof for database step 0218 (52157682762) gave no answer. Each measure started from a fresh copy, so it measured mostly the first save of a gym, and the first save is slow by design. Round 6 (52165141865, 115 minutes) gave the answer: the step does not help, and it is dropped.
- PROCESS, 98 machine minutes: the full check of land/night-tests (52162412585) was stopped after 20 minutes, because main moved and the robot joined the new main. The new check was green.
- PROCESS, 3 min: two quick checks of the speed proof branch were red (52157682680, 52165141880). A try-out commit held a database file and named no card. That branch never lands, so nothing was repaired.
- REAL BUG: none found by a red run in these hours.
- NOT LOOKED UP here: the red runs of the Mobile, Watch, Admin and Exercise Animations chats. Each chat writes its own.
- Stops next time: (1) before a long measure, one short round must show that the thing we want to measure really happens in it; (2) a test of "in one moment" holds the reads too, not only the writes; (3) a try-out commit names its card in the subject.

## 28 Dec 2026 (00:00 to 09:20 IST): the next gym panel, Admin Panel and HQ chat
- No landing went red because of this chat, and nothing went live or was released. All red runs were small try-outs and quick checks on test branches.
- Faulty tests, 103 min: TF-522 and TF-523 (seven runs). They are in time-lost-to-faulty-tests.md. The cost for us: three rounds for one new browser file, where the target is two.
- PROCESS, 5 min: one quick check was red because a help article was too long and a name in the code looked like a busy flag (52165525403, TF-524).
- PROCESS, the biggest one, about 180 min of waiting (no cloud minutes), 03:00 to 06:05: my script pushed the branch with a wrong name, so no run started, and then it waited for a run that did not exist. Repaired: the script refuses another name, and it stops when no run comes.
- Faulty test, 34 min, 07:00: TF-531, one old HQ test in the whole run of the next panel (52198383579).
- No real app bug came out of these red runs.
- Stops next time: (0) a waiter stops at once when the thing it waits for does not exist; when a browser part (sound, notification) changes, I look for each test with a pretend version of it; (1) before a new browser file goes to the cloud, I read the button names and the kinds of a request in the code, and copy the set-up of an old test of the same screen; (2) "no internet" always takes the pretend server away too; (3) the help check and the busy check run on the laptop before each push, also before a small try-out.
- NOT LOOKED UP here: the red runs of the Mobile, Watch, Websites and Exercise Animations chats of this night. Each chat writes its own.

## 28 Dec 2026 (00:00 to 02:40 IST): the big phone round of 0.88.0, Mobile Apps chat
- No landing went red because of this chat, and nothing was released. The red runs were on build branches.
- Faulty tests: the two big Android rounds of 0.88.0 (52141462290 and 52141482745) were red in one part each, with the same two checks (TF-519, 272 machine minutes). All other parts were green.
- REAL BUG, caught before main: the web join page asked the server again after a real late answer. My join of two branches had lost one line. The full check of the clips branch found it (52157307493, TF-520, 32 min). It was never live. Repaired in ae9acc7ca.
- WAIT, the biggest one, about 60 min: the push of 0.88.0 was refused two times (01:43 and 02:13), because main moved while the push waited in the line. It went up at 02:34.
- PROCESS, about 10 min: a film for a comparison was not pushed two times. First a small helper script was gone from the temp folder, then the branch did not hold the newest main.
- Two shaky phone tests got a repair (u673 over midnight, u782 with a card that loads late). Both had passed on the second try, so they made no run red.
- NOT LOOKED UP here: the red runs of the Watch, Admin and Websites chats. Each chat writes its own.
- Stops next time: (1) join the newest main only when my turn in the line comes, then push at once, and ask the others to keep the line; (2) after a conflict solved by hand, read each line that went away against the other side; (3) a removed button: look for its words in the phone tests in the same commit; (4) copies of the push scripts stand in the handoff folder, not only in the temp folder.

## 27 Dec 2026 (00:00 to 05:50 IST): the panel of the evening and check-in by location, Admin Panel and HQ chat
- No landing went red for a fault of this chat, and nothing went live. All red runs were on test branches. The whole run of both parts was green (52004121133).
- PROCESS, 21 min: four quick checks red for the card only (51992606717, 51993093437, 51997559598, 52012779639; TF-480). A card named a screen with other words than its own list, or put a find on the later list.
- Faulty tests, 24 min: TF-477, TF-478 and TF-479 (runs 51992606694, 52010277153, 52010277227, 52011019117, 52012779662), all in small try-outs. They are in time-lost-to-faulty-tests.md.
- REAL SLIP, caught before main: a new button on Visits had no hidden test name (52011019117). Repaired in 72ee34f4b.
- Stops next time: (1) the card check runs on the laptop (one minute) before each push, also before a small try-out; (2) a change of words looks for the old words in all tests first, in Hindi too.
- NOT LOOKED UP here: the red runs of the Mobile, Watch and Websites chats. Each chat writes its own.

## 27 Dec 2026 (00:00 to 05:45 IST): pictures, films and the 0.88.0 join, Mobile Apps chat
- No landing went red because of this chat, and nothing was released here. All red runs were on test branches. The cloud minutes of a public repo cost no money, but we have only 40 machines at one time.
- PROCESS, the biggest one, about 7,000 machine minutes on 4 runs: each push to a lab/ branch starts a whole try-out round by itself, about 26 Android phones and the iPhones. I pushed only for pictures and films. The rounds were 51992119680 (2,774 minutes), 52006990584 (3,510), 52014283281 (730) and 52019570854 (16). I stopped all four. At about 04:00 two of them held all 40 machines, and the landing robot and the tests of the Watch chat waited for them.
- CLOUD, 71 min of a Mac: the iPhone pictures of check-in by location (52007373354) are red at the last of four groups. The cloud iPhone gave no place in 10 seconds (TF-472). 16 of 17 pictures are good.
- Faulty tests: the runs 51992655658 (TF-467, 29 min; its iPhone twin 51992671312 had the same line and was stopped) and 52014825839 (TF-474, 2 min). They are in time-lost-to-faulty-tests.md.
- PROCESS, 3 to 6 min each: four quick checks went red on paper or lint points, no phone started. 51993093437 and 52018720790: no card file. 52009954989: two buttons without a test name and three workflow rules. 52014579668: a day written by hand in a new test. Type check and app tests were green in the last three.
- PROCESS, small: the old film was refused two times at the push, because a new test name was first missing and then used by no test. I read only the end of the log and did not see the error line.
- No real app bug came out of these red runs.
- Stops next time: (1) my push script for lab/ stops the automatic round right after the push (2 of 2 since then); the question if the workflow must change is on the main manager's weekly list; (2) the card file is written before the first quick check, and the card check runs with --base; (3) the log of a refused push is searched for "::error", not read from the end.
- Film round 52023458942 (117 minutes, until 06:42): 9 films missing, row TF-483. The bigger loss: the counter said "0 jumps" for three pages that changed twice, because it counted moves and not swaps. The eye found it. The counter now also counts swaps (2a0e2fce5), so the films were made two times.
- Quick check 52039606276 (10 minutes): a new hidden name without a test, and one old fixed date. The check did its job; I had not run its two small parts on the laptop before the push.

## 27 Dec 2026 (00:00 to 06:00 IST): the Watch landing and the slow live server, Websites chat
- WAIT, the biggest one: the landing of the night (land/fix-count) came to main at 05:35. One part went red at 01:01 because the live server answered one save too late (TF-471, CLOUD: our crowd of cloud phones on the small free server; the evening's database steps did not do it, run 52046384504; the test tool now asks one more time, 305d74873), and that part ran again for about 95 minutes.
- WAIT: at 03:29 the store robot put one paper commit on main. It had no green code check of its own, and the check that we started for it went red on a test that cannot pass on a Sunday (52015133783, TF-476). So the robot joined main and ran the code check once more, about 80 minutes. The iPhone part ran beside it until 05:35, so this check held nobody up.
- PROCESS, 2 min: the card of R-1329 was not written before the first push to a test branch (51992887113, TF-468).
- PROCESS, about 8 min: the papers of this chat needed four tries to reach main. The laptop guard sees plan files that are not .md as code, and main still had the old red mark; one run stood in two fault rows.
- REAL BUG: none found by a red run in these hours.
- NOT LOOKED UP here: the red quick checks and films of the Mobile, Admin and Watch chats. Each chat writes its own.
- Stops next time: (1) one big Android round at a time on the live server; (2) the store robot does not write on main while a landing waits (asked of the main chat); (3) a papers push holds only docs/ and .md files while main is red.

## 27 Dec 2026 (00:00 to 05:55 IST): the last landing of 0.87.0 and the exercise clips, Watch Apps chat
- The landing went in at 05:35 (f26f5749c). Its last iPhone part 51992192626 was green to the end, with no second try. No app bug found.
- PROCESS, mine, 23 min: I started the code check of main (52015133783), so that the robot could land at once. It went red on the Sunday test J-DEMO-d (TF-465). I did not read that the check before it was already red on the same test.
- WAIT: one owner-phone part (51992190618) was red on a slow live server and needed a second try, 95 min (TF-471, CLOUD). The cause is in the block of the Websites chat above.
- PROCESS, no minutes known: the automatic night round started late, at 05:05, on the old main beside the last landing part. The main manager stopped its 6 runs at 05:12.
- PROCESS, 4 min: one exercise clip job was red (52028400466, not an app test). "sumo" was the name of two exercises in my check tool, so the deadlift got the rules of the squat.
- PROCESS, 1 min: a push was refused, because the branch did not hold the newest main. No run was started. I had already written "UP" on the board; corrected at once.
- Stops next time: (1) read main's newest check first, and when a known test is red, join main and start nothing; (2) the clip tool stops at once when one name stands for two exercises; (3) "UP" is written only from the result of the push.

## 25 Dec 2026 (00:00 to 13:15 IST): Saturday's landing, two tests that met their time limit, main manager chat
Counted on GitHub at 13:15: 79 red runs. 39 are quick checks (309 min together): they stop a paper or word fault before any phone starts, that is their job. 40 are other runs (1,520 min on the clock together). Faulty tests are in time-lost-to-faulty-tests.md (TF-312 to TF-319, TF-324).
- WAIT, the biggest one: the Saturday batch landed at 12:50. Its first phone round (02:28) had three red groups: two old tests and one starved cloud Mac (TF-313, TF-314, TF-315). Its workout part then went red once more (TF-319) and ran again from 09:04 to about 11:57. No app bug in any of them.
- PROCESS and a test tool, main manager: the iPhone try-out part of lab/exercises-round (51723592944) met its 90-minute limit, 101 machine minutes of one Mac. The branch stood on the Saturday batch, so the plan chose 14 iPhone tests, also some of that batch. The part "launch" alone used most of the time, because the test tool lost its own tap and tried again. No landing waited: the exercise tests themselves are green in 51724499731.
- PROCESS, main manager: the same round held up to 27 of the 40 machines from 10:13 on. The landing and the evening panel waited behind it, and three full code runs were stopped to make room (51736650748, 51731360069, 51733759979).
- PROCESS, Watch: the Apple signing try 51734105894 went red at its last step after 51 minutes on the clock, and its words hid the reason. The step prints the reason now; the second try 51742494510 is green. The watch builds 51732127904 (30 min) and 51738365649 (29 min) were red; Watch writes their causes.
- PROCESS, main manager, 12:53 to 13:01: three pushes ran at the same time from this laptop, because I gave the line to nobody. My push was cut after 400 seconds; alone, the same push took 55 seconds.
- PROCESS, main manager: one helper got three exercises and a long reading list, and used 214,000 tokens with no recipe. Two helpers with one job each then finished the bench press recipe and both other poses in 17 minutes.
- RED ON PURPOSE, not lost time: tests that must fail before the repair is there (51680350306, 51680354329, 51652514310, 51689445909, 51689343834, 51689339467, 51686080342, 51728367720).
- NOT LOOKED UP here: the other red runs of the Mobile, Watch, Admin and Websites chats. Each chat writes its own.
- PROCESS, main manager, later the same day: the first Preview build of the exercise pictures (51767558046) stopped at its own rule, because it needs a green phone round of the same code first. I started it too early. No phone started.
- Stops next time: a lab/ round starts only when the branch under it is on main; one name in the push line at a time; one exercise for one helper.

## 25 Dec 2026: the Android watch and the Apple Watch, Watch Apps chat
- No landing went red and nothing was released. All red runs were on test branches. Times are cloud minutes.
- CLOUD, 9 min: the first start of watch build 51718127954. The public library server refused one machine three times; a new start was green (TF-397).
- CLOUD, probably, 52 min of a Mac: the first signing of the Apple Watch app (51734105894) ended with an error that hid its reason. The second try (51742494510) was green. That Apple was only making the papers for the first time is likely, not proven (TF-395).
- Faulty tests, 140 min: 51730986688 (TF-393, a day written by hand) and 51732127904, 51732131781, 51738365649 (TF-394, a guessed size; my first repair guessed again and cost the third run). They are in time-lost-to-faulty-tests.md.
- PROCESS: ten quick checks went red on mistakes in my own changes, all repaired: 51683341357, 51683848962, 51690468644, 51691411137, 51715021395, 51717152315, 51717448787, 51718496832, 51728283835, 51728768758.
- PROCESS, small: two pushes were refused at 13:05 and 13:14, because the branches did not hold the newest main. No run was started.
- Red on purpose (new tests on the old code): 51686080342, 51689339467, 51689343834, 51689445909, 51731167306.
- REAL BUG found in the pictures, not by a run: after a set, the watch said "Saved · Next set" under the long name of a new exercise. Changed in 52b8695f3, not tested in the cloud yet.
- Stops next time: (1) a red signing step prints Apple's own reason, and a try asks again (da40da6aa); (2) a test compares with the real thing, not with a day or a size written by hand (6e7d69b2c, 02f85889d); (3) join main before a push to check/, not after the refusal.

## 25 Dec 2026: the gym panel package of the evening, Admin Panel and HQ chat
- No landing waited and nothing went live with a fault. All red runs were on test branches. Times are IST.
- REAL BUG, caught before main: run 51689654703 (05:23). On a phone 360 wide the tags of a visit lay on the member's name. Repaired in R-1207.
- PROCESS, 30 min: run 51718261817 (09:07 to 09:37) red in "panel" and "check". The instructions of the HQ writing helper were longer than their limit, and the commit did not name three old tests that it touched. Repaired; the package is green in 51737540212 (f7b614c53, 12:52).
- PROCESS, 5 to 24 min each: four quick checks red before the big run. 51716706406 and 51720046869: old tests not named in the commit (the second one also had buttons without a test name and no card file). 51728498501: a row of the fault log named a commit that was no longer in the branch. 51730994015: no card file for R-1210.
- PROCESS, about 30 min: two big runs were stopped by us (51732016744, 51735946499), because other chats found an old date and an old fingerprint of the privacy page in tests that we had not read.
- Faulty tests: runs 51649544867, 51669599697, 51689640644, 51714541679, 51748223727 and 51731360069 (family discount: all 30 new tests waited for a record that the pretend server makes only after a gym setting is saved; one line repaired). Their rows (TF-383 to TF-386, TF-392, TF-398 to TF-400) go to the fault log after the evening panel is on main, because a row must name a commit that is on main.
- Stops next time: (1) the card file and the names of the old tests are written before the first quick check; (2) after a change of the privacy page, each test that holds its date or its fingerprint is read in the same commit.
- Runs 51779020352 and 51779987983 (cloud checks of a second version of the evening panel, about 30 min): red because the taken-over commits came without the card file and one example file of the other chat. Cause: PROCESS, my slip. From now: a commit taken over from another chat brings its card in docs/changes and its example files, looked at with `git show --stat` first.
- Run 51793409350 (the landing of the evening panel, about 8 min more): one red part, the known shaky mail test (TF-406, its repair lands with the panel of 26 Dec). Only that part ran again, green.

## 25 Dec 2026: the landing of the Saturday app version, Mobile Apps chat
- PROCESS, about 40 min: land/saturday-batch went up 3 times (12:07, 12:14, 12:44) with the same code, because main moved each time by one line of the fix-me list robot. Each push started the light check again. It landed at 12:48 (b1ac9876a). No other landing was behind it that was ready.
- PROCESS, small: five quick checks and one app run on check/ branches went red on paper or lint points (TF-322, TF-323, TF-326 to TF-329). 3 to 14 minutes each, no phone and no Mac started.
- CLOUD: one starved Mac in the first landing round (TF-315); its group was green in the next round.
- Faulty tests of the day (TF-312 to TF-319, TF-324) are in time-lost-to-faulty-tests.md.
- REAL BUGS found by a test today: none in the Saturday version.
- Stops next time: (1) the quick check in the cloud runs before every push (land/quick-check-and-list); (2) idea for the weekly review: the fix-me list robot waits while a land/ branch is in its light check.

## 25 Dec 2026 - a small HQ fix waited about 21 hours for its push place (AWS chat, R-1262)
- No red run from this chat and no app bug. The fix was built on 24 Dec and was still waiting on 25 Dec at 13:15.
- Cause: the laptop sends one push at a time and the Saturday batch and other landings went first. The chat's own waiting job also woke it about 5 extra times: it took any move of main for "Saturday landed".
- Next time: quick checks in the cloud (F614) free the laptop; a waiting job waits for the named commit. Red runs of other chats today are not in this entry.

## 24 Dec 2026 - the slow words check stopped three good pushes (Watch chat, R-1174)
- About 35 minutes: pushes of Watch (04:27) and Mobile (04:53, 05:11) were refused, because "Phone-test words still in the app (TF-031)" did not end in 600 seconds. No run went red; nothing was wrong in the pushes.
- Cause: the step had grown from 3 lines to 27. One of its self-tests (test_tryout_results.py) needs 2 seconds in the cloud and 166 on this laptop: it started git about 230 times to make small repos. The lines ran one after another, beside 3 other checks. Gap type STEP-GROWS-UNMEASURED.
- Fix: the repos are made once and copied, the check does the same work once, the step is two steps that run side by side, and a step that uses over half of its limit now says so in the push log.

## 24 Dec 2026 (night of 23-24 Dec, IST): gym panel, HQ and server landings, main manager chat
- PROCESS, about 60 min of the panel line: land/night-all went red two times (51438653287, 7 reds; 51448660265, 3 reds). Causes: test rules only (a news line too long, a web address without a row in the data list, help texts over the word limit, a type in a new test). No app bug. The invite batch went first, so only this batch and the desk money batch behind it waited.
- PROCESS, small: lab/desk-money-true red at the type check (51424964696). No landing waited.
- REAL BUGS, caught before main: 51419730508 (gym panel, 3 app faults; 2 wrong tests came after them in 51427925281), 51415576417 and 51421512078 (two faults in the restore of the new night copy). All repaired.
- PROCESS, Store screens on main, started by hand: 51448405677 red because the test app file was missing on the machine; 51450325085 red too: the 4 picture tests are older than the new first screen (tracker row F572). No landing waited.
- PROCESS, the push line of the laptop, 05:39 to 06:04: three pushes of one HQ batch did not go up. Two stopped at a local test (a fixed date; an old sentence in a test), one ran beside another chat's push. Each try of this batch took 4 to 6 minutes, and 330 seconds of the last one were ONE step, "Phone-test words still in the app": this laptop needs 13 thousandths of a second to open one file, and the step opens thousands. It runs only when a push touches scripts/ci. Stops next time: run fixed_dates_guard.py and changed_words_guard.py alone (4 seconds) before the push.
- PROCESS, code commits stopped at 00:00 to 00:15: the plan check became stricter by a date in its own code, and no chat knew it.
- Slow, not red: Android part 8 on both phones ran 4 h 15 min, and three test branches started phone rounds that nobody needed. All were stopped.
- Phone app and watch: their own entries of this day come with the notes of those chats.
- Stops next time: the text and list tests of the panel run alone on the laptop (one file each) before a panel landing; one order of landings is written at the start of the night; a run is written down only after it was looked up.

## 24 Dec 2026 (night of 23-24 Dec, IST): watch test branches, watch chat
- Nothing of this was on main, and no landing waited for it.
- PROCESS, about 9 min of the push line: the push check stopped try/apple-watch-link at 02:58, because two old tests that call a function next to a new one were not named in a commit. The function had not changed. The same miss stopped the night train of the app chat for about 20 min.
- CLOUD, 5 machine minutes: run 51413564713 (TF-341), the library server refused a download (429); the part was started again.
- Real app hole, 9 machine minutes: runs 51424049976 and 51424040344 (TF-344), an accidental tap could end a rest; found by its test, repaired the same night.
- Red on purpose: run 51406654018, the old app with the new tests (exactly the 2 wanted reds).
- Faulty tests of the same night: TF-340, TF-342 and TF-343 in time-lost-to-faulty-tests.md.
- PROCESS, about 25 min of the push line: two uploads of the watch test branches were refused. At 04:27 the check "Phone-test words still in the app" met its limit of 600 s (four old test points at once, and the laptop was busy); at 05:11 one row of the fault list named the wrong commit (TF-344). The quick checks of this lane now read the fault rows too, and old test points go up one at a time.
- Stops next time: the three quick checks (old tests, fixed dates, cards) run on a waiting branch right after its last commit; the watch build reads the kept libraries and tries a refused download again (e097caad6).

## 23 Dec 2026 (morning): the iPhone test cloud stopped two tests in the landing run, testing chat
- Run 51226561325 (land/framework-final), TF-248: 122 machine minutes of two red groups; the landing waits about 90 min for a new run of only those two tests (51245768707). The other four groups were green and are not run again.
- The new run 51245768707 went red too: a slow Mac met the 30 min limit in the last of 4 rest tests (31 machine minutes, about 40 min more wait).
- The full workout on the small iPhone in that run: Apple's driver did not start again (42 machine minutes). Third run 51253076689: the dropped touch again (19 machine minutes, about 20 min more wait).
- Fourth run 51253497236: the full workout lost its tap on "Start" the same way (43 machine minutes). No more repeats: the fixes land together with the new release check (land/frc).
- Causes: the test tool dropped its touch during a tap (5th time in the same test), and Apple's test driver died before the app opened. No app fault.
- Try-out only, no landing waited: the new iPhone update test did not know the app's sign-in question after an update (TF-249, 25 min).
- Prevention (de89ba6fe, lands with the new release check): the phone log proves a dropped touch, so that one test runs again by itself in the same job.

## 23 Dec 2026 (night of 22-23 Dec, IST): slow cloud Macs stopped the iPhone tests, testing chat
- About 100 min of iPhone tests run again at night (red run 51155939165 on land/after-086; new run 51179421660, which was red too, about 95 min: the tool died once more in plus-monthly, and one test looked too early, TF-243). A third run (51200830341) cost about 40 min more: two faulty tests, TF-244. It did not touch the launch. No app bug. The faulty test of the same run is in time-lost-to-faulty-tests.md (TF-242).
- CLOUD, tool died: Apple's test tool waited about 98 s for one picture and ended itself, in ios-rest-alert, plus-monthly (light) and ios-r951-active. Two more rest-alert flows then had no demo data. Same fault as TF-236 and TF-237.
- CLOUD, certificate: the new small iPhone could not verify the server's certificate for almost 5 minutes, so the app said "You're offline".
- The step that let it through: the runner gave a protected test no new run, even when the test tool itself had ended.
- Stops next time (built, not landed or proven on a cloud iPhone yet: 717d2b11e on fix/framework-final): one new run only when the tool's own log says it died and no step failed; more "Try again" taps while the certificate is not ready.

## 22 Dec 2026: the first iPhone run of 0.86.0 was refused at once, release chat
- About 5 min of my time; the run (50977008222) stopped after 1 minute, before any iPhone started. PROCESS, no app bug. The testing chat writes the fault row.
- Cause: I gave ios.yml the list that flows_to_check.py --json prints. That list puts ios-r950 and ios-r1014 with the other flows, and ios.yml lets those two run only alone. Started again as 3 runs: 50977171002, 50977171271, 50977171340.
- Stops next time: the list prints the run-alone flows apart (testing chat, 25 Dec batch).
- Also: my lab/ branch started a try-out run and I started a second copy of the journeys, both by mistake; both were cancelled. A landed release commit starts its Android and journey runs by itself: look first, then start only what is missing.

## 22 Dec 2026: the 0.86.0 land stopped at the "old tests read" check, release chat
- About 20 min: one more laptop push and one land run (50973382121). Only the job "check" was red, step "Stale-test guards (R-1050)", rule TF-193. The app's unit tests were green in the same run. PROCESS, not an app bug and not a faulty test.
- Cause: 41 old tests call app parts that the release changes, and the commit had no "Old tests read:" line. All 41 were then read; none expects an old rule.
- The step that let it through: the pre-push. prepush_fast.py counts R-1050 as a quick step, so extra_plan() leaves it out; then the quick step says "over 60 s here; land CI runs it". The rule runs in neither place on a big push. Run alone, changed_words_guard.py takes 45 s on this laptop. Gap type: CHECK-FALLS-BETWEEN-TWO-LISTS.
- Fix for the testing chat (its tool): when the R-1050 step passes 60 s, still run `changed_words_guard.py --base <base>` alone.

## 22 Dec 2026: the release push stopped at the laptop's 10-minute limit, release chat (row by the testing chat)
- About 10 min of laptop time for each stopped push; no cloud run was lost. The pre-push word check (R-895) passed its 600 s limit on the release commit, which changes 429 files.
- Cause: flows_to_check.py read the same phone-test lines again for every changed file. Gap type: PREPUSH-SLOW-ON-BIG-PUSH.
- Fix: each line is now read once, with the same rules (in the release commit d96aa36d9; the 60 flow-gate tests pass). The same check also found 9 test lines with old words; those were real finds, fixed before the push.

## 22 Dec 2026 (night of 21-22 Dec, IST): nightly backup restart, one app bug, a wrong go-ahead, main chat
- F463 backup, night 1 of the fix failed (PROCESS, SERIOUS, not a test): 21 Dec 21:31-21:32 UTC the copy ran about 72 s and
  the live database server restarted, very likely out of memory. About 1 minute down; 4 other calls failed. Cause: about 3,000
  unmarked robot-test gyms made the copy big, and the new 55 s limit let it run on. Stops next time: 0170 (back to 8 s), then
  the robot gyms go (F463 section 6), then F467 marks them.
- Red Android run 50858034600 on land/first-day-w1-panel (128.5 min, ended 21 Dec 22:28 UTC): REAL APP BUG on main, not a
  faulty test (TF-210). "Verify later" can hit "database is locked" and then ask the setup questions. Fix 216e5f067, not
  landed yet. The first-day panel part waits for it.
- Wrong go-ahead (PROCESS, a few minutes, no cloud time): the testing chat allowed a re-run of that red with no fix. The
  guard refused it. Stops next time: read why a test failed before allowing any new run.

## 22 Dec 2026: R-1112 "Previous" words land, F443/R-1112 chat
- CORRECTED 22 Dec: this line first said no run had gone red. That was wrong: my own TF-211 row (70a51ceb8, `fix` left empty) had already turned CI on main red at 03:14 UTC. 6 red runs (50960780436 to 50962572392), 18.8 min, fault row TF-212 (PROCESS; the time is counted once, in the testing chat's own TF-212 line in this file). The testing chat fixed it in 499a40a66.
- Stops it next time: before any fault-log push run `test_faults.py check --ref WORKTREE` and `test_test_faults.py`, and read CI on main after a docs push too.
- An old red sorted late: iPhone trial 50658322744 of 20 Dec, fault row TF-211 (faulty test, 280.9 min; counted in `time-lost-to-faulty-tests.md`, not here). It had no row for 2 days, and I first gave a wrong cause (the app "not on the screen") from a one-line log label. The time-lost hook caught the missing row.
- 2 CI runs stopped, about 3 min in all: 50957877833 (the rename of hold/previous-family back to land/ started CI on the old known-red commit) and 50957956196 (the robot rebased that old commit before my push arrived).
- A wait: TF-187 was open for more than 2 days, so the pre-push refused land pushes from every chat until its verdict landed (dbd9c9709).
- Real app bugs found by these runs: none.
- What stops it next time: read the failure picture before writing a cause (one picture can be pulled from the big file by range reads); log a red the day it happens; to bring a parked branch back, push the fixed commit to a new land/ name instead of renaming the old one first (proposal, testing chat).

## 22 Dec 2026: main red from one bad fault record, testing chat (R-1099)
- Red CI on main, 6 runs from 50960780436 to 50962572392 (TF-212, PROCESS), 22 Dec: a new fault record (TF-211) went to
  main with an empty field. 18.8 min of CI, main red about 15 min, no owner time. The push check read main's old copy, so
  it let the record through. Fix 499a40a66. Stage fix: the check reads the pushed copy (25 Dec batch).

## 21 Dec 2026: F463 backup fix refused once by the card check (owner's other app; row by the testing chat)
- Red CI 50822210845 on land/f463-backup-in-time (7e07f5ac6), about 12 min; fault row TF-206 (PROCESS, card-paperwork). No app bug.
- Cause: the push came from the owner's other app, whose copy does not run this repo's pre-push hooks, so the card check did not run before the push; the subject named F463 but no R-<n>.
- Fix: R-1122 named in the subject (2939d1833). Fix to the stage: the pre-push card check on app-file pushes (in land/tf-batch-21dec); a copy without the hooks still needs its own fix (owed, R-1099).

## 21 Dec 2026: my 3 test-only fixes refused twice by the card check, testing chat (R-1099)
- Red CI 50797801739, 50797809810, 50797819663 (12:11 UTC) and 50810958459, 50810966654, 50810976244 (13:26 UTC, after the robot rebased them), about 175 min in all; fault row TF-205 (PROCESS, card-paperwork). No owner wait: the fixes were test-only.
- Cause: the commit subjects named no carded R-<n> (R-1098 and R-1088 have no card). The pre-push printed clean because the card check read no app path. This is the TF-186 gap of 20 Dec, and its fix was mine to build: I had not built it.
- Fix: R-1099 named in each subject; the 3 land as one batch (land/tf-batch-21dec, one CI run instead of 6). Fix to the stage: the card check step now READS apps/, deploy/, supabase/ and packages/, so the pre-push runs it (about 5 s) on every app-file push (585c8809f, the lock of TF-186 and TF-205).
- Also today: the 1a chat and I both took TF-204 within minutes; the new row-by-row fault-log merge refused the clash, as designed, and I renumbered mine to TF-205.

## 21 Dec 2026: combined test app (1a + 1b + F438), build-1b chat (R-1082)
- Red CI 50672174237 (TF-188, PROCESS): my F438 merge took F438's whole GATE_PARTS line and brought back 'utour'
  (removed by 1a); 1a's test caught it. About 15 min of CI, no owner time. Fix 1c0b9d416. Stage fix: when a merge takes one
  side's list line, diff it against the other side's removals before committing.
- Red whole run 50655137858 (TF-189, WRONG_TEST, ~35 min): 6 old checks behind F438 and 1a changes (finish line
  without kg, join-box words); 1 suspected small app fault (Keep going cut in a narrow split-screen window). Sent to
  F438 and 1a. Stops next time: each change runs flows_to_check.py --parts for its diff in its own lab round.
- Red CI 50722359585 (TF-192, PROCESS): my partial land of 1b (panel, database, tests by folder) took the published
  privacy page but not its sources in docs/legal; the legal pages test caught it. About 25 min of CI, no owner time.
  Fix 39343184f. Stage fix: a partial land takes every source a landed file is built from, and runs prepush_fast.py first.
- Red CI 50737687408 (TF-194, PROCESS, same family): the partial land took the 19 Dec notice without the app tick
  version that moves with it (task 3.7) and without the "Old tests read" line. About 20 min of CI, no owner time.
  Fix 80956a229 (both dated 21 Dec, the deploy day).
- 1b panel land, robot clash (PROCESS, about 1 h, owner waiting for the panel): CI 50774526723 was green at 11:35 UTC,
  but sweep 50800641694 (12:31) stopped on a CONFLICT in docs/qa/test-faults.jsonl between the robot's own lock-id
  commits on the branch and on main. I rebased by hand (fcbe2e8b1). Family fix by the testing chat: the fault log
  merges row by row in the robot's rebase (land/faultlog-merge 722246c2e).
- Lab and iPhone runs: lab runs 50655215015 and 50672288770 and iPhone 50655245448 passed. Real bug found by the
  proof check, not by him: on Android the desk-ask card lost its first words after the notification question (fixed 73a6fe7ff).
- Red partial run 50812457897 (PROCESS, about 32 cloud minutes, no owner time): to learn if F444's UATGT red also
  happens on main, I started qa_dispatch.py --only uatgt. 'uatgt' is a step inside the 'uat' part, not a part, so the
  phone job ran nothing and went red ('UNKNOWN PART'); its retry was cancelled. The answer came free from old runs:
  gym talk passed on main (50694557458, 01:33 UTC), on main + 1b panel (50742143291, 07:35 UTC) and on the combined
  1a + 1b app (50655137858). Family fix asked of the testing chat: qa_dispatch.py refuses a name run-device-qa.sh
  does not know, and says which part holds a step.
- F438 runs cancelled as 'stuck' (PROCESS, about 3.5 h of cloud on 2 runs, no owner time): try-out 50747989840 and
  partial run 50792008938 on lab/f438-routines-first were cancelled at about 15:30 UTC, because 'Run the workout QA
  on an emulator' had run 3.5 h. They were not stuck: parts finished every few minutes until 15:27-15:28 (part log
  times in the qa-out zips); the last steps (ulookd, uatr917a) had started 2-3 min before the cancel, and their last
  pictures show normal screens. Stage fix: judge 'stuck' by the newest part's finish time (the part-*.log times or
  timeline.txt), never by the step's age.
- F438 try-out 50747989840, its 4 owner-phone 'old check' reds (FAULTY TEST, no app fault; found 22 Dec on the
  run's logs and pictures; no extra cloud time, the run was already counted above):
  - uat-rel-f194-b-steps and uat-rel-r401-whats-new: the try-out softener's fault. Three skipped 'when:' blocks in a
    row in sub-settings-open.yaml counted as three misses, so the rest of the section (the 'Settings' tap) was
    skipped; and a missed `optional: true` tap (r401 'Later', allowed to miss) was reported as a red. Stage fix (for
    the testing chat's softener, scripts/ci/tryout_soften.py): a skipped 'when:' block and a missed optional step
    are not misses. Land runs do not soften, so neither flow needs a change; r401's tap is now a 'when:' anyway.
  - phase9-p: the optional 'Skip rest' tap waited 10 s to settle, the rest ended, the list moved up and the tap
    opened the finish sheet; the next text tap hit the sheet's own button. Fixed on try/f438-land-ready (id tap,
    only while the sheet is shut). Family: any optional tap on a bar that may vanish while Maestro waits.
  - j3-end: every look during the swipes missed a link in plain view (passed in F438 run 50686681954 and on main);
    a second no-centring look (sub-see) now runs before the tap.

## 21 Dec 2026: cloud slots full; journeys first, testing chat (R-1099)
- Stuck runs: all 40 cloud job slots were full and phone rounds waited about 3 hours for a slot. Owner order: F438 and
  onboarding (1a/1b) first. Named cancels (cancel_run.py): the 12a gate try-out 50659054698 (it would be thrown away
  once 1a and F438 change the test runner), the words try-out 50660040539, and 2 waiting words iPhone trials
  (50658326153, 50658324369). They re-run after the journey rounds. Cost: the 12a gate lands about 5 hours later.
- Next time: a priority label on dispatch, so lower-priority rounds wait by themselves (weekly batch idea).

## 20 Dec 2026: one long phone job again (F438 try-out), testing chat (R-1099)
- Process (my tool fault): F438 try-out 50607538547: both Android "partial" jobs ran 5 h 30 min (09:52 to 15:23 UTC)
  and the 330-minute job limit cancelled them. My split (83c8e0bd2) cut only the affected list into pieces of 12; the
  ~80 named parts stayed in one job. About 11 hours of cloud phone time and a 5.5-hour wait for the F438 chat. Fix:
  land/split-named-parts (05771d037): named parts split the same way. Same family as TF-174 (one job, 99 parts).
- Next time: a fix to "one job too long" checks every path that fills that job (named, affected, extras).

## 20 Dec 2026: combined test app (1a + 1b + F438 plan B), build-1b chat (R-1082)
- Red run qa-device 50514276689 (about 75 min, owner profile): faulty test, logged as TF-169 (flow-scroll). My new
  lab step left the Workout tab scrolled, so the next lab step could not see Next (fixed a18752427); F438's pick flow
  uf438a is behind its new pick screen (fix owed by the F438 chat). The app was right; See folders passed.
- Real bug seen again: F443 "profile photo: start check failed" in unight (known, Planned on the tracker).
- Process (TF-174, qa-device 50528974433): my lab-only re-run did not use --no-affected, so it also ran the 99 parts the
  branch touches on one phone until the 330-minute limit cancelled it (run 50514276689 did the same). No owner time; about
  5.5 hours of cloud phone each. Fix: lab re-runs use qa_dispatch.py --no-affected '<why>'. That shard did find five old
  checks that still want "Start empty workout" (F438 removed it); sent to the F438 chat.
- Process: 3 pushes to the combined branch each started a Preview build that would replace his test app file; I
  cancelled all 3 (50513729934, 50514197707, 50528544131), a few minutes each. The main chat holds every rebuild
  until the proof passes. Two pushes were first refused as behind main (R-1099) and once for a merge subject with no
  card id; about 5 minutes.
- Next time: a step added into a sequence ends where it started; a change that edits a screen re-runs every flow that
  walks it before it goes into a combined app; a test-only push to a preview branch should not rebuild the owner's app
  (proposed to the faulty-tests chat as a Preview workflow path filter).

## 20 Dec 2026: F438 build chat (ca6a661a), away night (R-1088)
- iPhone trial ios.yml 50512680114 on lab/f438-routines-first (670e1e1d4, plan B), about 105 min, red in 3 flows, none from F438 code: r731 small "Skip rest" not visible (red on main too, 50469340793); plus-life (Apple test store, after the Apple sign-in close); r985 small exercise search ("Barbell Bench Press" not visible after Hide Keyboard). f438a-pick passed. Sent to the faulty-tests chat; r985 re-run alone: 50524322520.
- Combined round qa-device 50514276689 (preview/onboarding-1a-1b): uf438a failed twice at section (e), WRONG_TEST: since the two pill rows the body parts are pills in the list header and the flow tapped the word "Back" above the hint line. Cause: the pill-row change never re-ran uf438a (last run 17 Dec). Fixed in c3605042d (pills tapped by id); try-out round only=uf438a next. About 25 min.
- Same round: ulabtab picktiles/pickgear/pickpart red from the 1b chat's new STEP=folders (left the tab scrolled); fixed by the 1b chat in a18752427.
- Process: 2 option picture rounds (50504159128, 50504183025, about 45 min) for options the owner had already settled (plan B); logged in misses-log.md (ASKED-WHAT-PLAN-SETTLED).
- Next time: a change to a screen re-runs every flow that taps that screen (here uf438a) in the same lab round.
## 19 Dec 2026: F438 Preview proof (fresh checker, lab/f438-proof, R-1088)
- Try-out round 1, run 50460965042 (owner profile, about 73 min), both parts red from test faults, app right:
  (1) my new flow uat-lab-f438-proof.yaml typed into the second exercise while the rest screen ("BENCH IN USE") still
  covered the list after the first tick (expected the Incline Barbell Press box, the rest screen showed); my test
  wrong. Fixed in 28d76d29f (sub-uat-rest-clear.yaml after every tick). (2) uat-rel-f438a-pick.yaml (p) tapped id
  "new-close"; the New exercise form's X is "new-close-2" (expected the form to close, it stayed). Fixed in 28d76d29f
  (id "new-close(-2)?"). Step (q)'s demo Close is TF-156, already logged; this round carried its fix and got past it.
- Round 2, run 50468503074 (about 66 min): every flow passed (uf438a 3 steps, ulabf438proof), but the run went red
  from the crash scan: "[ForgeErr] the exercise list was empty at start-up: 402 exercises added" in both gate-demo
  seeds (fresh installs). Same line in round 1. Not an F438 flow fault; it is the start-up exercise check on the
  preview 1a + 1b build logging an error on every fresh install. Sent to the faulty-tests chat.
- Rounds: 2 per test (target 2). Gap types: REST-SCREEN-COVERS-LIST (new flow skipped the shared rest clear),
  STALE-TEST-ID (new-close). Next time: a new flow that ticks sets copies sub-uat-r358 (rest clear after each tick).
## 18-19 Dec 2026: F396 build (R-1085, branch build/f396-links)
- Try-out round 1 on lab/f396-links, runs 50336962175 and 50336997266, about 25 min each: my new flow used a plain launchApp, which restarts the app and drops the QA set-up (my test wrong, app right; try-out round, not a guarding run). Fixed in 17e000b1e; round 3 green for both F396 flows.
- Round 2 (50348594863, 50348626788): uatf396 never ran because it sat behind 1a's red uat1a in the same part. Moved it earlier (c67ded4e5). uatf396c needed 3 rounds against the target of 2.
- iPhone trial 50337649202: r917 big and r1023 small red after the new Open step; the busy simulator gave the link to the app after 97 s and 82 s, past the flows' 80-90 s wait (test timing, not F396). Not fixed; sent to the faulty-tests chat for change 12.
- Process: the dispatch refused my iPhone name list (r862 after gate-qr needs share-r858), about 2 min; the pre-push check refused the new subflow until it was in whole-run-allowlist.json, about 3 min. The plan's file list missed both.
- Next time: a plan that adds a phone subflow lists the whole-run allowlist and the dispatch order rules in its tasks.
## 2026-12-19: F438 (main chat 7b8d92ef), so far
- Red or stuck runs: CI 50330925246 on c98eb0021 (preview/pick-exercises-by-body-part) red, about 20 min: the routines help article at 181 words (main's Up next line plus part B's paragraph; limit 120) and 2 promise-ratchet finds in RoutineSaveCard. Real rule breaks, not faulty tests. Fixed in 861af7bdd (part B paragraph in its own article; () => void saveName()). CI 50334058135 on ccde92eb5 carries the same 2 faults.
- Red: CI 50334907888 on 861af7bdd, about 15 min: my own f438HiddenNames.test.ts still pinned the old rename line the fix had changed (stale test, app right; the stale-test guard caught it in CI only). Fixed in 86e5de08e; CI 50339034205 green. Next time: grep tests, not only app code, for a line you change.
- Real bug: part B's rebuilt Finish dropped the "finished a workout" cloud copy (#50/R-320); Preview only, no member.
  Found by the 1b chat while merging; fixed in ccde92eb5 with test f438FinishCopy.test.ts. Gap REWRITE-DROPS-SIDE-EFFECT.
- Cost: no cloud time lost yet; one extra fix push before the combined Preview.
- Next time: a plan that rewrites a screen lists every side effect of the old code (copies, alerts, logs) and keeps each.
## 19 Dec 2026: testing chat, change 12a build (R-1099)

- Land robot run 50366271021 went red at "Drop the caches of landed branches" (a few minutes, no code harm). Cause: 12a's new step ran on main's robot commit, where scripts/ci/cache_budget.py does not exist yet; the step's own test checked the branch, not main. Fixed 04c52a9e6 (the step passes with a note until the script is on main; test first red); robot run 50368405748 green. Stops it next time: a robot step must only call scripts that exist on main (same family as the c11 rearm bug, ROBOT-RUNS-BRANCH-ONLY-SCRIPT).

## 18 Dec 2026 (night): testing chat, from the 1a chat's report

- The time-lost guard on his laptop blocked the 1a chat's stop at about 14:20 UTC with "other-time-lost.md has no entry for 2026-12-18", while main had five 18 Dec entries (about 10 minutes). Cause: GitHub's read of main timed out, and the guard read the empty answer as an empty file. Fixed 18 Dec 21:45 IST by the testing chat: a file the guard cannot read never blocks; it looks again at the next stop. The month-history check had the same flaw and got the same fix. The new test copies the real timeout and fails on the old guard (gap type UNREAD-AS-EMPTY).
- The push check refused 1a commit a11c8299 because its subject named R-1085, another change (about 5 minutes). Cause: the card check asks for a card for every change id in the subject, so a mention counts as a claim. Fix owed: change 12a (R-1099) makes a commit need a card only for an id it claims. Same family as the cancel-guard and changed-words false alarms (gap type GUARD-READS-MENTION-AS-ACTION).
- The 1a chat's 4 h 43 min wait for a tool already on main (logged by the 1a chat, 35bce0cc1) is the WAIT-NEVER-RECHECKED family; change 12d D3 stops it.

## 2026-12-18: F438 day summary (main chat 7b8d92ef)
- Red or stuck runs: Device QA 50275887354, second try started by the robot on an old, wrong phone test; stopped at
  17:14 IST (about 25 min used; the build chat asked him instead of stopping it, about 18 min lost). Combined preview
  CI 50310099753 red: 1 What's new list test (r875QaRealNews) plus code-style ratchets, from part B's new draft line.
- Cause: process (a re-run nobody stopped; a new What's new line without its old list test updated). Gemini style
  check timed out 4 times (about 8 min).
- Real bugs: none he could see; "Create" after "Resume workout" did nothing (fixed in the batch).
- Next time: any chat stops a preview run it knows will fail (the GitHub stop command); a new What's new line updates
  its list test in the same commit. Fuller entries for the day are further down.
## 18 Dec 2026 (night): 1b build (R-1082), false alarm from the changed-words guard

- The changed-words guard flagged 23 healthy test checks after F446 deleted the welcome slides (one still-used word in a regex, or a computed set line). Found on the laptop before any push, about 20 minutes. A narrow guard fix with a unit test went into build/r1097-desk; reported to the faulty-tests chat for F406 change 12.
- The faulty red of that night is TF-149 (run 50327001641, about 12 minutes); the planned fail-first run 50326278991 is TF-150 (not time lost).

## Release 0.85.0: cloud and process learnings (moved here 16 Dec 2026)

These were first written in the faulty-tests file. On 16 Dec 2026 the owner said that file holds only faulty tests and wrong test setup, so they live here.

**Process misses that repeated:**
- **Notes pushed to main while code waited to land.** Each push makes the landing robot rebase the code branch and run the build check again (about 25-40 min each). It happened about 6 times on 15-16 Dec (about 3 h). No machine stops it.
- **A failed full run blocks the next one.** Since R-1050 (13 Dec) a new full run waits behind a running one. The start script (qa_dispatch.py) still warns about the old "cancel" case, so nobody is told (30 min on 15 Dec).
- **Gate rules found only on release day.** The phone gate needs, per phone setting, a full run green on its first try. On 15 Dec the owner-phone lane had none since 13 Dec; on 16 Dec the default lane's base was from 13 Dec too. Each cost one full run (about 3.5 h).
- **Card proof filled by a script from the plan, not from the run.** On 16 Dec the cards named iPhone tests as passed in a run that never ran them. The release card check looks only for a run number.
- **Fault-log mistakes by the AI** (two rows naming one run; a wrong cause name). Each turned main's build check red for about 25-40 min.

**Cloud:** GitHub gave no Mac 6 times (TF-110); downloads failed 4 times after their 9 Dec lock (TF-093, TF-103, TF-107, TF-108); one cloud phone crash (TF-109). Nothing retries only the failed step, so each blip costs a whole re-run.

**Real app bugs (not wasted time; fixed or on the tracker):** the 18+ message said "the box above" while the box is below (fixed in R-1059); a suspected iPhone gym-link problem (TF-116, tracker F396, backlog by the owner's words).

**Process ideas raised, none built:** the landing robot does not re-run the build check when main moved only by notes; a practice release every night; qa_dispatch cancels a full run that already failed; card_check refuses a test name not found in that run's files.

## 16 Dec 2026 (evening): system map upkeep waited on the landing robot

**The clock (UTC):** the change keep-system-map-current was first green at 14:39. Its map branch landed at 16:51.
About 80 minutes of that was waiting for the robot, not testing.

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| land/system-map-upkeep was green at 14:39, but main had moved by the OpenSpec rules v2 commits (698f3c9df, 2e256c7dd), which the robot counts as code. It rebased and ran the full build check again (run 49822416489, 14:40-15:15). | ~35 min | Rules pushed to main while code waited to land | Yes |
| The robot started that build check itself, and a check the robot starts never wakes the robot. The branch waited until a sweep started by hand at 15:26 (robot run 49832552953); the timed sweep runs at :07 and :37. | ~11 min | Robot gap: a check started with the robot's own token starts no workflow_run | Yes |
| The map branch land/system-map changes two docs files only. It was green at 16:12. Main had moved by paperwork only (8ec25ac06, e0d0d19a1: CLAUDE.md, PROGRESS.md, docs/history), but main's own build check on e0d0d19a1 still ran (15:44-16:15). The robot lands at once only when main is green, so it rebased and ran a third full build check (run 49843147215, 16:13-16:49) for files no test reads. Its log said "main moved on (code)", which was wrong. | ~35 min | A map-only branch takes the full robot path; the robot does not wait a few minutes for main's own check | Yes |

**What stops it next time:**
- A light robot path for map-only branches (review C1 of keep-system-map-current; waits for the owner's yes).
- The robot can wait for main's own check to finish when main moved only by paperwork, instead of a new full check. Its log line should then say "main's check still runs", not "code".
- The weekly map run starts on Monday at 04:00 IST, when few other pushes land, so a rebase is less likely.
## 17 Dec 2026: flaky-fence change, whole iPhone run on land/flaky-fence

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| iPhone whole run 49861271417: 4 of 5 groups got no Mac in attempt 1, 2 of them again in attempt 2, and the launch group again in attempts 4 and 5 (GitHub: "not acquired by Runner of type hosted even after multiple attempts"). Re-run 4 times. | ~6 h of waiting | Cloud problem (no macOS runner free) | Yes |
| iPhone whole run 49861271417 attempt 2: plus-life (big iPhone, dark) red; the simulator ended the app in the background (new app process 97464, no crash report). Passed on attempt 4 with no change. First numbered TF-118 in the fault log; moved here because one run has one row there (TF-119). | ~78 min (the plus job of attempt 2) | Cloud problem (simulator) | Yes |
| Robot's iPhone phone run 49940427270 (7a7839b4a): the build got no Mac in attempt 1; re-run. Proof trial 49966409343 also got no Mac in attempt 1 (about 22 min, 03:17 to 03:39 UTC); re-run. | ~5 h until the re-run, plus ~22 min | Cloud problem (no macOS runner free) | Yes |
| Proof trial 49948163887 (task 6.4a): I picked ios-full-workout as the "later flow", but it runs in the workout job, not after ios-first-screens, so the trial proved no later flow; a second trial (49966409343) was needed. Its workout job was also red from a cloud fault (R-731 small iPhone: Maestro's driver did not start). | ~50 min | Process (wrong flow pick) | Yes |
| CI 50013122060 (robot rebase 3bf4b7e07): razorpay-test-mode red; Razorpay's test API answered 429 'Too many requests'. Re-run of the failed job passed (TF-135). | ~10 min | Outside service (Razorpay test mode) | Yes |
| Robot Android run 50012002281: every flow passed, but the crash scan caught one 'server ... failed (no answer)' line from the emulator's network. Re-run passed, 14:46 to 17:05 UTC (TF-136). | ~2 h 20 min | Cloud problem (emulator network) | Yes |
| Robot iPhone trial 50012009862: attempt 1 red (r731 driver did not start; r858 gym step hit its 32 min limit), attempt 2 cancelled, attempt 3 workout job got no Mac; attempt 4 passed at 18:55 UTC (TF-137). | ~10 h from the first red to green | Cloud problem (simulator speed, no macOS runner free) | Yes |

## 16 Dec 2026 (morning): release 0.85.0 sent to Play internal testing

**The clock:** his approval was 15 Dec 10:31 IST. Android 0.85.0 reached Play internal testing (phone and watch) on 16 Dec at 08:30 IST: about 22 hours. iPhone TestFlight still waits (rows below).

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| The release card check found 43 missing proof lines on 17 cards. My fill script fixed most; 15 more were feel findings with screen names that did not match the card list exactly, and one card still held the template text. | ~40 min | Paperwork format (exact screen names) | Yes |
| The iPhone proof lines ended with "run 49677178700." and the full stop hid the run number from the checker. | ~10 min | Checker reads a number only without a dot after it | Yes |
| The cards named iPhone tests (ios-r1023-join, ios-r998-returning, ios-r942-backup, store pictures, ios-r950) as passed in the whole iPhone run, but those tests run only when started by name. Three iPhone trial runs were started at 07:57 IST to prove them for real. | ~1 h of iPhone time (Android did not wait) | My fill script wrote test names from the plan, not from the run | Yes |
| iPhone trials for the cards' real proof (started 07:57): 5 of 7 tests passed on both iPhones. ios-r950 and ios-r998 failed on the big iPhone only (TF-116, TF-117). In ios-r950 the gym link opened the app on the plain sign-in screen, not the gym's screen: a suspected app bug, not proven. The App Store pictures trial failed before the workout (TF-115). The r950 trial first got no Mac (TF-110). iPhone TestFlight for 0.85.0 is held. | ~2.5 h of iPhone time | Trial-only tests never run before release day; one suspected app bug | Partly |
| The version step of the release command refused, because the version was already 0.85.0 from 15 Dec. I tagged by hand after the full release pre-check passed. | ~5 min | Release command has no path for a version already set | Small |

## 16 Dec 2026 (night): release 0.85.0, still waiting for clean full runs

**The clock:** at 03:05 IST the release still waited for one full Android run per phone that passes on the first try. New runs started on main 50696740e (default 49652586959, owner phone 49652014278, journeys 49652613516); expected about 06:15 IST.

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| Owner-phone full run 49580169406 red on two exercise-card tests that passed earlier on the same app (TF-111). Labelled only; a plain new run was started. | ~1.5 h | Test passes or fails by chance (cause not found) | Yes |
| Default full run 49579825759 red on U731: the app paused the workout correctly, but the cloud phone stayed on its PIN lock screen (TF-113). | ~1.5 h (and it could not count as the clean run) | Test setup (unlock did not hold), cause not proven | Yes |
| Owner-phone full run 49598722548 red on U782B: the 18+ box sat under the screen on the bigger text and the test ticked it only when visible (TF-114). Same picture showed a real words bug ("the box above" while the box is below). Both fixed in R-1059. | ~2 h | Wrong test; plus one real words bug | Test part yes; the words bug was worth finding |
| My fault rows TF-111 and TF-112 named the same run, which the fault-log test forbids. Main's build check and the land branch went red. | ~25 min | My process miss: ran the quick check, not the fault-log unit test | Yes |
| The land robot rebased onto a fix-me commit instead of landing, because main's own check was red (the row above). One more branch check. | ~40 min | Knock-on of the row above | Yes |
| iPhone full runs: GitHub gave no Mac 4 times in a row (49561606726, 49594956995, 49599563061, 49618141564; TF-110). Paused; one retry set for 05:31 IST. | ~4 h of iPhone time (Android did not wait) | Cloud problem (GitHub capacity) | Yes |
| The default phone needs a new full run too: its last clean full run is from 13 Dec, and the changes since then reach native code. I had wrongly counted the default phone as done after the U731 part passed alone. | ~3 h added in parallel | My reading of the gate | Partly |

**Real app bugs found tonight:** one (the 18+ message said "above" on the join screen, where the box is below).

**What stops it next time:**
- Run `python -m pytest -q scripts/ci/test_test_faults.py` before pushing any fault row (lesson saved in the brain notes).
- Ask the gate for each lane's base before starting partial runs (`nightly_base` per lane), not after.
- Flows that tick a box "when visible" first look down for it (done in R-1059 for the 18+ box).
- Start iPhone full runs outside US working hours when GitHub Mac capacity is short.

## 15 Dec 2026: release 0.85.0 (new sign-in and gym join on both phones)

**The clock:** his release yes came at 10:31 IST: "release whatever is done if it's ready". At 18:00 IST the release was still not on Play. About **7.5 hours** of waiting, and more to come.

**What cost time, in order:**

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| 3 test groups red in the full Android run on the release copy (U630, check-in, U917). All three were wrong tests: the app had changed on purpose, and the tests still expected the old screens. | ~1.5 h (fix, then re-run) | Tests not updated in the same change as the app | Yes |
| Build check red: a hidden button name was left with no test, after the U917 test change. | ~45 min | A quick check (seconds on the laptop) was found in the cloud | Yes |
| Release check: the What's new line had no card tag above it. | ~5 min, but it needed one more full run | Release paperwork found on release day | Yes |
| Proof missing on 17 cards (runs named on the cards were too old or red). | ~1 h of writing; it waits for the final runs | Card proof left to release day | Yes |
| iPhone full run: GitHub had no free Mac, twice, each time after a 15-minute wait. | ~35 min | Cloud problem | Yes |
| iPhone run on the backup Mac: one rest-alert test red. The same test passed on the normal Mac with the same code. | ~1.5 h (re-run on the normal Mac) | Cloud phone difference (older iPhone system on the backup Mac) | Yes |
| The land robot could not land the branch: a conflict on an old commit. Fixed by merging main into the branch. | ~30 min | Notes pushed to main while code waited on a branch | Yes |
| Journeys on main red: a build tool could not be downloaded. A re-run passed. | ~40 min | Cloud problem (outside service) | Yes |
| The release gate needs a full Android run **with the owner's phone settings**, green on the first try. None existed since 13 Dec. | ~3.5 h (one more full run) | A gate rule not known until the release dry run | Yes |
| That owner-phone run: one test did not scroll to a button that sits lower with bigger text (U942). | ~3.5 h (fix, land, full run again) | Test not run with the owner's phone settings before the release | Yes |
| Default full run on main: one workout test red (U637, "Skip rest" stayed after the tap); the whole run stopped at the first red. The same test passed earlier on the same code. | ~3.5 h (full run again) | Suspected dropped tap on a busy screen; cause not proven | Unclear |
| The release script refuses because the app version was raised early by hand. | Small; the tag is placed by hand | Release step done out of order | Yes |
| An iPhone trial of only the rest-alert tests could not work: those tests need a workout that an earlier test starts. | ~40 min | Ran tests alone that cannot run alone | Yes |
| The robot rebased the fix branch because notes went to main while it waited, so the build check ran again. | ~35 min | Notes pushed to main while code waited on a branch (second time today) | Yes |
| The same owner-phone run: a second test red (U782B). The keyboard covered the "Last name" box at the bigger text. The shared join steps had this fix since 13 Dec; this one copy did not. Fixed before the next full run. | ~35 min (one more build check) | A test fix not spread to every copy of the same steps | Yes |
| The build check on that fix was red on 3 old problems, none an app bug: a parity check that had been skipped before (a join screen missing from the iPhone list), two fault rows naming the same run, and an old browser test that broke because its old commit fell out of the cloud copy. | ~45 min (one more build check) | Checks that run only sometimes; a test that breaks with time | Yes |
| Other chats pushed notes to main 4 times (19:33, 20:07, 20:16) while the fix waited to land. Each push made the robot rebase the branch and run the build check again. Fixed by putting my notes on the land branch and starting the robot only when the branch check and main's check were both green. | ~1.5 h | Notes pushed to main while code waited on a branch (by other chats) | Yes |
| iPhone full runs: GitHub had no free Mac 2 more times (normal Mac once, backup Mac for 4 of 5 groups). | ~1 h | Cloud problem (GitHub capacity, US morning) | Yes |
| A short Android run could not download an Android tool (NDK). Started again. | ~10 min | Cloud problem (outside service) | Yes |
| Both full Android runs had started at 20:27 on main's commit from just BEFORE the fixes landed (20:33). The default one stopped on a cloud phone crash (TF-109); the owner-phone one stopped on the already-fixed U942 (TF-101). Both started again on the fixed main. | ~3.3 h (the release moves from about 23:45 to about 01:30) | Full runs started on a commit that was about to be replaced; one cloud crash | Yes |
| The cross-role journeys could not download a build plugin, second time today (TF-108). Started again. | ~40 min | Cloud problem (outside service) | Yes |
| The 2 new full Android runs (21:13) waited in line behind the 2 old full runs that had already failed, because a newer full run now waits instead of cancelling the old one (R-1050). The start script still checks for the old "cancel" case, so it gave no warning. They started only when I cancelled the old runs at 21:42. Fix proposed to him: the start script cancels an old full run that already failed, and refuses when the old one is still green. | ~30 min | Process (two locks disagree) | No, until the fix |

**Real app bugs found by tests today:** none.

**What would have saved most of the day:**
1. Run the release dry run (`scripts/release.py <version> --approval ...`) the moment the last change lands, not after. It names every missing item in seconds.
2. Keep a green owner-phone full run on main every night, so the release never waits 3.5 hours for one.
3. Fill the card proof as each change finishes, not on release day.
4. Before a full run, run the changed tests alone with **both** phone settings (default and owner).
5. When a test fix lands, search every test for the same steps and fix them all in the same change.
6. Never push notes to main while a code branch waits for the robot.

## 17 Dec 2026 (night): plan pushes made three waiting branches build again

Three code branches waited for the landing robot: land/phones-before-landing (change 2), land/system-map and
land/effort-by-stage. My F406 plan commits went straight to main. Each held only a plan folder (openspec/changes/...)
and the tracker file. The robot treats docs/ as paperwork, but not openspec/ (scripts/ci/ci_scope.py PAPER_DIRS). So
each plan push counted as code: the robot rebased every waiting branch and ran its full build check again.

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| Change 3 plan (5acd56c9f, pushed 01:07 IST): all three branches built again (runs 49896572869, 49896562455, 49896550234; 35 to 43 min each). | ~2 h of cloud time; each landing about 40 min later | Plan folders pushed to main while code waited; openspec/ counts as code for the robot | Yes |
| Change 4 plan (f956b73a4, 02:16 IST): all three built again (runs 49905497665, 49905487077, 49905478030). | ~1 h 50 min of cloud time; about 40 min more delay | The same | Yes |
| Change 5 plan (4fee2c555, 03:11 IST): main moved again while those checks ran, so each waiting branch needs one more rebase and build check. | ~1 h 50 min of cloud time expected | The same | Yes |
| Change 2's builder counted 5 extra build checks on land/phones-before-landing (about 3 h) from pushes to main that the robot does not count as paperwork. Up to 3 of them are the plan pushes in the rows above; the rest came from pushes that changed openspec/config.yaml. | ~1 h 15 min of cloud time more than the rows above | openspec/ counts as code for the robot | Yes |
| From 05:11 IST (16 Dec 23:41 UTC) every landing-robot run crashed (runs 49934042187, 49934649778, then every half hour). Change 2's new robot sends a `key` input when it starts phone tests; 14 of the 15 waiting land/ branches were cut before it, their qa-device.yml has no `key`, and GitHub refuses the start (422). No land/ branch could land. The builder also deleted land/phones-proof on a wrong guess (its CI run 49934042106 was cancelled). | Landing stopped for every branch until the fix reaches main (open at 05:40 IST) | Change 2 was tried only on new branches, never on the branches already waiting | Yes |
| Change 2's proof runs (land/phones-proof, 17 Dec): the two small p1 runs (49948244413, 49948247015) waited in the queue about 1 h 30 min behind whole phone rounds of other branches. Then the owner-phone run's app build failed because a Gradle plugin download failed (`foojay-resolver-convention 0.5.0 ... was not found`); no test ran. `gh run rerun --failed` passed on attempt 2. | ~1 h 45 min of delay | Cloud: a busy queue and a failed download | Yes (cloud) |
| A phone run the robot starts never wakes the robot when it ends (no land.yml run at 02:48 or 03:17 UTC, when the two runs ended), and neither does a build check the robot starts. The branch waited for a sweep started by hand (robot run 49970831443, which landed it). | ~15 min | Process: GitHub starts no workflow from runs that the robot's own token started (review finding C1) | Yes |

**Fix:** (1) from 03:30 IST I push nothing to main until change 2 (R-1067) lands; my plans then go in one batch.
(2) Lasting fix, queued as its own small change: the robot treats openspec/ as paperwork. No test or build step
reads openspec/ (checked 17 Dec: `git grep openspec` in scripts, .github, apps tests, packages and deploy finds
nothing), so a plan push would land at once instead of starting a build check on every waiting branch. Planned as OpenSpec change plans-are-paperwork (card R-1076, 17 Dec 2026); it also lets the robot look past fix-me list saves, which start no build check.
(3) The robot crash: change 2's tasks 6.1a-6.1b (planned 17 Dec 05:40 IST, main 90259bb90). The robot prints GitHub's reason, one branch never stops it, and the fix goes straight to main through the emergency door of docs/LANDING.md, because the robot cannot land anything while it crashes. Lesson for every robot change: its plan names the branches already waiting (cut before the change) as a user state, and its proof runs `land.py status` on them before it lands.

## 17-18 Dec 2026: the preview test app (F408, card R-1071) took 17 hours to land

**The clock (UTC):** my last push to land/preview-phone-builds at 10:28 on 17 Dec (fed3c13c8). The robot landed it at
03:35 on 18 Dec (main 067902a97 -> 654f3f73b). Every build check (ci.yml) on the branch after that push was green:
10 runs, from 50031684105 to 50216878887. No test was faulty. The time went to the cloud and to the process.

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| The two phone runs (50036724269 emulator, 50036727912 owner phone) were started at 10:57, but most test jobs only got a machine between 13:00 and 14:05. | ~2 h | Cloud: the phone queue was full of other branches' whole phone rounds | Partly |
| One job in each run went red: owner 8-uat-e (UATF203) and emulator 4-workout (UATR630SHORT). In both, the app logged "our server address ... failed (no answer)" while the flow was meant to be online, so the crash scan counted it. The emulator job also saw a blank screen. Main's own phone run (49954327954) and other branches were red the same day. `gh run rerun --failed` passed both (emulator attempt 2 at 21:34, owner attempt 3 at 23:06). | ~4 h 30 min (red at 15:32 and 16:49, green at 21:34 and 23:06) | Cloud: the emulator's network dropped; a slow emulator | Yes |
| My background watcher looked for a red run created after the watcher started. These runs were created at 10:57, so it missed the red, and I found it only at 18:56. | ~2 h 10 min of the row above | Process: my watcher's filter was wrong (fixed: it now reads each run's own state) | Yes |
| The owner-phone rerun (attempt 2) was cancelled at 19:42 in the middle of part U709. No robot run says it cancelled it, so the whole run was cancelled from outside. | ~30 min | Process: unknown (maybe a session that cleans up old-commit runs; this run tests an older commit with the same change key) | Yes |
| Main moved by code 9 times while the branch waited, so the robot rebased it and ran the build check again each time (runs 50048124274 to 50216878887; 11 min to 2 h 12 min each). | ~8 h 45 min of build-check time, queue waits included; the landing waited for the last one | Process: one landing at a time; every code landing restarts the others | Partly |
| The build check on c99bb221e was green at 23:43, but no robot run started until I started one by hand at 01:14. Its timer (every 15 min) did not run between 23:31 and 01:14, and a build check that the robot starts never wakes the robot. | ~1 h 30 min | Process: GitHub's schedule did not run; the robot's own runs start no workflow | Yes |

**Fix:** (1) My watchers read each run's own state, not when it was created. (2) A builder whose branch is green and
sees no robot run for 20 minutes starts one: `gh workflow run land.yml --ref main`. (3) The planning chat decides
whether the robot's missed timer and the cancelled run need their own tracker row.

## 18 Dec 2026: archive of release-gate-per-test (card R-1069), land/archive-release-gate-per-test

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| The build check on b3ff020d6 (run 50219481635) went red in the "database" job only: "failed to bind host port 0.0.0.0:54322/tcp: address already in use", 3 tries, then "R-920: supabase start failed 3 times on a busy port". The branch changes only notes and specs, so no test was faulty. I ran `gh run rerun 50219481635 --failed`. | ~1 h (red at 03:49, found when my watcher timed out) | Cloud: the runner already had port 54322 in use | Yes |
| My older watcher only printed the robot status when it timed out, so I saw the red late. | part of the row above | Process: the watcher waited for main, not for a red run | Yes |

**Fix:** my watchers now also stop on a red `land.py status` line, not only on a landing.

## 18 Dec 2026: part 1b waited 16 hours for an owner yes nobody showed him (card R-1097)

**The clock (IST):** 17 Dec 20:26, the main chat told him plan 1b (desk-adds-missing-member, F400, F425, F426) needs
his answers. Its 3 questions and design board were then ready, with "Owner yes: (waiting)" in its Gate. 6 later
replies (18 Dec 00:43 to 12:34) said "Needs you: Nothing now". 18 Dec 12:38, he asked what happened to his
back-button report (F426). 12:41, his yes: "Yes all 3 picks".

| What | Time lost | Cause |
|---|---|---|
| His yes on 1b came about 16 hours later than it could have | 0 build hours so far: 1b builds after 1a lands and after F396, and 1a has not landed. His time: about 5 minutes to remember and ask. One extra turn of the main chat (about 250k tokens of context). | Process: "Needs you" was written from the newest side-session note, not from a live read of every open Gate. The 3 tracker rows said "waiting for your yes" only in their Details text, with status Planned and no Decide entry, so his "Waiting for you" list did not show it. No check compared "Needs you" with the open Gates. |

**Fix (DONE 18 Dec 2026, his yes "Yes, change the check"):** the existing "Needs you" check (needs_you_guard, a Stop hook) also reads
every Gate on origin/main with "Owner yes: (waiting)". If the reply's "Needs you" leaves one out, the reply is
stopped once and the list is shown. Proof: on main d86f87d50 the read prints desk-adds-missing-member; after R-1097 it
prints none.

## 18 Dec 2026: GitHub left queued jobs without a machine for about 4.5 hours (land/gym-card-offline-line)

Cloud delay, not a faulty test. Robot phone runs 50203975581 and 50203977802 and iPhone builds 50203980061 and
50203982274 were all queued from 01:46 UTC. CI 50213339700 sat queued for 5 hours until it was cancelled and started
again at about 07:00 UTC. GitHub status showed no incident, and only 12 of the 40 jobs were running. One cancelled
check also waited 68 minutes for a machine for its last job.

| What | Time lost | Cause |
|---|---|---|
| Robot phone runs and iPhone builds for land/gym-card-offline-line | about 4.5 hours | Queued jobs were never given a machine; a GitHub-side stall |
| CI 50213339700 | about 5 hours, until cancelled and restarted | Same stall |

**Fix next time:** a plain CI run stuck in the queue is cancelled and started again after 60 minutes. Change 11's robot
re-arm does not cover this, so it goes to the weekly review.

## 18 Dec 2026: F438 part A (card R-1088), preview/pick-exercises-by-body-part

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| The build ran its new phone parts in the cloud before the owner had the Preview app: Android part UF438A 4 times (50220827553, 50238638523, 50256013604, 50275887354) and the iPhone Plus trial group 3 times (50220842660, 50238655996, 50256032958). His rule preview-before-long-tests (17 Dec) says his "looks good" starts the long cloud tests. | About 10 hours of phone-run time (591 minutes in 7 finished runs; the GitHub robot started a second attempt of 50275887354 at 11:20 UTC), 6 of those runs red from faulty tests (counted in time-lost-to-faulty-tests.md) | Process: the plan put the phone proofs (tasks 6.1, 6.2) before the Preview (task 8.1); preview.yml reached main at 03:35 UTC, after the branch was cut; nothing refuses a phone run on a preview/ branch before his "looks good" | Yes |
| The Preview app could build only after main was merged into the branch (5dff7fce0). | About 15 minutes | Process: the branch was cut from a main without preview.yml | Partly |
| Two pushes were refused on the laptop (the phone-shard test, then a merge commit with no card id). | About 10 minutes | Process: the checks worked as meant | No |
| The GitHub robot started a second attempt of red run 50275887354 at 11:20 UTC on the same old flow, so it could only go red again. The build chat saw it at 11:26 UTC and asked the owner whether to stop it, instead of stopping it; the main chat stopped it at 11:44 UTC. | About 25 minutes of phone-run time (11:20 to 11:44 UTC), about 18 of them after the build chat saw it | Process: the build chat took a commit title ("only the bot or the owner can name a cancel", landing-train R-1091) as a rule for every run. The cancel guard covers only robot runs on land/ branches, and even those may be stopped with cancel_run.py. A robot also re-ran a red phone part on its own. | Yes |

**Fix:** the faulty-tests chat (F406 change 12, his yes 18 Dec 2026 16:22 IST) also weighs a check that refuses a phone run on a preview/ branch before his "looks good"; plans put the Preview task before any phone proof. A chat stops a run it knows will fail and reports it (the GitHub stop command for a preview/ run; cancel_run.py --who --why for a land/ robot run); the faulty-tests chat was told that a robot re-runs a red phone part on its own.

## 18 Dec 2026: test fix R-1089 (land/tf129-popup-cover) waited on log-file conflicts

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| Test fix R-1089 (land/tf129-popup-cover): both phone runs were green by about 13:30 IST (owner run 50219836127 passed on its re-run), but main had new rows at the end of docs/qa/test-faults.jsonl and docs/TIME-LOST/time-lost-to-faulty-tests.md. The robot cannot rebase a conflict, so it kept saying "rebase" until my watcher timed out at 16:48. Second time today on this branch. I rebased by hand to c1802e125. | ~3 h | Process: two branches that each add a row to the same end of a log file always conflict; the robot does not merge them | Yes |

**Fix idea (for the planning chat, not built):** mark the two append-only logs `merge=union` in .gitattributes, so a
rebase keeps both new rows by itself. Rows that edit an older line still need a hand merge.

## 18 Dec 2026: 1a (onboarding-signup-fixes, R-1081) sat idle waiting for a preview tool that was already on main

| What happened | Time lost | Cause | Waste? |
|---|---|---|---|
| The 1a build chat wrapped up at 08:37 UTC with "Next: when the preview build workflow is on main, push to preview/". preview.yml had been on main since 03:24 UTC (181a514a5). The chat waited until the main chat told it, then merged main into build/r1081-onboarding (51ccc080e) and pushed preview/onboarding-signup-fixes; the Preview run 50303770040 started at 13:20 UTC. | ~4 h 43 min (08:37 to 13:20 UTC) | Process: the chat wrote a "waits for X" line from memory and never re-checked origin/main before it stopped | Yes |
| The merge took about 10 minutes: 4 files clashed (the 2 fault logs, the owner inbox, the system map), and main had given system map id F-server-623 to 2 other rows, so the 1a row moved to F-server-624. | ~10 min | Process: the branch was cut from land/r1081-iphone-testflight, not main | Partly |

**Fix:** before a chat stops on a "waits for X" line, it checks X on origin/main (git log, git ls-tree) and writes what it read, with the time.

## 19 Dec 2026: testing chat, from the F438 chat's report (run 50443063623, about 15 min)
- What: a phone run on lab/f438-picker (new part ulabpick, the 4 "New routine -> Add exercise" states for his find #2) went red in its setup self-tests before any app step ran: test_qa_label.RetryList.test_every_no_retry_part_names_itself, because the new part's registration in apps/mobile/qa/run-device-qa.sh had no QA_ONE_TRY_PART declaration. Re-run 50444776220.
- Why the push did not stop it: that test reads apps/mobile/qa/run-device-qa.sh, but the ci.yml step that runs it ("Release-speed scripts and the release-ready count (R-898)") does not list that file in its READS, so the pre-push skipped it. The branch also lacks 0ff36ed69 (STALE-PUSH-CHECKS).
- Gap type: READS-LIST-INCOMPLETE (new). Fix: 12a A5 rest: add run-device-qa.sh to that step's READS, and a lint that every repo file a quick step's tests open is in its READS. A lab/ round on the old runner is not a faulty red, but it counts as a try-out round for this test.
- Not test faults: F438 CI reds 50442440067 (a hand-typed colour) and 50443675439 (a new unnamed control) were real bugs in the code, fixed in 25dcc816d and 72e3601cd.

## 19 Dec 2026: testing chat, from the F438 main chat (3 CI reds, about 45 min, real code bugs)
- 50443675439 and 50444882755: Phone-test tap lint (R-874), button and test names. Main has run this step at push since 0ff36ed69, but preview/pick-exercises-by-body-part lacked that commit (STALE-PUSH-CHECKS, the 3rd branch today). 50442440067: hard-coded colours (apps/mobile/test/theme/noModuleColours.test.ts), which no push step runs yet.
- Fix: 12a A5 rest (push checks read the step list from origin/main when it is newer; a fast test-file push step that runs noModuleColours.test.ts on .tsx changes). Now: merge origin/main into the branch.

## 19 Dec 2026: F438 build chat, try-out rounds 2 to 4 of part ulabpick (about 128 min, test faults, no app fault)
- Runs on lab/f438-picker, owner profile: 50444776220 (about 54 min), 50451408285 (about 43 min), 50456195148 (about 31 min). Target 2 rounds per test; ulabpick took 4 (with 50443063623 above).
- Cause 1, all 3 runs (and 50443063623): ulabpick was not in ALONE_PARTS in apps/mobile/qa/run-device-qa.sh, so the "only" check logged "UNKNOWN PART 'ulabpick' in only" and set the run red at the start, though the part still ran. Gap type PART-NOT-REGISTERED (new). Fixed on the lab branch in 0f5c15ca2. Fix for every part: 12a A4, qa_dispatch.py refuses an only= part that is in no part list at the dispatched branch.
- Cause 2, runs 50444776220 and 50451408285: state (iii) tapped the Chest tile after coming back to the Workout tab, which kept its old scroll position. The tile sat about 90% under the top edge, so the tap hit the status bar and "Next" stayed greyed. Gap type TAP-TARGET-MOSTLY-HIDDEN (new). Fixed on the lab branch in 41cc70e6b (drag to the top first). Fix for every flow: 12b shared "see then tap" step (target at least 50% visible; scroll a tab to the top on return) and 12a A6 check.
- Result, judged by steps and pictures: all 4 states listed exercises in "Add exercise" (states i, ii and iv in 50444776220; state iii in 50456195148, lab-picker-iii-4-picker-LISTED.png). His find #2 did not come back on this build.

## 19 Dec 2026 - F438 lab ulabtab (routines-first pictures), my own runner typo (F438 build chat)
- Runs on lab/f438-routines-first, owner profile: 50472007128 (about 36 min, text 1.3) and 50474855941 (text 1.0, started before the fault was seen; stops at the same line). Round 1 of target 2.
- Cause: the new runner part's helper `lab_tab_shots` read its optional 2nd word as "$2"; the runner runs with unset words as errors, so the call with one word stopped the whole run ("line 3516: $2: unbound variable") after the first picture. Gap type RUNNER-SCRIPT-NOT-RUN-LOCALLY (bash -n checks only the syntax; no local run of a new part). Fixed in 843c469d5 ("${2:-}").
- Re-run: 50475988189 (text 1.0, the set he sees) and 50476003295 (text 1.3 check).

## 20 Dec 2026 - main CI red from my fault-log rows (testing chat, F406)
- Run: 50563005933 on main (ci.yml, step "Test-fault log rows are valid (R-928)"); red about 1 h for every chat until 00d5891ac.
- Cause: rows TF-170 to TF-173 had a cause not in CAUSES, no run id, and a fix that was not a commit. I ran `test_faults.py check` before the push, but it reads origin/main by default, not the working copy, so it printed ok. Gap type CHECKER-READS-WRONG-COPY.
- Fix: rows fixed in 00d5891ac; always run `check --ref WORKTREE`. Fix to the stage (12d): the push check runs `test_faults.py check --ref WORKTREE` whenever docs/qa/test-faults.jsonl changes.

## 20 Dec 2026 - F438 plan B family: old checks not updated with an approved plan change (testing chat, from F438)
- Run 50565299848 (partial c,e,i,link, owner, 2d41f2ca9, 1 h 26 min, all lost; fault row TF-176, fix 9db9587fa): C (phase2-c) and E (phase3-e) want "(Morning|Afternoon|Evening|Night) workout done" but part B now names a body-part workout ("Back & Core done"); F (v0251-f) wants "Start empty workout", hidden by the closed "Train by body part" row. G and H1-H3C failed in the same chain (being checked).
- Same family: TF-174 (run 50528974433, about 26.5 min) and TF-175 (run 50562368548, about 33 min). Family total: about 146 min.
- Cause: an approved plan change (a hidden control, a new name made by unchanged words) shipped without updating every old check of that screen. The R-895 gate matches changed lines, not changed behaviour. Gap type PLAN-CHANGE-OLD-CHECKS-NOT-LISTED.
- Fix to the stage: the 12a gate refuses a push that changes a screen until its old flows pass a try-out (on land/r1099-12a-gate, try-out round 50570535760); 12b adds a plan-stage list of every flow that reads the changed screen. Fault row follows when F438 sends the fix commit.

## 20 Dec 2026 - 12a gate: a clean whole Android try-out lost after a rebase (testing chat, F406)
- Run 50570535760 (lab/r1099-12a-gate, both phone sizes, about 2.5 h) was clean, but the land push was refused as behind main (main changed 8 test files). After the rebase, the gate refused its own branch: a phone-tool change is keyed on main's tools, so the clean round no longer counts and a new 2.5 h round runs.
- Cause: design flaw in the 12a gate key (TRY-OUT-KEYED-ON-MAIN). Step that let it through: the 12a plan and its tests never tried a rebase onto a main that changed phone tools.
- Fix: lean-enforce part 1 keys the whole-run try-out on the branch's own changed files. Meanwhile other chats hold phone-tool landings until the gate lands.

## 20 Dec 2026 - F443 fix refused once by the card check (F443 build chat)
- Run 50613850693 on land/f443-photo-check (ci.yml, job check, step "No Gaps card check"), about 9 min; fault row TF-186 (PROCESS, card-paperwork).
- Cause: the fix commit's title named F443 and TF-138 but no R-<n> card, and no card existed. The laptop pre-push check printed clean because it does not run the card check. Gap type PREPUSH-MISSES-CARD-CHECK.
- Fix: card R-1110, commits reworded (CI 50615143630 green, main 69ae73740). Fix to the stage (owed, testing chat): the pre-push check runs card_check.py on the pushed commits.

## 22 Dec 2026 - release 0.86.0: two short refusals and one old unit test (testing chat, F406)
- Runs: 50977008222 (iPhone, 1 min, refused: ios-r950 and ios-r1014 must run alone; my list did not say so), 50973382121 (CI, 11 min: the commit had no "Old tests read:" line), 50981686374 (CI, 12 min, fault row TF-219).
- Also about 25 min of Mac time: iPhone name trials I approved twice, which the TestFlight check never counts for this release.
- Cause: nobody asked the release check for its whole list before the first run, and it did not name the iPhone tests. Gap type RELEASE-LIST-NOT-READ-FIRST.
- Fix (built, lands after the 0.86.0 tag): release_preflight.py also names what TestFlight needs; it runs before any release test starts.

## 22 Dec 2026 - "See request" (R-1124): the landing robot hid the "Phones-skip:" line
- About 45 min later on main, and 6 phone and iPhone runs started for a branch that changes the gym panel only (cancelled by hand: 51081179136, 51081183940, 51081189346, 51081194584, 51081200039, 51081209272).
- Cause: the branch carried a fault row that names its own commit. After the rebase the robot wrote the new commit ids in a commit of its own (fd5e3046e). That commit became the tip, and land.py reads "Phones-skip:" from the tip only.
- Way round used: the fault row was taken out of the branch and corrected on main after the landing.
- Fix (proposed, not built): land.py reads "Phones-skip:" from the newest commit that is not the robot's own. Sent to the testing chat.
- Also about 5 min: the first deploy try stopped at bundling, because the worktree had no @anthropic-ai/sdk. Install that one package with the versions of package-lock.json before "wrangler deploy".

## 26 Dec 2026 - landing of "only the red test runs again" (R-1293): about 27 minutes, no phone
- Run 51830975467 (landing robot, 2 min, exit 5): a push of land/ starts the branch's own land.yml, but its step takes the scripts of main. The branch's land.yml named a new test file (test_only_red.py) that main did not have yet. The robot's next start did the landing. First time, so no change of the framework.
- About 25 min: CI 51830975485 was green, but main had moved: the store read wrote docs/release/store-truth.json, which counts as code on purpose. The robot joined it and tested once more (51834536478, green, on main at 01:12 IST).
- For a release-critical landing: ask first which robot of main is due (store read at 05:47, 11:47, 17:47 and 23:47 IST), and keep papers off main until it is through.

## 26 Dec 2026 - two rows that stood in the wrong list (R-1293)
- TF-419, run 51837906731 (iPhone pictures of check-in by location, 20 seconds): PROCESS. One line of the run's own script got lost when two branches were joined. No test ran. The line is back, and a test reads every script of every workflow now.
- TF-423, run 51873464002 (the big test of the gym panel for the night of 26 December): a REAL fault, found by a right test: the bell kept its dot after a reply was read. No time was lost to a faulty test. Repaired before it went live.
- TF-427, quick check 51896615133 (2 minutes): the privacy notice got one sentence, and its entry was not written in the same commit (Websites). The check did its job.
- TF-428, quick check 51901069035 (2 minutes): a join commit of the panel had no R-number in its subject (Websites). The check did its job; the second one was green. From now on a join of two branches gets its own message with the R-number, never the message of git.
- TF-456, iPhone run 51920182734, second try (14 minutes): a service of the cloud Mac was stuck, so the app had no secure connection. No fault of the app or of the test.

## 26 Dec 2026 - import dues (R-1065): two red cloud runs (R-1065 chat)
- Runs: 51862726031 (9 min, TF-440) and 51864343953 (22 min, TF-441). No app fault in either.
- Cause 1: after the join with main, one pretend saver in a test missed a new step. Laptop tests do not check types. Way round: after a join, search every user of a changed signature by hand.
- Cause 2: two older browser tests held an old sentence and an old column list. The changed-words check did not see the sentence, because it was a template string inside another template string.
- Fix (proposed, not built): changed_words_guard.py also reads the pieces of a nested template string. To repeat it: put the old sentence back in desk-day-fixes.spec.mjs and run the guard with --base de825a6db; it passes and must fail.

## 27 Dec 2026: the quick check of the new gym panel was red (5 minutes, TF-484, no app fault)

- Run 52043386806. The test-fault row TF-482 named a commit that is only on another branch.
- Cause: all work folders on the laptop share one store of commits, so the laptop check found the commit. The cloud copy did not.
- Fix: the row says "owed by R-1363", the card that brings the commit to main. Before a row names a commit: `git merge-base --is-ancestor <commit> HEAD`.

## 28 Dec 2026: three small try-out runs of the demo gym were red (14 minutes, TF-537 and TF-540, no panel fault)

- Runs 52227752378 and 52238962211: a new test had no clock of its own, and a try-out branch did not carry the card file of its change.
- Run 52242671529: the job that proves "red on the old code" put the old panel code back, but kept the new unit test files, so the build stopped.
- Way round: before a push, run the date guard and the card check; a job with old code also takes the old test files.

## 28 Dec 2026: a try-out run of the Gym feed screens was red (30 minutes, TF-541, no app fault)

- Runs 52266013990 and 52266090638: a new card had a hidden name that no test used.
- Way round: a new testID and the test that uses it go in the same commit; run the tap names check before the push (seconds).

## 28 Dec 2026: the picture flow of the Gym feed was refused by the flow lint three times (35 minutes, TF-547, no app fault)

- Runs 52320101513, 52320185559 and 52325620431: two waits of 30 s where the rule says 40 s or more (centre-hurry).
- The first red quick check was there at 20:31 and was read at 21:05; two more pushes went up in between.
- Way round: read the result of the last quick check before a new push; the flow lint runs on the laptop in one second.

## 28 Dec 2026: cloud jobs waited 5 to 30 minutes for a machine in the evening (no fault of a test)

- One exercise film run asks for up to 20 machines. With the 10 phones of the 0.88.0 round, that fills the 40 jobs of the plan.
- Way round: at most 6 film machines at one time while a landing or a release round runs, 12 after midnight.

## 29 Dec 2026: the push of 0.88.0 to the landing robot was refused, 47 minutes (no fault of a test)

- The chat asked for the cloud check of a build branch. A landing takes only a cloud check of its own kind (`check/<topic>`), so the laptop ran all checks itself, and 3 of them ran out of time.
- Way round: the push script asks for the right kind first. Pushed again 15 minutes after the refusal.

## 29 Dec 2026: a red iPhone part of the 0.88.0 landing was read 2 hours 35 minutes late (TF-562, no app fault)

- Run 52368243190 has six parts. The part "workout" was red at 02:56; the last part ended at 06:28. The waiter looked at the whole run, so it saw nothing, and the board said "no red".
- Way round: the waiter reads each part of each run. The repair of one phone test kept all green parts (R-1293), so only this part ran again.
- The three small reds of the picture branch (runs 52367886960, 52367956364 and 52382368295) cost 28 minutes: a lint was run in a folder without the app code, and an exit code was not read.
- TF-558, run 52367956364 (picture run of 0.88.0, 18 minutes): APP_BUG, a real fault of the app (two saves that hit each other at the join). The same run was also red for a wrong test, TF-557, which has no row of its own: the picture block of part UBK called a shell function that is defined further down. The block has its own short runner now (6caa42fad).
- TF-567, run 52445215980 (first phone run of the real-server gift test, 11 minutes): CLOUD. The public server of Gradle's plugins gave no answer, so the app build stopped. No phone started. Started again as run 52446790424.
- TF-568, runs 52449514199 (iPhone trial, 1 minute) and 52447757939 (quick check, 4 minutes): PROCESS. The iPhone trial was started with step names in place of the trial's name; a new test file had one wrong type word (repaired in d02e970fc). No app fault, no phone started.
- TF-570, run 52466659847 (quick check of the black bar repair, 5 minutes): APP_BUG. Four gym pages had one new line in the wrong function and would not open. The type check found it before the join; repaired in ac7fe7976.
- TF-573, run 52478317750 (quick check of the plates repair, 6 minutes): PROCESS. My new test mixed a written date with the real clock; the fixed-dates guard refused it. No app fault, no phone started. Repaired in 136561524.
- TF-574, run 52480926429 (quick check of the Wednesday version, 6 minutes): PROCESS. Two work cards named a screen with other words than their own list. No app fault, all tests green. Repaired in 5640855f4.
- TF-575, run 52483146932 (quick check of the Wednesday version, 7 minutes): PROCESS. A new phone test tapped a button by its words and not by its hidden name. The same line was red in the two rounds before; only the last red line was read. Repaired in ae27af2c9.
- TF-576, run 52483217226 (whole code check of the Wednesday version, 20 minutes): PROCESS. The news of 0.89.0 had no last line "Stability improvements.", and one test wants it. No app fault, 12,376 tests green. Repaired in b1bf83d3b.
- TF-572, run 52474146302 (check of the version commit of 0.88.0, 13:06): PROCESS. Two hidden help pages were due at version 0.88.0; the test can see that only on the version commit. The tag was not set again: 0.88.0 was stopped at 14:39 (TF-577). Before each tag, the tests that read app.json now run on the laptop with the new number.
- TF-577, run 52474167050 (release build of the first tag of 0.88.0): PROCESS. The build stopped at its gate because the check of the tagged commit was red (TF-572). The repair touched a panel file, so the release check also wanted the journeys test (70 minutes); nobody had read the list of needed runs first. 0.88.0 was stopped; all of it is in 0.89.0. From now on the phone gate is read in the minute the release commit is up, not after the runs.
- Film run 52513968554 (no number: the films are no app test; drawing of 12 exercise films, 17:17): PROCESS. The drawing code used a module that it did not import, so 1 of 12 films stopped; 27 minutes. The code is repaired, and a check for names that do not exist runs before each upload of the film code.
- 28 Dec 2026, evening (no run was red): PROCESS. (a) A push to main had "[skip ci]" in its title, so no check started and the next chat waited about 50 minutes for a run that never came. (b) The Websites chat cancelled a run that another step still needed; it ran again, about 1 hour. Proposed locks: the push check refuses "[skip ci]" on main (waits for MAIN); the cancel tool asks who needs the run.
- TF-589, runs 52577629242 and 52577726310 (quick checks of two website branches, 29 Dec, 23:20): PROCESS. All tests were green. Two rows of the test-fault log had a cause name that is not in the list, so the check of the log was red; about 15 minutes of two cloud machines and one more round. The push scripts of the Websites chat now run the check of the log first.
- TF-586, run 52551510325 (iPhone tests of 0.89.0): PROCESS. The run did not start: GitHub refuses a run group name of 400 letters or more, and our list of 28 tests made 407. Repaired in 543bd5ab2 with a test. Price: the night runs started 35 minutes later.
- TF-590, run 52579761956 (quick check of safe buying): PROCESS. The date guard was not run on the laptop first. Repaired; one command runs all small guards now. Price: 5 minutes of one machine.
- TF-595, runs 52557974669 and 52617818602 (iPhone test of a dead internet line, 0.89.0): APP_BUG, small, iPhone only. The check-in page says "Your phone is offline" in place of "We could not reach the gym". Known problem of 0.89.0; repair is the first job after the release (R-1142). Price: about 75 minutes of one iPhone machine.
- TF-612, run 52691893959 (Android at the large text size, on the tag of 0.89.0): APP_BUG, small. A quick second tap in a closing list goes through to the page behind it. Repaired in 4b8b4f6f2 (R-1353), for the version after 0.89.0. Price: about 35 minutes of one machine; the release did not wait.
- 30 Dec 2026, run 52744726869 (safe buying, piece 5-uat-b): APP_BUG TF-619, small. A small save at the second of the join met a big save and was refused. No data lost. Price: 25 machine minutes to run that part again. Repair: card R-1407.
- TF-613, run 52727885051 (quick check of the guard for changed words): PROCESS. The rule for test lines was not run on the laptop first. Repaired; the look before a push runs it now. Price: 9 minutes of cloud machines.
- TF-628, run 52860788250 (quick check of the phone repairs, 31 Dec): PROCESS. The check of this log was red on row TF-618, which came from main with the join. No app fault. Main repaired the row. Price: 7 minutes of cloud machines.
- TF-671, run 53080389076 (quick check of the app package, 1 January 2027): PROCESS. Two repaired phone tests broke three rules for the writing of tests. No app fault. The small check before a push knows these rules now. Price: 7 minutes of cloud machines, and about 30 minutes of waiting, because my script did not see the red.
- TF-677, run 53132375321 (quick check of the Gym feed, 1 January 2027): PROCESS. The help list may hold 95 articles, and the Gym feed brought number 96. No app fault. The laptop could not start this test before; now it can, and the small check before a push runs it. Price: 16 minutes of cloud machines. The iPhone round beside it was green and counts.
- TF-678, runs 53158793467 and 53160533904 (quick check of the help video button, 1 January 2027): WRONG_TEST. One step of a new test waited for the end of an error answer, which is never told. Two small lists also had to grow: HQ's list of help names, and the list of outside addresses (youtu.be). No app fault. Price: 18 minutes of cloud machines.
- TF-680, run 53164346697 (quick check of the help video button, round 3, 1 January 2027): WRONG_TEST. The new test loaded a page again where a person taps, and it read the height of a title before its letters were loaded. No app fault. Price: 9 minutes of cloud machines.
