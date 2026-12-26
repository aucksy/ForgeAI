# Verify: faster-lookups (R-1268)

Run: 51754159910 on commit 901da5850 (25 Dec 2026), all jobs green. The `database` job put every file, 0207 last, into a fresh database. Then `supabase/tests/0207_faster_lookups.sql` gave "RESULT PASS (26 checks)". Nothing is live: 0207 waits for the owner's yes that names it.

| Scenario (exact title) | Proof: test file and check | Verdict |
|---|---|---|
| one member's plans | `supabase/tests/0207_faster_lookups.sql`, part 4, "checkin-plan" (the plan of the database names the index `crm_records_member_plans`), "checkin-reads" (the real check-in function reads it), "checkin" and "checkin-nobody" (right answers) | PASS |
| one plan's receipts | the same file, part 4, "receipt-plan" (the plan names `crm_records_plan_payments`), "receipt-reads" (the real receipt function reads it), "receipt" and "receipt-over" (900 is taken, 901 is refused as OVER_DUE) | PASS |
| the file runs two times, or is undone: no other index changes | the same file, part 2, "again", "undo", "back": the list of all indexes before and after | PASS |
| the file runs two times, or is undone: no table and no record changes | no check compares tables or records. I read the file: it has only 12 "create index" lines and the time limit, but reading is no proof | NOT PROVEN. Missing: one check that compares the columns of the tables and the rows of `crm_records` before and after |
| lock: every function gives the same answer as before | the `database` job is green with 0207 in place: 158 test files, none failed. The 0207 test also checks HQ's takings of the month ("month", "month-reads") and the desk's request list ("requests-plan") | PASS |

Not measured: the size (about 6 MB) and the time gained are estimates of the plan. The test uses 300 members, not 2,000.

Count: 4 PASS, 0 FAIL, 1 NOT PROVEN.
