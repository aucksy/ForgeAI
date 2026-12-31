# Review: apple-watch-first-test-build

## The fresh critic
A fresh goldfish-critic, 25 Dec 2026, on commit 5ec3a3671: 18 points, 7 blocked the build. The main chat settled each one. The finds stand here in the plan writer's words, made from the main chat's answers.

| # | Find | Answer | Where |
|---|---|---|---|
| 1 | A watch build could be older than the iPhone app that is out: the plan looked at the release tag, and the iPhone app is the commit of the newest green upload | Yes. `watch-first` 3 wants that commit inside, number 5 stops at a higher version at Apple. `actions: read` for the job | design 3; spec "the commit is older than his iPhone app" |
| 2 | Nothing proved that the commit was tested or had the real pages | Yes. `watch-first` 1, 2 and 4: pages, main, green runs for the same app files. Papers of other chats on main do not count, or the check would never end | design 3; spec "the commit is not tested" |
| 3 | The icon check stops a `try` on a branch that has no icon yet | Yes. `try` warns, `upload` stops. The icon is in `build/apple-watch-live`, commit 90542a035 | design 3, 8; tasks 2.2, 4.1 |
| 4 | A set that the phone could not save gets lost at Finish | The list says it. R-1169 waits for his yes and is not demanded | real-watch.md, "At the end" |
| 5 | His tester address was guessed: the Account Holder | Yes. He is asked; the address stands only in the secret `TESTFLIGHT_EMAIL`; the log says matches or does not match | design 3 number 6, 7; proposal, question 3 |
| 6 | The rights of the apps were read only after the export | Yes. In the archive check: the watch app none, the iPhone app exactly those of a normal build | design 3; tasks 1.4, 2.2 |
| 7 | A line of the papers landed before the thing it names | Yes. The sentence for the system map is in part B. F-watch-3401 and F-watch-3402 stand in `wt-watch-plan2`, not on main | tasks 2.9 |
| 8 | A red Mac job skipped the last check, and a build could stay at Apple unseen | Yes. `always()` and not skipped. The beta review stops while that job is not green. It reads the job and not the run: a Mac job that failed before it sent something must not block Mobile for ever | design 2 S2, 3 `after` 1, 6 |
| 9 | After a normal update the watch app can still stand there, and a set goes nowhere | Yes, one line in the list | real-watch.md |
| 10 | GitHub may refuse the tag of a watch build | Yes. No tag at all, the list of runs is read by title | design 6 |
| 11 | The pages are not built, and the watch could hold up the store build | The pages are built in `wt-watch-plan2` (6ec960556), not tested in full; the critic read an older copy. New rule: the store build goes first | design 2 S5, 8 |
| 12 | The warning step can make a normal upload red | Yes. `continue-on-error` until R-1168, task 10.3 | design 6; patch 2 |
| 13 | The package runs its scripts beside the Apple key, and is not locked | `--ignore-scripts` and the exact version. No lock file: it needs one run to make it and a second on a Mac to prove that Expo finds the package in another folder | design 4 |
| 14 | An address can reach the log by another error, or as `%40` | Yes. Clean around the whole `main`, for each kind of error, with a test | design 3; task 2.4 |
| 15 | Questions to him that nobody had written down | Question 4 (watchOS) went to him on 25 Dec, 08:03. It and question 3 must be answered before task 4.2 | proposal, Gate |
| 16 | The count of normal builds took broken ones and watch builds | Yes. Only `VALID` ones that are not from a watch run. Every normal upload had number 1 (Mobile confirmed it). **Mobile uses the run number of the workflow**: this change builds it for them | design 2a, 3 |
| 17 | Four small cases without an answer | (a) an error in a check: `try` warns, `upload` stops. (b) two tester records: those of our app; still two: stop; all pages are read. (c) three tries with 10 seconds, then "not known" and red, and `watch-after` still runs. (d) no mark: switched off, one line to the main manager, no second upload before the repair | design 2, 3 |
| 18 | `WATCH` is a name that other tools use | Yes. `APPLE_WATCH_MODE` | patch 2 |

After it, the same day, from the Mobile chat: the build number of every upload (design 2a, tasks 1.1 to 1.5, `1-build-number.patch`). No fresh critic has read that part; task 1.5 has its own review.

## The writer's own hard questions (25 Dec 2026, no run, no second person)
| # | Question | Answer | Where |
|---|---|---|---|
| 1 | Can the watch build block the iPhone app that goes to Apple? | It could, by its number. Now one counter gives both numbers, and it stops when a normal build is on its way (design 2a) | design 2, S1 |
| 2 | Can "Friends test" get it? | It could, by "the newest build". Closed two times: Apple's mark, and `pick_build` | design 2, S2 |
| 3 | What if Apple ignores the mark, as in 2024? | The mark is read after the upload; missing = switched off | design 3, `after` 2 |
| 4 | The yes for the name but no yes for the upload? | `try` sends nothing | design 1 |
| 5 | Does an older app open newer workouts? | Not from us (`first` 3 and 5), and his list says never "Previous Builds" | design 6 |
| 6 | His address in a public log? | Never printed, also not in an error | design 3 |
| 7 | Can the tag of a watch build look like a release? | There is no tag any more (critic 10) | design 6 |
| 8 | GitHub refuses the tag, because the branch changes a workflow? | There is no tag any more (critic 10) | design 6 |
