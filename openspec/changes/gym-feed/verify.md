# Verify: gym-feed (F153, R-1402)

Only the database part so far. Nothing is live. The scenario rows come with task 4.6.

## Speed (task 1.12)

These numbers are of the FIRST plan (the file had the number 0226 then). The new file 0239 has more work in each read (`rank`, `member_ranking`); its numbers come from the next cloud run.

Run 52248961131 of the database try-out, 28 Dec 2026, on commit 4f07371bd: `supabase/tests/0226_gym_feed.sql` RESULT PASS, 362 checks.

| What | Measured | Limit |
|---|---|---|
| Import of 2,000 people and 2,000 plans, feed triggers off | 789 ms | |
| The same import, feed triggers on | 886 ms (97 ms more) | 1,000 ms more |
| One `member_feed`, 300 sharing and 10,000 posts | 51.5 ms (middle of 52.4, 47.3, 46.0, 51.5, 52.4) | 150 ms |

Also printed, without a limit: a change of 2,000 plans with 300 sharing took 924 ms.

These numbers are from the cloud machine, not from the live server. After live step 1, one `member_feed` of the test gym is timed five times and stands here beside them.
