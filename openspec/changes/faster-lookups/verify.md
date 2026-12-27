# Verify: faster-lookups (R-1268)

Who and when: a fresh agent that built none of this, 26 Dec 2026, after 22:53 IST. Commit: d76034db1, live (HQ 21:48 IST, gym panel and websites 22:21 IST).
Run: 51978057883 on d76034db1 (tag deploy-panel-20261226T164505Z), all test jobs green: database, panel (264 files, 4,437 tests, and the Worker tests), mobile (739 files), browser journeys 1 to 3 (356, 358 and 358 tests).
Live database: 0207 since 26 Dec 2026, 21:44 IST ("read back right", docs/qa/live-db-changes.txt). Its own test ran in the cloud only (run 51978057883), not on the live database; on live the file was read back.
The head of the test file says "CI only, never on the live database" (it drops and makes indexes before it undoes itself), so it must be made clear if it was run on live.
PASS = the named test was green in that run and I opened it and read that it asserts the THEN. "Read, not run" is never a PASS for something that a person sees. I tried nothing on the live site or in the live database.

| Scenario (exact title) | Verdict | Proof |
|---|---|---|
| one member's plans | PASS | `supabase/tests/0207_faster_lookups.sql` (26 checks), "checkin-plan" (the plan of the database names `crm_records_member_plans`), "checkin-reads" (the real check-in function reads it), "checkin" and "checkin-nobody" (right answers) |
| one plan's receipts | PASS | the same file, "receipt-plan" (names `crm_records_plan_payments`), "receipt-reads", "receipt" and "receipt-over" (900 is taken, 901 is refused) |
| the file runs two times, or is undone | NOT PROVEN | Proven: no other index changes ("again", "undo", "back" compare the list of all indexes). Not proven: no table and no record changes. No check compares them; the file holds only 12 "create index" lines and the time limit (read, not run). Smallest missing proof: one check in the same test that compares the columns of the tables and the rows of `crm_records` before and after |

Count: 2 PASS, 0 FAIL, 1 NOT PROVEN.

Lock "every function gives the same answer as before": the whole database job is green with 0207 in place.

Not measured: the size (about 6 MB) and the time gained are estimates of the plan. The test uses 300 members, not 2,000.
