# Verify: news-line-close (R-1191)

CI run 51443093033 on main 2c902beac, green, 24 Dec 2026; pictures f588-* read. PASS = the named test was green in that run, and I read what it asserts.

| Scenario | Proof: test file and test name | Verdict |
|---|---|---|
| the panel stays open on Today | `apps/dashboard/e2e/bell-inbox-uat.spec.mjs`, "F588 phone" and "F588 computer": the line goes at once, the bar "Removed from your list." shows, and the bell has the line in History | PASS |
| Undo | the same tests: "Undo" brings the line back on Today; the server gets both; `apps/dashboard/test/crm/alertInbox.test.ts`, "F588: the X takes a news line off Today and into History; Undo brings it back; a request stays" | PASS |
| a new load | the same tests: after a new load the line stays away. Another device was not tried: the server keeps the mark for the person, not for the device | PASS |
| an old answer comes after the tap | `apps/dashboard/test/crm/alertInbox.test.ts`, "F588: a list the server read before the X (or its Undo) never takes it back; a newer one decides"; `apps/dashboard/e2e/bell-inbox-uat.spec.mjs`, "F588: two lines removed one after the other stay away; ..." | PASS |
| no internet | `apps/dashboard/e2e/bell-inbox-uat.spec.mjs`, the same test: the line stands again, with "Not saved. Check your internet and try again." | PASS |
| the fees line of today | `apps/dashboard/test/crm/alertInbox.test.ts`, "F588: only news has the X on Today; a request and the fees line of the day have none"; the card in the bell: `apps/dashboard/e2e/bell-a-uat.spec.mjs` | PASS |
| still works: request lines on Today | `apps/dashboard/e2e/bell-inbox-uat.spec.mjs`, "F588 phone" and "F588 computer": the request has no X and stays | PASS |
| still works: the bell's cards | `apps/dashboard/e2e/bell-inbox-uat.spec.mjs`, "Owner on a phone: the bell keeps what is not done, news until opened, X with Undo, History at the top" | PASS |
| still works: the older list without 0098 | `apps/dashboard/e2e/bell-inbox-uat.spec.mjs`, "A server without 0098: the bell as before; after 0098 arrives, the new bell" reads the bell, not Today. 0098 is live, so nobody can be in this state | NOT PROVEN (cannot happen live) |

Count: 8 PASS, 0 FAIL, 1 NOT PROVEN.

## Live

27 Dec 2026, about 01:31 IST, read only, gym panel 531c6731 of 26 Dec 2026, 22:21 IST (commit d76034db1): The code of this change is in the live panel. Today of the test gym had no news line at that moment, so the X itself was not seen live.
