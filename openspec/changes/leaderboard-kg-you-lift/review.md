# Review of the plan (24 Dec 2026)

A fresh critic read the plan and the code. The main chat sent the 10 finds; the planner checked each one again in the code. Nothing was run.

| # | Find | Severity | Checked again | Answer in the plan |
|---|---|---|---|---|
| 1 | In a running kg challenge an old version keeps body weight and can reach the goal, while an updated member drops below it | P1 | True. The challenge and the list add up the same days (`gym_member_days`, 0091 `_challenge_value`) | No old count for a running challenge: it would keep body weight on the list for up to 31 days, against the owner's words, and it would not even out the old versions. A next-start rule needs a second kg on the server. Picked: one rule, and both halves are told in the owner summary, the panel's news, the kg goal's hint and task 6.8 (D6, D9) |
| 2 | "Dips" takes reps only, so the phone flows cannot pass | P1 | True (`catalogData.ts` `chest_dip`; the weight box shows only when the kind has a weight). Also found: `sub-uat-r439-set.yaml` looks for "weight," and this box is called "added weight," | Tasks 5.1 and 5.2 use "Weighted Dip" and the box by its own name; test 1.1 names the catalogue exercises |
| 3 | An ended challenge shows a kept result for 7 days, so the line would be false there | P2 | True (0091 `member_board`) | `kgNoteInChallenge`: only while it runs; test 1.5 holds the last day, the day after and 7 days after; new scenario |
| 4 | Winners stay on the panel for 12 months, and "Copy this list" copies them | P2 | True (0091 `owner_challenges`; `challenges.ts` `winnersText`) | The table "Who else sees this member's kg", the known limits and one line in the owner summary |
| 5 | The server clears from 31 days back, the phone sends from 30 days back | P2 | True (0037 line 318; `leaderboard.ts` `boardFromDay`). The server would take the day (40 days at most, from 31 days back) | The spec is right now. The repair is not in this plan: the privacy notice says "each day of the last 31 days. Nothing else", 32 days are more than that, and a changed notice asks every member to tick again. Own row, named in the report |
| 6 | The order broke the rule that the panel goes live first | P2 | True | D13 is now panel first. Each panel text names app version 0.87.0 and what older versions do, so it is true before and after |
| 7 | A reinstall that joins two entries keeps the greater kg | P3 | True (0189 line 375) | Scenario, user state and known limit; the next send puts it right |
| 8 | Assisted exercises logged with a plain weight | P3 | True (`catalogSync.ts` `linkLogType`: such an exercise is not linked as assisted) | Known limit and user state |
| 9 | `flows_to_check.py` has no entry for `u1131g`; `qa-device.yml` line 38 has one | P3 | True; for iPhone it has `ios-r1131-gym` | Task 5.1 names the real places; task 5.2 adds the iPhone line |
| 10 | The card's line was not true for assisted machines; the panel's empty kg list | P3 | True (`Challenges.tsx`, one empty sentence for both lists) | New line on the card with "Assisted exercises count 0."; new empty sentence for "Kg lifted" on the panel, in both languages |

Kept, because the critic called it right: `barSetKg`, the member's own totals, the full send at the first open, both files off the R-858 list, the two new empty lines. No find was wrong.
