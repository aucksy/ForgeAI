# Review: f378-watch-rest-screen

## Critic round 1 (goldfish-critic, 23 Dec 2026, 19:13 IST): 3 blockers, 11 fixes, 3 notes

After round 1 two decisions came: Aakash picked the look (top of B, lower part of A), and the steps come from the watch itself. The finds that were about
steps from the phone fall away with that.

| # | Kind | Find, in short | Answer | Where |
|---|---|---|---|---|
| 1 | Blocker | No way out when the "Next" line is missing | Right. Every bright rest has an orange line: "Next: ...", "Next: set 1 of 3" or "End rest" | design.md 4 "The orange line"; 3 new scenarios; tasks 1.4, 1.7, 1.9 |
| 2 | Blocker | The tap area lies over the numbers, -15 / +15 and "Previous" | Right. It is now y 246 to 304: 9 px under -15 / +15, and it ends where the number boxes start. Those boxes swallow a tap. No automatic growth. The lower half of "Previous" is inside on purpose: the area must be high enough for a wet finger | design.md 3; task 1.7 |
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

## Critic round 2 (steps from the watch, the question screen, the orange line)

PENDING

## Impact scan at the build (task 3.1)

## Pictures for Aakash (task 3.5)
