# Verify: f467-robot-gyms-go

## Live reads, tasks 4.4 and 4.5 (Supabase SQL editor, project hdxzqbdiokjklnypfisq)

| Timed run (cron.job_run_details) | Status | Run time | Deleted (hq_audit) |
|---|---|---|---|
| 23 Dec 2026 09:20:00 UTC | succeeded | 1,529 ms | 69 gyms, 165 access log rows |
| 23 Dec 2026 15:20:00 UTC | succeeded | 1,865 ms | 124 gyms, 454 access log rows |

| Read | 23 Dec 09:23:28 UTC | 23 Dec 15:24:33 UTC |
|---|---|---|
| Gyms | 142 | 39 |
| DAB8DE and 3A9DE2 there | 2 of 2 | 2 of 2 |
| "QA ..." gyms over 14 hours old (0 wanted) | 0 | 0 |
| "QA ..." gyms over 7 hours old, waiting for the next run | 4 | 2 |
| Other gyms | 0 | 0 |
| HQ rows with isTest false and a "QA ..." name (0 wanted) | not read | 0 (HQ shows 2 gyms) |

Nightly copy (task 4.5): not read yet, due 23 Dec 21:30 UTC.
