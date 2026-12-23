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
| DAB8DE and 3A9DE2 there | 2 of 2 | 2 of 2 | 2 of 2 |
| "QA ..." gyms over 14 hours old (0 wanted) | 0 | 0 | 0 |
| "QA ..." gyms over 7 hours old, waiting for the next run | 4 | 2 | 8 |
| Other gyms | 0 | 0 | 0 |
| HQ rows with isTest false and a "QA ..." name (0 wanted) | not read | 0 (HQ shows 2 gyms) | not read |

Nightly copy (task 4.5), the first after a clean-up: 23 Dec 2026 21:30:13 UTC, https://hq.mettleup.fit/backup/status lastRunOk
true and fresh true. Copy status row: 4,050,657 bytes read in 3,811 ms of 8,000 (the night before: 4,628,770 bytes, 4,056 ms);
web copy 405,205 bytes, 21 tables, 1,125 rows; oldest day kept 18 Dec.

What fills the copy (row text by table, 23 Dec 22:14 UTC, counts only): db_direct_reads 998 KB, member_items 951 KB,
hq_audit 660 KB, shop_products 308 KB, join_photos 212 KB, gym_alerts 131 KB, crm_records 103 KB; every other table under 100 KB.

HQ's switch, looked at in the owner's HQ page, 23 Dec 2026 22:12 UTC: the list says "2 gyms" (Crispy Curves, RAM Fitness Club)
and the switch says "Show test and demo gyms (97)". Switched on, the list says "99 gyms" and shows the "QA ..." ones; switched off, 2 again.
