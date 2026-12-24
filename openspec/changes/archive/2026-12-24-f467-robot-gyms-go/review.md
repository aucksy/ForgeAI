# Review: f467-robot-gyms-go

Two fresh read-only reviewers, 23 Dec 2026: goldfish-critic (plan against code and system map) and goldfish-promises (owner
promises, legal texts, money). Both: no blocker, no way found to delete or hide the real gym or Crispy Curves. Every point
below was checked against the code by the managing chat before the plan changed.

## Critic

| # | Finding | Answer |
|---|---|---|
| 1 | "Used after its first day" protects nothing at 7 hours; the desk register's phones are never read; a gym with no staff passes | TRUE. Claim removed; rules added (D1). Its "require a robot staff row" would have broken the clean-up: 51 of 103 live robot gyms have none, only a test owner key. So: staff row or owner key |
| 2 | A wrong delete leaves no name and no backup | TRUE. Every deleted code goes in the audit row (D2). "Cannot be brought back" is in the owner summary |
| 3 | A real gym hidden by mistake has no way back | TRUE. By-hand steps in D8; the tighter rules make it less likely |
| 4 | The check misses OWNER_PHONE, TRAINERS and the 900000 numbers | TRUE. D5 rule 2; 900000 is in the rules (16 live robot gyms use it) |
| 5 | A stopped clean-up is seen by nobody | TRUE. Hiding ends at 14 hours, so robot gyms come back into HQ's list by themselves (D4). No new check |
| 6 | The live proof uses the rules to check the rules | TRUE. Task 4.4 counts by name, whatever the rules say |
| 7 | HQ's log would show no number | TRUE. The number goes in the reason, which the page shows; plain action words wait for the next HQ deploy |
| 8 | No exact pattern for quoted names | TRUE. Pattern and its one exemption are in D5 rule 3, run on the repo; an unknown name is refused at run time |
| 9 | "Iron Temple Fitness" gyms pile up | TRUE. The script renames its gym after the picture (D10) |
| 10 | HQ's System page still counts robot gyms | TRUE, accepted in writing: unchanged from today |
| 11 | Re-running 0172 brings the old versions back | TRUE. Header line in 0172, full undo in 0174 |
| 12 | F-server-505, the step-name hit, the UAT exception | TRUE. Tasks 5.1, 2.2, 4.2 |
| 13 | Numbers do not agree | TRUE. One set with dates |

## Promises

| # | Finding | Answer |
|---|---|---|
| 1 | A lifetime plan set by hand in HQ is not protected | TRUE (0030: no end date, no payment row). Rule added |
| 2, 7, 8 | The register, no-phone members, and other phone tables | Rules added, except a no-phone member with no app account: 45 live robot gyms have them, so they cannot be told apart by that |
| 3 | Same as critic 1 | Done |
| 4 | Same as critic 2 | Done |
| 5 | "Owner's yes, every time" needs a named exception | TRUE. Point 3 of the summary asks for a standing yes; GYM-DELETE.md gets the line (3.5) |
| 6 | HQ hides a match at once | Accepted: the same tightened rules |
| 9 | Members' online payments sit in the web database | Live read 23 Dec: 0 connected payment companies, 3 requests in all, none live. Read again before the live change (4.3) |
| 10 | Leftovers | Listed under Out of scope |
| 11 | A stranger could own a robot number | Accepted, in Out of scope |
| 12 | 30-day promises break only on a wrong delete | Points 1 to 4 |

Live check of the tightened rules, 23 Dec 2026 03:09 UTC (counts only): 103 "QA ..." gyms, 0 refused by any added rule.

## Code review (task 4.2, fresh reviewer, 23 Dec 2026, on 1b40e94c6)

No serious find: no normal way for a real gym to match the rules. Read only; the SQL tests run in CI.

| # | Finding | Answer |
|---|---|---|
| 1 | The HQ "real gym is not hidden" checks could not fail (gyms made at the test's own now()) | TRUE. The three gyms are now one minute old |
| 2 | paid_until, plan and billing are not tested alone | Not possible: gyms_plan_billing_check (0030) lets no gym have one without a plan and a billing. The plan test covers a gym with no end date |
| 3 | The written undo for HQ left an "end if;" behind | TRUE. Header of 0174 corrected |
| 4 | A demo gym (owner key only, no staff) that a visitor names exactly like a robot gym, with no real phone in it, is deleted | Accepted: 51 of 103 live robot gyms are made this way and cannot be told apart. Named to the owner in the live yes question |
| 5 | The "touched after a day" rules do not protect at the first run | Known, written in D1 |
| 6 | A failed rename of the store-picture gym is easy to miss | TRUE. The run now shows a warning; the pictures are still good, so the run stays green |
| 7 | The gym-maker check missed subfolders, .js/.mjs files and a function name in a variable | TRUE. It now reads them all and fails on a maker it cannot read |

Landing run, 23 Dec 2026: CI 51240742061 green on 38ff3cba2 (database, check, panel, mobile and the three journeys jobs;
0174 test PASS with 40 checks, 0172 test PASS with 15, restore drill 125 tables identical). Device QA 51241925815 green, all
10 parts. On main as d54b860c4 and 898a60d10, 06:49 UTC.

Live reads before the change, 23 Dec 06:49 UTC, nothing changed: 175 gyms; 151 "QA ..." gyms over 1 hour old, 0 refused by the
new rules; 0 other gyms matched; the real gym and 3A9DE2 there and not matched. Web database: 0 connected payment companies.

## Live step (task 4.3), 23 Dec 2026

Owner's yes: "Yes", about 12:22 IST. Run about 12:25 IST from main 898a60d10, "Success. No rows returned".

| Read | Before | After |
|---|---|---|
| Gyms | 177 | 177 (applying deletes nothing) |
| HQ list, time | 938 ms | 558 ms |
| HQ list, shown / hidden | not read | 2 shown (the real gym, 3A9DE2), 175 hidden, every hidden one named "QA ..." |
| Timed job | none | mettleup-robot-gyms, 20 3,9,15,21 * * *, active |
| Functions | 0172 versions | hashes match the file; anon and authenticated refused |
| Dry run at 7 hours | - | 42 matched, 135 kept |

The two timing reads left two view_all_gyms rows in hq_audit, actor f467-timing-check@example.com.
