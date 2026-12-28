# Review of the plan (28 Dec 2026)

Critic: a fresh goldfish-critic, extra high effort. 29 points. "True" = the point holds and the plan has the repair. Looked up in the code: 1, 3, 4, 5, 7, 12, 13, 14, 20, 22, 25, 26, 27, 28. Judged from the text of the plan: 2, 6, 8, 9, 10, 11, 15, 16, 17, 18, 19, 21, 23, 24, 29. All repairs concern this plan; nothing of it is built yet.

| # | Point, in short | True? | Repair | Where |
|---|---|---|---|---|
| 1 | Challenge days could be missed | True | The server says which days it needs, asked after each save and at the start; no deleting call on the phone; the function never writes a result, so a late phone counts as before | D1.4, D3.1; tasks 1.11, 3.2; five new "still works" scenarios |
| 2 | Ids and order follow the hour | True | Random ids for posts and people; the order inside a day follows the random id | D1.1, D1.4; tasks 1.2, 1.6; "the hour stays private" |
| 3 | A fault in the trigger | True | The person is closed in a block of its own, the fault is written with its 5-character code, dates through `_iso_day`, a refresh each night | D1.3; task 1.3; "a fault while the gym's list is saved" |
| 4 | Route of the like pop-up | True | `/shop/feed`, `ref_id` = the poster's member id, a test through both checks | D1.7; tasks 1.7, 2.4, 2.15 |
| 5 | Switch for all gyms | True | `_feed_live()`, one line, gives the state `gym_off` | D1.3, D3.6; tasks 1.2, 1.4; "feed switched off for all gyms" |
| 6 | Write calls name no visibility rule | True | Like, report and block go through `_feed_sees` and `_feed_sees_post`; the same answer as for an unknown id | D1.3, D1.4; tasks 1.7, 1.8 |
| 7 | Under 18 by the gym's list | True | State `minor`, hidden at once, deleted the same night, a page with a way out | D1.1, D1.3, D1.6, D2.5; task 1.3 |
| 8 | Promise on the time of day | True | "Never the hour" everywhere; three show times | D1.4, D2.4, D3.5; question 3; tasks 1.2, 1.6, 4.4 |
| 9 | Taking back must not wait | True | Off, drop and keep are always sent and always done | D1.4, D2.3; tasks 1.5, 2.7 |
| 10 | Old posts on the phone | True | A fresh first answer replaces the kept list whole; older pages are not saved | D2.2; task 2.6 |
| 11 | Numbers of a regular member's profile | True | `weeks` with all posts of 12 weeks, text for 40, `before` | D1.4; tasks 1.6, 2.1 |
| 12 | Undo and changed functions incomplete | Partly | Four changed functions, not five: `_alert_needs` gives 'action' to every kind it does not name (0193), so it stays. Both kind checks and the seven keep_rules rows are in the undo; CI runs undo and redo | D1.1, D3.6; task 1.1 |
| 13 | Files that must be there first | True | Stop-check for 0189, 0191, 0202, 0205, 0207, 0223 | D1.1; task 1.1 |
| 14 | Hook of an edit | True | One hook, `phoneAfterWorkout`, after the commit | D2.1, D2.3; task 2.8 |
| 15 | Photo and name after a plan ends | True | See M10 | D1.6, D3.5; task 1.10 |
| 16 | Blocks and stops in other branches | True | Matched by list entry or number, a stop holds in all branches | D1.1; tasks 1.8, 1.9 |
| 17 | Message before the app is out | True | `FEED_APP_OUT`; a line until then | D1.8; tasks 1.14, 3.11 |
| 18 | Number rule against its own test | True | Indian mobile numbers only, in the usual groups. With "10 digits starting 6 to 9" alone, "8x8 100 120 140" would still be caught | D1.5; task 1.2 |
| 19 | Filter and the exercise key | True | Every exercise name and the first name are tested | D1.5; task 1.2 |
| 20 | No helper for the challenge object | True | `member_board(p_key)->'challenge'` is called | D1.4; task 1.11 |
| 21 | Three missing answers | True | `count` in the answer `on`; CLOSED waits up to 7 days; `morePhotos`, at most 3 more calls | D1.4, D2.3; tasks 2.7, 2.9 |
| 22 | HQ's mail | True | Two counts, a budget of 3 calls, an evening mail before the night | D1.9; task 1.18 |
| 23 | Store rules | Taken over (not proven) | HQ sees blocks; Google's rating form; "no tolerance" in the terms | D1.9, D3.5; tasks 1.9, 3.9, 3.12 |
| 24 | Two people could hide anybody again | True | After "kept" the same content is not hidden by new reports | D1.4; task 1.8 |
| 25 | Which branches the desk sees | True | See M9 | D1.4; task 1.9 |
| 26 | HQ removes in a gym on hold | True | HQ's way of 0037 | D1.9; task 1.9 |
| 27 | Pro rule of the challenge card | True | The test stays | D3.1; task 3.1 |
| 28 | "Totals are deleted" | True | The server deletes all rows of the member, not only 31 days | D3.1; task 1.11 |
| 29 | Off before the account deletion | True | No call of its own; the server deletes both together | D1.6; task 2.14 |

| Decision | What changed | Where |
|---|---|---|
| M1 Three show times | 10:00, 15:00, 22:00 | `_feed_show_at`, question 3 |
| M2 No "new likes" in Feed | Column of the answer, words, tests and UAT line gone | D1.4, D2.4; tasks 2.9, 4.4 |
| M3 Line about the person stays | No change | - |
| M4 "Tell a gym mate", "Hours each week" stay | No change | - |
| M5 The old functions follow the feed's access rule | Separate change, as the plan says already | tasks, head |
| M6 demo-gym-shows-today first | Stands already | D3.6 |
| M7 "Never the hour" | See 8 | - |
| M8 Four cuts | No notice to reporters, none for a removed photo, no line under "My gym", no question for a new photo ("Use my profile photo" instead) | D1.4, D2.4, D2.5; specs |
| M9 Desk | Own gym; all branches only for a person who has them today | D1.4 |
| M10 After a plan | Name, photo, line, switch deleted 90 days after the 15 days | D1.6 |

Found while repairing:
- The Hinglish file is `src/crm/lang/hinglish.ts`, the price tests are `pricesOneSource` and `plans`, the HQ mail test is `deploy/hq/needsMail.test.mjs`, the papers' texts live in `docs/legal`: all corrected.
- "Not in the old lists" was not right while a challenge counts workouts: a member with the new version can stand there as "A member". The scenario says so now.
- The app has one call of `finish`. The way from the watch to it was not followed through the watch's own code: task 2.8 begins with that.
