# Review of phone-small-faults-1 (R-1277)

A fresh reader (goldfish-critic) read the plan and the code on 28 December 2026, 00:46 to 00:51. The reader got the plan and the code, not my view. Each find was then checked in the code.

| # | Find | Size | Answer |
|---|---|---|---|
| 1 | Offline, the trainers switch was still missing, and the page said "nothing to switch" | Blocker, privacy | Repaired: a switch that is on always shows; scenario F1d |
| 2 | Offline, a switch went away as it was tapped | Major | Repaired: a switch that was on when the page opened stays until the page is left; F1b |
| 3 | The page said untrue things while it waited, or after a failed read | Major | Repaired: the leaderboard has four states; "Asking your gym…" while it waits; F1c, F1e |
| 4 | A plan that is on the phone already would lose its first rename, and each later one | Major | Repaired: the name is remembered before the rename; F6d |
| 5 | "Update ready" could promise an update that Play does not have | Major | Repaired: the words say only that the watch has an older version; F7 |
| 6 | The Kotlin test does not run in ci.yml | Major | Repaired: tasks 1.1 and 3.1 name wear-build.yml, and GymTap.kt goes into its path list |
| 7 | An iPhone could get the Android photo card after a restore | Major, few people | Repaired: the card is Android only; F2b |
| 8 | "Join your gym" could keep the tap of "Check in" | Minor, not proven | Repaired: both states set their own tap; F4b |
| 9 | "Check in" is a small target | Minor | Repaired: the space around the words belongs to them now; nothing moves |
| 10 | A line named the name switch while it was hidden | Minor | Repaired: the name switch shows when the gym mates switch shows |
| 11 | The same routine shared again can make a second folder | Minor | Accepted, once for each routine; written in the impact map |
| 12 | Six places where a builder must guess | Minor | Repaired: each file is named in the design |
| 13 | Scenarios with no real proof; the line about who it reaches | Minor | Repaired: two pages are drawn in tests; the line is corrected |
| 14 | "Unrestricted" is not on every Android | Minor, not proven | Repaired: the words name "Battery" and what to allow, not the name of the switch |

Not read by the reader: gymReport.test.ts (I read it: it has no demo, so it stays as it is) and the rows of docs/system-map (task 3.4 updates them).
