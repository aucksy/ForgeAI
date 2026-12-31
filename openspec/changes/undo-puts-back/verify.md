# Verify: undo-puts-back (R-1367)

A fresh checker read the asserts of each test on 27 Dec 2026. The checker ran no test.

Runs: whole run 52085870232 on 6dc562121 (27 Dec 2026): types, unit, server, database, crawl and all browser tests green but one new check that asked for one button where the page has two (TF-503, a fault of the test); repaired in e166a8c40 and green alone in the small try-out 52089510136. The panel code is the same in both

PASS = an assert covers the THEN lines. PARTLY = one THEN line has no assert. NOT PROVEN = no assert.

## Each scenario of the spec and its proof

| Scenario | Proof | State |
| --- | --- | --- |
| two desks at the same moment | apps/dashboard/test/crm/cloud.test.ts "R-1367: two desks give one freeze at the same moment: the days are added one time, and the second desk reads why"; apps/dashboard/e2e/desk-lists-and-amounts.spec.mjs "R-1367, freeze, ...: another desk was faster, so the days are added one time" | PASS |
| the answer of the first tap was lost | The same two tests prove that a save with the old last day is refused; apps/dashboard/test/crm/cloud.test.ts "R-1367: the answer of Add 7 days was lost, and the person taps again: the days are added one time" (the second tap stops, the page holds the new last day) (test added after the check, 27 Dec) | PASS |
| still wanted | The same two tests, last step (the days are added to the new last day) | PASS |
| still works: one desk | desk-lists-and-amounts.spec.mjs "who stopped coming, ...: ill with a freeze (the reported case)" (one tap, one freeze of 7 days) | PASS |
| a second file raised the price | apps/dashboard/test/crm/undoImport.test.ts "a second file raised the price of a plan: its undo gives the old price back, in any part size" | PASS |
| the corrected file says the same price | undoImport.test.ts "the corrected file says the same price: undoing the wrong file leaves it, and undoing both gives the first price" | PASS |
| a price that the desk changed since | undoImport.test.ts "two later files: the first is taken back, then the second; a price changed at the desk stays" | PASS |
| two later files | The same test (the later price stays, then the first price comes back) | PASS |
| a member uses the app | apps/dashboard/e2e/import.spec.mjs "R-1367 online import: undo keeps the member who uses the app, and stops when it cannot see that"; undoImport.test.ts "a member who uses the app stays, with their plan and receipt" | PASS |
| the panel cannot see who uses the app | The same browser test (exact words, no question). The later steps show that both members were still there | PASS |
| all that is left is in use | The same browser test, last step ("Nothing was removed. 1 member stays, ...") | PASS |
| still works: nobody is in use | undoImport.test.ts "removes them all, and the change sent online is deletions only of imported rows" | PASS |

## Still works

The design has no impact map table. The "still works" scenario of the spec stands in the table above.

| Row | Proof | State |
| --- | --- | --- |
| Requirement: every kind of use keeps the member (0220) | supabase/tests/0220_who_is_in_use.sql "1owner" has the app, a link, a measurement, a report request, a question and a diet plan; 0220_who_is_in_use.sql "1owner": 15 members, one for each kind of use (test added after the check, 27 Dec) | PASS |

## Live look

28 December 2026, 19:43 to 19:45 IST, on the test gym Crispy Curves, on the live gym panel 6ba77938 (from a824396b4; whole run 52185508595 and journeys J1 to J8 52185610735 green).
Database 0220 is live (19:07), its text and rights read back right. No import was undone live: the test gym has none to undo.
37 server calls of Today, none failed; no fault line in the browser. "What's new" has its 18 lines for 28 December.
