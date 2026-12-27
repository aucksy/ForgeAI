# Verify: numbers-to-confirm-names (R-1259)

Who and when: a fresh agent that built none of this, 26 Dec 2026, after 22:53 IST. Commit: d76034db1, live (HQ 21:48 IST, gym panel and websites 22:21 IST).
Run: 51978057883 on d76034db1 (tag deploy-panel-20261226T164505Z), all test jobs green: database, panel (264 files, 4,437 tests, and the Worker tests), mobile (739 files), browser journeys 1 to 3 (356, 358 and 358 tests).
Live database: 0204 since 26 Dec 2026, 21:43 IST ("read back right", docs/qa/live-db-changes.txt). Its own test ran in the cloud only (run 51978057883), not on the live database; on live the file was read back.
PASS = the named test was green in that run and I opened it and read that it asserts the THEN. "Read, not run" is never a PASS for something that a person sees. I tried nothing on the live site or in the live database.

| Scenario (exact title) | Verdict | Proof |
|---|---|---|
| another first name | PASS | `apps/dashboard/e2e/poster-checkin-visit.spec.mjs`, "R-1259: another first name in the app gets one line on the card; ..." (the exact words; "No" works) and "R-1259: Yes on a request with the line about another name is saved, ..." ("Yes" works) |
| the same first name | PASS | `apps/dashboard/e2e/poster-checkin-visit.spec.mjs`, the same test: no line for Asha and Meena.<br>`apps/dashboard/test/crm/phoneLinks.test.ts`, R-1259, "is quiet when the first name is the same, however it is typed" ("asha") |
| a family on one number | PASS | `apps/dashboard/test/crm/phoneLinks.test.ts`, R-1259, "is quiet for a family on one number, ..." (the rule that draws the line; the browser test shows the card with and without it) |
| nothing to compare | PASS | `apps/dashboard/test/crm/phoneLinks.test.ts`, R-1259, "is quiet when there is nothing to compare" (no name; Hindi letters against English letters, both ways) |
| still works: No | PASS | `apps/dashboard/e2e/poster-checkin-visit.spec.mjs`, the first test: after "No" the line is gone, the server has "declined", and no visit is saved |
| another first name in the alert | PASS | `supabase/tests/0204_poster_alert_names.sql` (11 checks), "other": the exact line, for the bell and the phone alert, which share this one line |
| still works: the same first name in the alert | PASS | the same file, "same", "letters", "family", "hindi", "noname", "notthere" and "sign" |
| a finished alert opens the member | PASS | `apps/dashboard/test/crm/alertInbox.test.ts`: a line with two names is about Rahul and opens /members/find/Rahul.<br>`apps/dashboard/e2e/bell-history-open.spec.mjs`, "Phone: every History card opens a page that shows its person first": such an address opens Members at that person |

Count: 8 PASS, 0 FAIL, 0 NOT PROVEN.

Read in part only: `bell-history-open.spec.mjs` (its list of cards and addresses).

Two things that are no scenario:
- The live "What's new" of d76034db1 has no line about this change (task 2.0).
- design.md says that the panel goes live before 0204. It was the other way round: 0204 at 21:43, the panel at 22:21. In these 38 minutes a finished alert with two names opened the list of Members and not one member.
