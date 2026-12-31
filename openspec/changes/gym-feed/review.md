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

# Review of the changed plan (31 Dec 2026)

Critic: a fresh goldfish-critic on the plan of commit b937ba5d8 (ranking inside Feed, one switch, tabs that stay in place), with the code and the database files. 16 points, 5 of them serious. All 16 hold. The repairs stand in the plan; nothing of it is built, only pictures are prepared.

| # | Point, in short | Repair | Where |
|---|---|---|---|
| 1 | Serious. The old list goes up at the save. The same number stands beside a name in the new ranking, so two friends with two phones find out who trains right now | In the lists for members a person who shares counts with the numbers of the new ranking. The owner's list stays as it is | D1.11; task 1.11; "a person who shares in the old list" |
| 2 | Serious. The reader's own place in the old list moves when a sharer saves | The same repair; a test asks for it | D1.11; task 1.11 |
| 3 | Serious. Two waiting posts, equal times and a wrong phone clock give wrong numbers | The server counts the ranking from the posts that show already. The Profile numbers stand on the person (true now) and on a waiting post (true when it shows). The clock of the server decides | D1.4, D1.10, D1.11; tasks 1.5, 1.6, 2.7; "two workouts wait at the same time" |
| 4 | Serious. A hidden workout counts again after off and on, or on a new phone | The list of hidden workouts stays on the phone at a switch-off; a new phone gets its own list from the server. Left: off, on and then a new phone | D1.4, D2.2; tasks 1.6, 2.6, 2.7 |
| 5 | Serious. The switch-off empties the note that the switch-off must still be sent | `offWaiting`, `visited` and `kept` stay | D2.2; task 2.6 |
| 6 | A person with 0 kg stands on top of the equal ones | A missing number is 0; a test | D1.12; task 0.1 |
| 7 | Hiding the only post takes the person out of the ranking and empties the page | The server counts exactly one less; the page keeps its numbers | D1.10, D1.11; "a workout that is kept private", "a workout was hidden" |
| 8 | Row in Feed and ranking page show two places after a save | Feed asks again when the own numbers changed | D2.3; task 2.9b |
| 9 | "You are the first" is false when others share but have no number | Workouts from before the switch count from the first day, so this is rare; then other words | D1.11, D2.4, D2.5; "others share but have no number" |
| 10 | Two friends see 13 and 12 for the same person | One line on the ranking page says when new workouts show | D2.4; "two friends compare their phones" |
| 11 | The owner is not told that the ranking goes too | The question names it | D1.8; task 1.14 |
| 12 | The tabs that stay: keyboard, two scroll handlers, the shop's wide chips | Written out | D2.7; task 2.4b |
| 13 | An old link to the ranking opens the page again and again | A request is answered once and cleared | D2.4; task 2.4b |
| 14 | Traps for the builder: 0225 is not in the server folder, a stand-in lives in a file that goes, wrong table names in step 6 and no task for it | Repaired; new task 4.7 | D3.3, D3.6; tasks 1.1, 4.7 |
| 15 | Two sentences disagree on a post that the gym removed | The numbers stay | D1.10; "the gym removed the only post" |
| 16 | An older app put back on the phone cannot switch off | A line in the help article | D3.5; task 3.10 |

Accepted, with the reason: the number of people who reached the gym's goal goes up at the save (no name, on no screen); a workout entered days late moves the number at that moment (it tells that the member uses the phone, not where the member is).
Found right by the critic: kg without body weight, the limits of a day, names and profiles by row in old apps, members whom the owner hid, the place of the tabs in the list, the challenge card.

**The finished database file, 31 Dec 2026** (a fresh reader read the whole of 0239 at 7932f4b33 before the live evening; no privacy leak, no data loss, no risk for a desk on that evening):

| # | Find | Answer |
|---|---|---|
| A | A workout that the gym removed, or that two reports hid, came back by "off and on" or "delete and save again" | Repaired: an empty row holds its place for 7 days (D1.6). Test block "back" |
| B | The ids of blocks were 1, 2, 3 | Repaired: random |
| C | One person counted as two reporters after a change of branch | Repaired: counted by number, kept only as a hash |
| D | A stop stayed for ever after the person was deleted from the list | Repaired: goes in the night, as a block does. A stop by MettleUp stays |
| A2 | Second read, of the repairs: a post with ONE open report still came back as a new one | Repaired the same way |
| E | More than about 2,000 sharing people in one gym: the old list, a very large save and the night can become slow | Not for tomorrow. Before a gym has 1,000 sharing people: time the old list and one save of 2,000 plans |

**Words, 31 Dec:** a fresh reader got only the words, no plan and no code (Gemini has no credit). 20 of 35 lines were clear. 14 of the other 15 and 2 of the clear ones have better words now (D2.5, D2.4, D3.2 to D3.5; tasks 3.6, 3.11). Two of them promised too much: "Other members see nothing about you" (older apps still show numbers without a name) and "Your posts are deleted" (likes and the photo go too). Kept, with the reason: "You will not see each other in Feed and in the ranking", because the name stands in the title over it.
