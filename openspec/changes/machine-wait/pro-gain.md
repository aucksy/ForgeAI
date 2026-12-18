# The gain on 40 machines (2026-12-17)

The latest weekday that had ended when this change landed (42f602a53, 18 Dec 2026 05:55:56 UTC) is Thursday
17 Dec. `python scripts/ci/machine_load.py 2026-12-17` (task 6.2, 545 runs read) printed:

    2026-12-17: full build checks: median 41.0 min, p90 82.4 min, over 21 checks
    2026-12-17: peak 39 jobs at once; 374 minutes with more than 20 jobs running
    before GitHub Pro (17-18 Dec): median 40.8 min over 14 checks (38.5 in the replay), peak 20 jobs at once

17 Dec's peak (39) is above 20, so it was a busy day. It is the baseline: GitHub Pro was on for part of that day,
and this change was not yet on main.

## 18 Dec so far (read 18 Dec 2026 06:13 UTC, 211 runs)

`machine_load.py`'s own function on the runs created 18 Dec 00:00 to 06:13 UTC (scratchpad c10_load18.py, read-only,
the same functions split at the landing time):

    2026-12-18: full build checks: median 11.3 min, p90 80.8 min, over 56 checks
    2026-12-18: peak 40 jobs at once; 117 minutes with more than 20 jobs running
    before GitHub Pro (17-18 Dec): median 40.8 min over 14 checks (38.5 in the replay), peak 20 jobs at once

| Window | Checks | Median | p90 | Peak jobs | Minutes over 20 |
|---|---|---|---|---|---|
| 18 Dec before landing (185 runs) | 50 | 11.4 min | 80.8 min | 40 | 110 |
| 18 Dec after landing (26 runs) | 6 | 10.5 min | 11.4 min | 20 | 0 |
| Only checks whose journeys ran (not skipped), before landing | 32 | 11.9 min | 86.2 min | | |
| Only checks whose journeys ran, after landing | 3 (10.1, 11.3, 11.4) | 11.3 min | 11.4 min | | |

- The pictures job's wait before landing on 18 Dec: median 0.1 min over 34 checks, longest 39.3 min (the 40-job
  peak around 01:00 to 03:00 UTC). After landing there is no pictures job: the last part joins in about 30 seconds
  (run 50235966704 on main: three parts, one "ends last" line, one dashboard-uat-pictures).
- Most of the drop from 41.0 to about 11 minutes is GitHub Pro itself (machines free at once). Three full checks
  after landing are too few to measure this change's own share.
- Counting flaw (found 18 Dec): machine_load.py counts a ci.yml run as a full check when any job name starts with
  "journeys (", and a light push's skipped placeholder job "journeys (${{ matrix.shard }} of 3)" matches, so light
  checks (3 to 6 minutes) pull the median down a little (11.3 against 11.6 on 18 Dec). Open from build names the
  fix.

## What closes it

- On or after 19 Dec 2026 00:00 UTC: `python scripts/ci/machine_load.py 2026-12-18` (the whole Friday; about 6 of
  its 24 hours ran before the landing).
- The first whole weekday after the landing, Monday 21 Dec 2026: on or after 22 Dec 2026 00:00 UTC run
  `python scripts/ci/machine_load.py 2026-12-21` and add its 3 lines here. That day's median against 41.0 (17 Dec)
  and 40.8 (before GitHub Pro) is the gain.
