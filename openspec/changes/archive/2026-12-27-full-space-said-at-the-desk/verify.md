# Verify: full-space-said-at-the-desk (R-1322)

Who and when: a fresh agent that built none of this, 26 Dec 2026, after 22:53 IST. Commit: d76034db1, live (HQ 21:48 IST, gym panel and websites 22:21 IST).
Run: 51978057883 on d76034db1 (tag deploy-panel-20261226T164505Z), all test jobs green: database, panel (264 files, 4,437 tests, and the Worker tests), mobile (739 files), browser journeys 1 to 3 (356, 358 and 358 tests).
Live database: 0202 since 26 Dec 2026, 22:27 IST ("read back right", docs/qa/live-db-changes.txt). It is not in d76034db1 and has its own plan; here only the panel part is checked.
PASS = the named test was green in that run and I opened it and read that it asserts the THEN. "Read, not run" is never a PASS for something that a person sees. I tried nothing on the live site or in the live database.

| Scenario (exact title) | Verdict | Proof |
|---|---|---|
| a save online | PASS | `apps/dashboard/e2e/gym-full.spec.mjs`, "the space is full: one line, no second payment, and Refresh sends all of it once": the new plan is refused and the form says the reason with contact@mettleup.fit |
| work done with no internet | PASS | `apps/dashboard/e2e/gym-full.spec.mjs`, "the space is full: one line, no second payment, and Refresh sends all of it once": one line, 2 things not sent yet; later both arrive |
| other members' items | PASS | `apps/dashboard/test/crm/gymFull.test.ts`, "another member’s receipt goes out; the same member’s second item waits and is not even sent" |
| the same member pays online | PASS | `apps/dashboard/e2e/gym-full.spec.mjs`, "the space is full: one line, no second payment, and Refresh sends all of it once": the desk is told not to take it again, and the server never gets the second payment |
| only one of two waiting payments is sent | PASS | `apps/dashboard/test/crm/gymFull.test.ts`, "two members’ payments got no answer and wait: when only one of them is sent, the desk does not take that money again" |
| the internet drops while waiting payments are sent | PASS | `apps/dashboard/test/crm/gymFull.test.ts`, "the internet drops just after the first of two waiting payments is sent: that money is not taken again" (only the other member's payment still waits) |
| space is added | PASS | `apps/dashboard/e2e/gym-full.spec.mjs`, "the space is full: one line, no second payment, and Refresh sends all of it once": after Refresh the line is gone, each payment and the member are there once<br>`apps/dashboard/test/crm/gymFull.test.ts`, "is not asked again before five minutes; then both go, in order, each once" |
| an import finds no space | PASS | `apps/dashboard/test/crm/gymFull.test.ts`, "an import whose members found no space: ..." and "an import whose plans found no space: undo and import again, after space is added; ..." (the page is drawn and read) |
| a "Start demo" gym | PASS | `apps/dashboard/test/crm/gymFull.test.ts`, "a "Start demo" gym: set up your own; ..." (the exact words) |
| still works: a plan refusal | PASS | `apps/dashboard/test/crm/gymFull.test.ts`, "negative: a plan refusal still stops at the first item and says no reason" and "negative: the older codes alone keep their own words" |

Count: 10 PASS, 0 FAIL, 0 NOT PROVEN.
