# Review: f378-watch-rest-screen

## Critic round 1 (goldfish-critic, 23 Dec 2026, 19:13 IST): 3 blockers, 11 fixes, 3 notes

After round 1 two decisions came: Aakash picked the look (top of B, lower part of A), and the steps come from the watch itself. The finds that were about
steps from the phone fall away with that.

| # | Kind | Find, in short | Answer | Where |
|---|---|---|---|---|
| 1 | Blocker | No way out when the "Next" line is missing | Right. Every bright rest has an orange line: "Next: ...", "Next: set 1 of 3" or "End rest" | design.md 4 "The orange line"; 3 new scenarios; tasks 1.4, 1.7, 1.9 |
| 2 | Blocker | The tap area lies over the numbers, -15 / +15 and "Previous" | Right. It is now y 238 to 304: right under -15 / +15, and it ends where the number boxes start. Those boxes swallow a tap. No automatic growth. "Previous" is inside on purpose: the area must be high enough for a wet finger | design.md 3; task 1.7 |
| 3 | Blocker | "A few minutes old" is not true for steps from the phone | Right. The watch counts by itself now | proposal.md; design.md D4 to D8 |
| 4 | Fix | The "remove it" sign can be replaced by the next item | Falls away: nothing is sent | - |
| 5 | Fix | The app's own dim screen shows "Reading..." and "Check strap" today | Right. They stay. The places follow what the watch can show at all | design.md D11; 2 scenarios; task 1.5 names WatchScreens.kt |
| 6 | Fix | D7 was wrong about the dim wait | Right. The step count is not in the snapshot, so it moves no wait | design.md D7 |
| 7 | Fix | The cloud check taps Skip's old place and would stay green | Right. New place, and the middle branch is a FAIL now | task 3.2; impact map |
| 8 | Fix | The cloud check cannot see the next set | `eOn` of watch-and-phone-agree task 3.7 gives a set with boxes | task 3.3 |
| 9 | Fix | No click library in the watch tests | No new library: real touch events in Robolectric, with exact points | task 1.7 |
| 10 | Fix | watch-first-sets is not named | It is in the start condition now | tasks.md top; design.md 8 |
| 11 to 16 | Fix, note | Only for steps from the phone | Fall away | - |
| 17 | Note | Read the Google Play health form | Right | task 2.6 |

## Critic round 2 (goldfish-critic, 23 Dec 2026, 19:40 IST): 2 serious, 1 blocker, 10 fixes and notes

| # | Kind | Find, in short | Answer | Where |
|---|---|---|---|---|
| 1 | Serious | A tap on "Not now" can press Done when the workout replaces the question | Yes: 3 seconds (15 after the link), and 500 ms with no tap | design D9; tasks 1.8; new scenario |
| 2 | Serious | A second tap on an effort number can end the rest | Yes: the line works from 1 second after it first shows | design 3; task 1.7; new scenario |
| 3 | Blocker | The sizes are not those of the pictures | No: the critic read the folder, which has later unsaved tries. Commit 920a48192 (run 51339177796, the pictures he picked from) has 36 px, 152 / 300, top 304. The plan now says how to read that commit | design 3; task 1.6 |
| 4 | Fix | Tap area too thin | Yes: y 238 to 304 | design 3; task 1.7 |
| 5 | Fix | Press look not decided | Yes: no grey box, the line turns white | design 3 |
| 6 | Fix | Steps checks cannot fail, or fail wrongly | Yes | task 3.3 |
| 7 | Fix | Old checks break or go blind | Yes, all three named | tasks 1.9, 3.3 |
| 8 | Fix | Faults in the new picture test | Yes: boxes cleared, 1 real pixel, text size 1.0, the two lines do not grow | task 1.9; design 4 |
| 9 | Fix | "3 of 3" alone; some never see the question | Yes: no number on it; What's new says to open the watch app and tap Allow | proposal; tasks 1.4, 2.4 |
| 10 | Fix | It can ask again after a permission from Settings | Yes: a permission seen on stores the key | design D9; task 1.8 |
| 11 | Fix | A jump at each start | Yes: no answer yet = can | design D11 |
| 12 | Fix | Steps vanish when the screen goes off and on | Yes: kept until the workout ends | design D7; task 1.8 |
| 13 | Note | "End rest" on the dim screen | Hidden when dim | design 3 |

## Impact scan at the build (task 3.1)

## Pictures for Aakash (task 3.5)

## Promises check (goldfish-promises, 23 Dec 2026)

| # | Find | Answer |
|---|---|---|
| P1 | A new date on the privacy notice makes every member tick again (a test ties the two), and gym sharing pauses until then | Nobody ticks again for this: the steps stay on the watch, and the consent is given there. The date moves, `TERMS_AGREED_VERSION` stays, and the test gets a list of dates that need no tick (task 2.9). Decided by the Watch Apps chat; legal words are Claude's call |
| P2 | The help article is at its limit of 120 words | A new article `watch-rest-steps`, marked `unreleased` (task 2.5) |
| P3 | "Tap the orange line" is false: the line has the gym's colour | Member words say "the bottom line" or "the line at the bottom" (tasks 2.4, 2.5). "Orange line" stays a name inside this plan |
| P4 | The website shows the old rest screen with Skip | 4 website pictures added to task 3.4 |
| P5 | No legal reason for heart rate and steps on the watch | A row in the table, English and Hindi (tasks 2.1, 2.2) |
| P6 | The privacy audit says "read on the phone only" | Corrected in task 2.7 |
| P7 | `healthConnect.ts:156` says "stop reading your ... steps" | No change: that sentence stands in the Health Connect question on the phone, and it is true for Health Connect. The watch count never reaches the phone |
| P8 | "Free on Wear OS watches" on the website and "MettleUp Plus adds the watch app" in the help | Not this change. The help article is marked `unreleased`: Plus is not on sale. One line to the main manager for the Websites chat |
| P9 | "The steps stay on the watch" promises too much, because the watch's own health app can sync its count | The words speak only for MettleUp: "MettleUp does not save or send your steps" |

## Review of the built code (fresh reviewer, 23 Dec 2026): 0 serious, 3 P3, 5 P4; all 8 repaired, tests not run yet (cloud)

| # | Find, in short | What was done |
|---|---|---|
| P3-1 | A double tap on the card before the steps question can press "Not now" for ever | The 500 ms with no touch also start when the question comes; StepsPrivateTest |
| P3-2 | A late answer for the old screen clears the listener of the new screen | The late answer only returns; `stop()` has always sent the clear already; StepsPrivateTest |
| P3-3 | Part D can be green with little proven | Its last lines count PASS, INFO and FAIL and name each check that is not PASS |
| P4-4 | Clock set back: no line and no way out | A wait under -3 s counts as waited; WatchLayoutTest |
| P4-5 | A late rest from the phone: the first second of the line is too short | Measured on the real clock (`wallClock`; the picture tests keep `now`); RestTapTest |
| P4-6 | Two taps on "Allow": the second answer is "no" | `onResume` reads the permission and can only switch the steps on; StepsPrivateTest |
| P4-7 | The log check does not read the two files that draw the number | It reads LogScreens.kt and WatchScreens.kt too |
| P4-8 | K-steps-tap can say PASS for a tap that hit the old question | PASS only when "askedSteps" is not saved after the tap; else INFO |

## Fresh code review (task 3.6, with watch-weight-reps-always), 23 Dec 2026, 23:26 IST

By a helper that did not build it; the whole report: code-review.md. No serious find: no way to lose a set, to save it two times or with wrong numbers.

| # | Find | Answer |
|---|---|---|
| 1 | No test covers the one line in MainActivity that calls `movedOn` and `named` | Two new checks on the cloud watch: K-new-exercise and K-not-saved in `scripts/ci/watch_feel.sh` |
| 2 | "Not saved" also goes when he adds a warm-up or moves the exercise on the phone | Accepted, known limit in the design: his numbers stay in the boxes |
| 3 | The screen is built again during "Not saved" in the same moment as the phone moves on | Accepted, known limit: "Not saved" stays until OK |
| 4 | The scenario "Tap with the phone away" says more than the app does | The scenario is corrected; the app acts as before this change |
| 5 | The step service refuses one time: no new try until the screen comes back | Accepted: the place stays empty, the rest works |
| 6 | What's new line 1 is not true for a member who said no | "can show" |
| 7 | An old comment at `restNext` | Corrected |

## Impact scan on the changed files (task 3.1, with watch-weight-reps-always), 24 Dec 2026, 00:35 IST

Tool: impact_scan.py on the 14 app and check files that differ from `lab/watch-first-sets` (9f7754a03), and on the words "Skip", "New exercise", "Check strap", "Next exercise".
- No new neighbour. The watch files belong to the map rows F-watch-100, 101, 103, 106, 107, 109, 121, 122 and 124; all of them stand in the impact maps of the two plans.
- "New exercise" is also the name of a form on the phone (make an exercise of your own). The two never stand on one screen: no change.
- "Next exercise" stands in no text of the watch any more; the words are left in comments, in What's new and in the phone's superset code.
- The watch's AndroidManifest.xml was in no row of the system map. It asks for the steps permission now, so it goes into F-watch-124.

## Real pictures of the built app (tasks 3.4 and 3.5), 24 Dec 2026, 00:52 IST

Run 51413564713 (e49f22e4c), 7 round watch sizes, all picture checks green. Three sheets for the main manager: D:/Brain/Handoffs/2026-12-23-new-setup/pictures-rest-screen.
- Read by eye: normal, dim, "Check strap", no steps permission (heart rate in the middle), long name, "10:00" with 28,640 steps, "End rest", all sets done, "Saved", no line yet, the steps question on 3 sizes, "New exercise" on 4 pictures.
- The gap between the clock and the exercise name, measured in the picture on the 456 px design: 22.0 (456 px), 21.5 (466 px), 21.9 (396 px, 198 dp), 22.8 (480 px). Option B, which he picked for the top part: 22. Option A: 17.
- Dim screen: the same brightness as the picked picture, also the light heart mark.

## Fresh eyes on the pictures (task 3.6), 24 Dec 2026, 02:28 IST

By a helper that saw only pictures: before = the pictures of watch-first-sets (folder f510run), after = run 51430108458 (053378ab9). 16 finds; I looked at each picture myself. No repair is needed before the landing.

| # | Find | Answer |
|---|---|---|
| 1 | New exercise: the tick stands where the arrow stood; an old habit can save a set too early | Accepted. The arrow page is what he asked to lose. The tick stands there on every other set too. What's new tells it. A wrong set is corrected on the phone, as today |
| 2 | The orange line does not look like a button | As he picked (option A, lower part). Its tap area is 320 x 66 px of 456 |
| 3, 15 | "No line yet" and "End rest" say little | As planned: the phone has not said yet what comes next; "End rest" comes then |
| 4 | Is "Bench Press" done or next? | The name on a rest is always the exercise of the "Next" line |
| 5 | All sets done: two instructions | Decided by the main manager, 24 Dec, 00:52 |
| 6 | "Check strap" above "bpm" | Accepted: "bpm" names the place, so nothing jumps when the number comes back |
| 7 | "steps" of what? | The question says "daily steps" one time; the picked picture has "steps" |
| 8, 13, 14, 16 | Two like lines, the tip, the place of the heart rate, empty places | As picked, or as before this change |
| 9 | Reps are picked first on a new exercise | As before on every set: reps change most. One tap on the weight box picks it |
| 10 | "10:00" is near "+15s" | True: 7 to 9 px of 456 on the right, 14 to 17 on the left, on all sizes; only for a rest of 10 minutes or more. As before this change. P4, for a later watch batch |
| 11, 12 | A long name is cut or tight | As before this change |
