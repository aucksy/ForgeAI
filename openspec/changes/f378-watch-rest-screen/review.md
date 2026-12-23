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
