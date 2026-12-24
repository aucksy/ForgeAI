# Verify

## Replay (task 2.6, second round, 23 Dec 2026): no fault goes through in silence

`scripts/ci/replay_release_check.py` feeds each old round to the new check with its real logs. REAL now: the judges, the
release items, his list (`not_working.build`), the database job (green on the 17 Android rows, not asked for the 2 iPhone rows) and git. What is still faked, and why, is in the
head of the script. The main ones: the scan and end lines that old rounds lack, stand-in words for the 28 old app bugs
that have none (the real list stops the release for such a row, and names it), and the release = the tested commit.
Stops that name only OTHER faults are left out, so they cannot hide a silent one.

"Row written" = the fault's own row is in the log, its fix is not in the release, the asked parts then passed.

| Fault | Run | No row yet | Row written and a green second try | Promised | Match |
|---|---|---|---|---|---|
| TF-161 sign-up | 50469019191 | blocks (u203) | needs his word: on his list | stops | yes |
| TF-158 join | 50458427235 | blocks (scan, u917, u1023) | blocks, and on his list | stops | yes |
| TF-032 iPhone verify | 47681488808 | blocks, but only as "not proven" (a) | the same, and on his list | stops | in part |
| TF-035 crash | 47740051953 | blocks (ur, u763 as release-item parts) (b) | needs his word: on his list (b) | stops | yes |
| TF-138 database | 50219836127 try 1 | blocks (scan, u1023) | blocks, and on his list | stops | yes |
| TF-138 after "Re-run failed jobs" | 50219836127 try 2 | blocks (scan, u1023) | blocks, and on his list | stops | yes, hole 1 closed |
| TF-138 lab run | 50594850214 | blocks (scan) | blocks (scan, item R-1088) | stops | yes |
| TF-221 database | 49760994689 | blocks (scan) | blocks, and on his list | stops | yes |
| TF-224 database | 50411572886 | blocks (scan) | blocks, and on his list | stops | yes |
| TF-088 gym card | 49051917125 | blocks (u1014, u951) | blocks (items R-966, R-1042), and on his list | stops | yes |
| TF-121 gym card | 50617061527 | blocks (u1014) | blocks (item R-1110), and on his list | stops | yes |
| TF-216 join | 50742140778 | blocks (u1023 needs a row) | needs his word: on his list | stops | yes |
| TF-210 locked | 50858034600 try 1 | blocks (u917, u1014) | blocks (c), and on his list | stops | yes |
| TF-210 after "Re-run failed jobs" | 50858034600 try 2 | blocks (u917, u1014) | blocks (c), and on his list | stops | yes, hole 1 closed |
| TF-181 button | 50606559596 | blocks (link, i) | blocks (c), and on his list | stops | yes |
| TF-183 iPhone keyboard | 50607538547 | blocks for other reasons; its own stop is not shown (d) | blocks (item R-1088), and on his list | stops only if a must-pass test reaches it | in part |
| TF-213 shortcut | 50694545460 | passes, uk on his list | passes, on his list | his list | yes |
| TF-030 layout | 47690488006 | blocks (u705, a release-item part) | blocks (item R-872), and on his list | his list | stricter |
| TF-085 layout | 49024090248 | blocks (other reds), u728 on his list | blocks (uatc has no row), and on his list | his list | stricter |

(a) The old log gives the check no readable result for ios-r917, so it asks for the test again; its red was not read.
(b) The old log stopped before its scan. The new `qa_report.py scan` on that round's saved phone log prints "SCAN FOUND
crash" 4 times.
(c) The row does not name the part the way `names_part` wants ("part link", "u917"), so it must be reworded.
(d) That run is a lab try-out, which the check never reads. f438b-routine now runs inside ios-r899-plus, a must-pass
name, so a release that has R-1088 has a must-pass test on it. On older code no must-pass test reached this bug.

Too wide: an item's open bug is found by any mention of its row (R-number or F-number) in the bug's text. TF-138 stops
R-1088 only because its row mentions F438, and his word cannot lift that stop. Not changed here.

### Holes found in the first round (all 3 closed in the code: 9b6447eca, 71e037915; 3 as in note d)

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

## Releases side by side (23 Dec 2026)

`replay_release_check.py --releases` asked the new check what it would have wanted for six past releases. One whole round
is 1,362 phone minutes on each of the two Android phones.

| Release | Android, phone minutes the new check asks for (two phones together) | Stops the release |
|---|---|---|
| 0.86.0 | 80 (its own 4 new tests) | R-1088, open bug TF-246 (its fix was already in the iPhone build; see below) |
| 0.85.0 | 20 | R-1047, open bug |
| 0.84.0 | 189 to 238 | R-1042, open bug |
| 0.83.0 | 1,384 to 2,724 (a night round for one phone was missing) | none |
| 0.82.0, 0.81.0 | whole rounds: the files that the check reads did not exist yet, so this says nothing | not a fair test |

- iPhone: each of these releases needs a whole iPhone run, because no night round with all iPhone tests existed then.
  From this change on, the night has it.
- Not a proof of the speed: the replay reads old runs. The first real release check is the proof.
- Found by it, repaired: a card that swept many files got 79 parts (now 7); parts that no round runs were asked for.
- Found by it, repaired: a change of the gym panel's server code asked for whole rounds on all phones, though the phone
  build holds none of it. It now asks for the sign-in, money and journey tests; its unit tests and help texts ask less.
