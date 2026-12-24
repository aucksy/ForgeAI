# Verify: f467-robot-gyms-go

## Live reads, tasks 4.4 and 4.5 (Supabase SQL editor, project hdxzqbdiokjklnypfisq)

| Timed run (cron.job_run_details) | Status | Run time | Deleted (hq_audit) |
|---|---|---|---|
| 23 Dec 2026 09:20:00 UTC | succeeded | 1,529 ms | 69 gyms, 165 access log rows |
| 23 Dec 2026 15:20:00 UTC | succeeded | 1,865 ms | 124 gyms, 454 access log rows |
| 23 Dec 2026 21:20:00 UTC | succeeded | 1,137 ms | 29 gyms, 115 access log rows |

| Read | 23 Dec 09:23:28 UTC | 23 Dec 15:24:33 UTC | 23 Dec 22:10:33 UTC |
|---|---|---|---|
| Gyms | 142 | 39 | 99 |
| the real gym and 3A9DE2 there | 2 of 2 | 2 of 2 | 2 of 2 |
| "QA ..." gyms over 14 hours old (0 wanted) | 0 | 0 | 0 |
| "QA ..." gyms over 7 hours old, waiting for the next run | 4 | 2 | 8 |
| Other gyms | 0 | 0 | 0 |
| HQ rows with isTest false and a "QA ..." name (0 wanted) | not read | 0 (HQ shows 2 gyms) | not read |

Nightly copy (task 4.5), the first after a clean-up: 23 Dec 2026 21:30:13 UTC, https://hq.mettleup.fit/backup/status lastRunOk
true and fresh true. Copy status row: 4,050,657 bytes read in 3,811 ms of 8,000 (the night before: 4,628,770 bytes, 4,056 ms);
web copy 405,205 bytes, 21 tables, 1,125 rows; oldest day kept 18 Dec.

What fills the copy (row text by table, 23 Dec 22:14 UTC, counts only): db_direct_reads 998 KB, member_items 951 KB,
hq_audit 660 KB, shop_products 308 KB, join_photos 212 KB, gym_alerts 131 KB, crm_records 103 KB; every other table under 100 KB.

HQ's switch, looked at in the owner's HQ page, 23 Dec 2026 22:12 UTC: the list says "2 gyms" (Crispy Curves, the real gym)
and the switch says "Show test and demo gyms (97)". Switched on, the list says "99 gyms" and shows the "QA ..." ones; switched off, 2 again.

## Every scenario, checked by a fresh agent (task 5.4), 24 Dec 2026

The database and quick-step tests ran in CI run 51450433821 (jobs 158990284254 and 158990284278) unless a row says another job.

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | The full rule list | PASS | 0174 checks 9 to 9f |
| 2 | Still works: plain call keeps its 1 hour age and every neighbour gym | PASS | 0172 test; 0174 neighbours |
| 3 | Negative: robot-named gym with one real thing stays | PASS | 0174 check 9f: ten kept gyms, none hidden on HQ |
| 4 | Negative: a real gym called QA Fitness | PASS | 0172; 0174 check 5b; HQ logic test |
| 5 | Still works: nightly clean-up deletes only marked gyms | PASS | 0120: 100 of 101 marked gyms go, the real gym stays |
| 6 | Owner's case: an old robot gym goes | PASS | 0174 |
| 7 | Negative: a robot gym still in use stays | PASS | 0174 |
| 8 | Nothing to delete | PASS | 0174; 0172 |
| 9 | Negative: age under 1 hour refused | PASS | 0174 |
| 10 | Only the server may call it | PASS | 0174; 0172 |
| 11 | Still works: the two older timed jobs keep their times | PASS | 0174 checks 0 and 7 |
| 12 | Live: the clean-up runs by itself | PASS | three timed runs, 23 Dec, table above |
| 13 | Still works: nightly copy after a clean-up | PASS | live read of 23 Dec 21:30 UTC, above |
| 14 | Owner's case: robot gyms leave the list and the count | PASS | 0174 check 5a; HQ's switch, above |
| 15 | A stopped clean-up shows itself | PASS | 0174; HQ logic test |
| 16 | A gym that turns real shows again | PASS | 0174 |
| 17 | Still works: HQ's list and counts for real, demo and marked gyms | PASS | 0174 checks 5e, 5f; 0026 |
| 18 | Live: HQ shows no robot gym | PASS | live read 23 Dec 15:24 UTC, above |
| 19 | A new gym name in a workflow is caught | PASS | test_test_gym_mark.py: file, line and name |
| 20 | A new owner or trainer number is caught | PASS | test_test_gym_mark.py |
| 21 | Negative: a test run refuses an unknown name | PASS | test_test_gym_mark.py |
| 22 | Still works: store pictures show Iron Temple Fitness, gym cleaned up later | PASS | run 51450325085, job 158998888194: the phone's picture reads "Sign in to join Iron Temple Fitness"; gym F8B18F then renamed QA Test Gym (answer 200); live read 23 Dec 22:36 UTC: new name, and the clean-up's rules pick it. The picture steps themselves stop at the new sign-in screen (old steps, logged, not this change) |
| 23 | Every known maker is looked at | PASS | test_test_gym_mark.py |
| 24 | Negative: nothing goes by a name alone | PASS | test_test_gym_mark.py |
| 25 | Still works: the quick step runs on every push | PASS | test_step_reads.py, job 158280000381 |
| 26 | Still works: test runs make and list their gyms | PASS | Device QA run 51450559501 (code 18e0a73eb, all 10 parts green): 19 gyms made in 9 parts, all 19 on their part's clean-up list; part 4-workout made two gyms in slot U (E56478, 83039A) and both are listed |

Small finds left as they are: 0174 check 5e builds its "before" text from the function as it is now, so it leans on the migration's own
one-match swap; the number check reads one line at a time, so a robot number list split over lines could hide a new number (that gym would then stay, never go wrongly).
