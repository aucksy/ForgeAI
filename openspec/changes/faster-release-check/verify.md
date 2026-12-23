# Verify

## Replay (task 2.6, 23 Dec 2026): STOPPED, 3 holes found

`scripts/ci/replay_release_check.py` feeds each old round to `phone_gate.judge` (df0b974d3) with its real logs. It adds
the scan line and the end lines that old rounds lack, and reads a stopped round as if its later parts had passed.
Faked: the release = the tested commit, no release items, no database_job, no not_working. The owner's list = the
judge's soft reds plus the rows `test_faults.is_open` calls open.

"Row written" = the fault's own row as it is in the log today, its fix not in the release, the asked parts then green.

| Fault | Run | Old check | New, no row | New, row written and a green second try | Promised | Match |
|---|---|---|---|---|---|---|
| TF-161 sign-up | 50469019191 | blocks | blocks (u203) | says nothing | stops | hole 2 |
| TF-158 join | 50458427235 | blocks | blocks (u917, u1023, scan) | blocks | stops | yes |
| TF-032 iPhone verify | 47681488808 | trial, not in a whole run | not run: the new iPhone judge is not built | - | stops | not proven |
| TF-035 crash | 47740051953 | blocks | blocks (scan) (a) | blocks (a) | stops | yes |
| TF-138 database | 50219836127 try 1 | blocks | blocks (scan) | blocks | stops | yes |
| TF-138, same round after "Re-run failed jobs" | 50219836127 try 2 | asks all parts again, then passes | asks all parts again, then **says nothing** | says nothing | stops | **hole 1** |
| TF-221 database | 49760994689 | blocks | blocks (scan) | blocks | stops | yes |
| TF-224 database | 50411572886 | blocks | blocks (scan) | blocks | stops | yes |
| TF-088 gym card | 49051917125 | blocks | blocks (u1014) | says nothing | stops | hole 2 |
| TF-121 gym card | 50617061527 | blocks | blocks (u1014) | says nothing | stops | hole 2 |
| TF-216 join | 50742140778 | round green; only the fix list | blocks (u1023 needs a row) | says nothing | stops | hole 2 |
| TF-210 locked | 50858034600 try 1 | blocks | blocks (u917) | blocks (b) | stops | yes |
| TF-210, after "Re-run failed jobs" (red again) | 50858034600 try 2 | asks all parts again, then passes | asks all parts again, then **says nothing** | says nothing | stops | **hole 1** |
| TF-181 button | 50606559596 | blocks | blocks (link) | blocks (b) | stops | yes |
| TF-183 iPhone keyboard | 50607538547 | says nothing | **says nothing** (c) | says nothing | stops only if a must-pass test reaches it | **hole 3** |
| TF-213 shortcut | 50694545460 | blocks | his list (uk) | his list | his list | yes |
| TF-030 layout | 47690488006 | blocks | his list (u705) | his list | his list | yes |
| TF-085 layout | 49024090248 | blocks | his list (u728) | his list | his list | yes |

(a) The old log stopped before its scan, so the replay alone shows it on his list. The new `qa_report.py scan` on that
round's saved phone log prints "SCAN FOUND crash" 4 times. Part ur is not a must-pass part: only the scan stops it.
(b) The row does not name the part the way `names_part` wants ("part link", "u917"), so it must be reworded.
(c) Read from old iPhone runs, not replayed. Both must-pass tests were green on code without the fix: ios-full-workout in
50621669027 (5475f699d), ios-r951 in 50557010326 (e470d4ec1). The fix is in 0.86.0.

The old check's column: whole rounds by its rule in the code (a red part or a scan find blocks), not a full old gate run.

### Holes

1. **"Re-run failed jobs" wipes the first try.** GitHub gives every copied piece the new attempt number, so all pieces
   count as "ran again" and prove nothing (phone_gate.py:614-615; the same at 1207). All parts are asked again. The
   first try's log is never read (706, 884) and `round_records` (903) does not pass `again`, so after a green run no
   row is asked and nothing is on the list. The check itself recommends that button (1003).
   Fix: "ran again" only when the job's `started_at` is not before the run's `run_started_at`; read the failed pieces of
   every earlier attempt (`/attempts/<n>/jobs`) as records of their own, so their reds and finds count.
2. **A known bug with a fix that is not in the release is on no list.** `is_open` (test_faults.py:137) knows only
   `fix: "open:..."`. A row with a fix commit on another branch clears the red part (phone_gate.py:811) and is not open.
   Fix: open = an APP_BUG row whose fix is not in the release (`not fixed_in(row, sha)`), in not_working.py too.
   Needed first: 6 APP_BUG rows (TF-150, 158, 161, 162, 181, 183) name a commit that is not on main, because the
   landing put the same code in under another hash. `fixed_in` (830) calls them not fixed for ever. The row must name the
   commit on main; a check in test_faults.py should refuse another one.
3. **No must-pass iPhone test sees TF-183.** f438b-routine finds it. Fix: put that flow in the iPhone night set and
   must_pass.json (workout), and hole 2's fix for the list.

Design words to correct: TF-210 does not stop by "scan type database". Its scan find was a server-address change
(network), and try 2's scan was clean with "database is locked" in the phone log. It stops because u917 is must-pass.

### Not done (stopped as the brief asks)

The last 6 release commits, old check beside new, and the phone minutes saved.
