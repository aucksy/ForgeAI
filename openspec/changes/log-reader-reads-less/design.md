## Decision
In `deploy/hq/readLog.js`, `runReadLog` queries the log only when the record is at least 30 minutes behind, or the last pull stopped part way (a full answer). The check uses the cursor it already asks the database for, so there is no new state.

- Add `export const MIN_BEHIND_MS = 30 * 60 * 1000;` beside `SETTLE_MS`.
- After `const covered = ...`, before `until`: when `covered` is finite, `covered % 60000 === 0` and `now - covered < MIN_BEHIND_MS`, call `hq_db_reads_ingest` with `p_items: []`, `p_from` and `p_covered_to` both `new Date(covered).toISOString()`, `p_error: null` (this is where the pgaudit switch is checked, 0097 lines 166-180, at no log cost), then return `{ calls, skipped: 'nothing-new' }`. If that call throws, return `{ calls, skipped: 'error' }`.
- A normal pull ends on a whole minute; a full answer ends 1 ms before its last line, so it is never skipped and catches up every 10 minutes.
- `readLogDue` stays (every 10 minutes: cursor call only when nothing is due).
- `readLogAlert.js` is not changed: 'nothing-new' already means healthy, and it can only happen when the cursor is fresh, so it never hides a failure (a failed pull does not move the cursor).

## Why not "run at :03 and :33"
A failed pull would wait 30 minutes to retry, and Supabase's degraded state keeps only 1 hour of log. With the cursor rule a failed pull retries in 10 minutes, and a full answer (1,000 lines) catches up as soon as the record is 30 minutes behind.

## Evidence
- Usage page, 24 Dec 2026, project of the live app: 367 GB of 100 GB this cycle; 8 to 14 Dec about 5 to 7 GB a day (read from the chart); 22 Dec about 105, 23 Dec about 92; all from the live project.
- 144 reads a day and about 6 GB is about 42 MB a read, near one day of log (0.94 GB over 17 days), while each read asks for about 11 minutes. So the cost follows the number of reads. This is an inference, proven or refuted by the live read in tasks.md.
- Supabase docs, "Manage Logs Query usage": not enforced yet; scripted polling is named as expensive; degraded state is 10 queries a minute and 1 hour of log on Free.

## Edge: two failed pulls while degraded
In the degraded state (1 hour of log) lines are lost if pulls fail for more than about 30 minutes (about 50 today). No 'gap' row is written then, because `p_from` assumes 23 h 50 min of log. That is true today too. Accepted: the change exists to stay out of the degraded state. The failure email can be up to 20 minutes later, because its hour starts at the first failed pull.

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| runReadLog | worker.js every-minute run | still works: the every-minute run notes a failed pull | readLogAlert.test.mjs "the every-minute run notes a failed pull at :03 (and only then)" |
| runReadLog | readLogAlert.js, HQ "Needs you", the GitHub watch email | still works: a failing record is still reported | readLogAlert.test.mjs (what HQ "Needs you" shows and what the GitHub watch email reads), readLog.test.mjs "a refused query form..." |
| runReadLog | gym owner's "MettleUp access" list | still works: a pulled read reaches the record | readLog.test.mjs "a pull asks for the lines after the cursor..." (what fills the gym owner access list) |
| runReadLog | catch-up after a full answer or a long stop | still works: catch-up and gap | readLog.test.mjs "a full answer covers only up to its last line...", "the log reaches back only about a day..." |

## Who sees what
| Role or state | Sees | Can do |
|---|---|---|
| Gym owner | Nothing on screen (direct reads are not drawn today) | Same as today |
| Members, staff, trainers | No change | Same as today |

## Other side
| Action | Who must know | Screen | How | How fast |
|---|---|---|---|---|
| Owner-login read of gym data | HQ record | None today | Row in db_direct_reads | About 32 minutes at most on a normal day |
| Record failing for an hour | Aakash | HQ Needs you | Email from the watch | Same as today |

## Source of truth
The record's cursor (`db_read_log_state.covered_to`), read every 10 minutes. Android and iPhone: not involved.
