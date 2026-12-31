# Verify: gym-feed (F153, R-1402)

Only the database part so far. Nothing is live. The scenario rows come with task 4.6.

## Speed (task 1.12)

Run 52950050190 of the database try-out, 31 Dec 2026, on commit 288256df6: `supabase/tests/0239_gym_feed.sql` RESULT PASS, 412 checks. Red without the file, green with it, green a second time, red after the undo, green again; then every other database test green, and `0238_ranking_own_places.sql` (16 checks) green with the file and after the undo.

| What | Measured | Limit (no fixed milliseconds: TF-610) |
|---|---|---|
| Import of 2,000 people and 2,000 plans, feed triggers off | 916 ms | |
| The same import, feed triggers on | 1,003 ms | twice the line above |
| One `member_feed` with `own`, 300 sharing and 10,000 posts | 85.8 ms (middle of 87.3, 84.4, 85.5, 85.8, 93.4) | a quarter of the first line |
| One `member_ranking`, the same gym | 73.4 ms (middle of 73.4, 72.9, 75.9, 74.2, 72.1) | a quarter of the first line |

Also printed, without a limit: a change of 2,000 plans with 300 sharing took 971 ms.

These numbers are from the cloud machine, not from the live server. After live step 1, one `member_feed` of the test gym is timed five times and stands here beside them.
