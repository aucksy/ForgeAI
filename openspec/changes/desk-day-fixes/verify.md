# Verify

Read by a fresh reader on 25 Dec 2026 against cloud run 51737540212 (commit f7b614c53). The same tests, and the tests that were new then, ran green in cloud run 51793409350 on c29d09e51, the commit that landed. PASS = the named test ran green in that run. PARTLY = the part that is written there was not tried. WAITS = not built, it waits for an answer.

Paths are under apps/dashboard. E = `e2e/desk-day-fixes.spec.mjs`, U = `test/crm/deskDayFixes.test.ts`, R = `e2e/desk-request-parts.spec.mjs`, O = `test/crm/oldDuesSaid.test.ts`, P = `test/crm/renewPay.test.ts`.

Counts: PARTLY 2, PASS 51.

## desk-forms

| Scenario | Proof | Verdict |
| --- | --- | --- |
| an archived member renews (the reported case) | E, "back on the list, phone / computer: an archived member renews (the reported case)"; U, same title | PASS |
| approve a renewal from the app | E, "approve a renewal from the app" | PASS |
| close a request that the desk did by hand | E, "close a request that the desk did by hand" | PASS |
| no internet | E, "no internet" | PASS |
| no answer from the server | E, "no answer from the server" | PASS |
| archived on purpose with a running plan | E, "archived on purpose with a running plan"; U, same title | PASS |
| the line goes | E, "the line goes" (this device and a second one) | PASS |
| a request is approved but he cannot be restored | E, "a request is approved but he cannot be restored"; U, same title | PASS |
| the sale fails | E, "the sale fails" | PASS |
| still works: a normal renewal | E, "still works: a normal renewal"; U, same title | PASS |
| still works: an archived member who owes | E, "still works: an archived member who owes"; U, "only a plan that came after the archive, is not cancelled and has not ended counts" | PASS |
| call a due enquiry (the reported case) | E, "after a call, phone / computer: call a due enquiry (the reported case)" | PASS |
| the other desks and the bell | E, "the other desks and the bell" (both devices; it does not open the bell); `test/crm/alertHandled.test.ts`, "waiting while open and due today; handled when joined, not interested, or called and moved to a later day" (the bell rule) | PASS |
| the person said yes or no | E, "the person said yes or no" | PASS |
| the save gets no answer and the desk taps the same day again | E, same title; `test/crm/cloud.test.ts`, same title | PASS |
| the save gets no answer and the desk taps another day | E, same title; `test/crm/cloud.test.ts`, same title | PARTLY: "the last change was saved just now" is not checked on the screen. The code says it in other words ("An earlier change was saved just now, because the internet came back...", Enquiries.tsx:1155); E:785 checks only the part from "This day is not saved." |
| a date of its own | E, "a date of its own" | PASS |
| not due, or no internet | E, "not due, or no internet" | PASS |
| still works: a request from the app or the web page | E, "still works: a request from the app or the web page" | PASS |
| with a PIN (the reported case) | E, "sign out, phone / computer: with a PIN (the reported case)"; U, same title | PASS |
| with no PIN | E, "with no PIN"; U, same title | PASS |
| an owner with no PIN, and WhatsApp is off | E, same title; U, same title | PASS |
| the PIN state is not read, or the PIN is locked | E, same title; U, same title | PASS |
| still works: unsent or refused payments | `e2e/offline3.spec.mjs`:162-167 (unsent words, "Sign out" disabled); `e2e/offline-money-said.spec.mjs`, helper signOutHere (refused words, "Sign out" enabled) | PASS |
| a pasted number (the reported case) | E, "a pasted number (the reported case)" (six pages, three forms); U, same title | PASS |
| nobody has it | E, "a pasted number (the reported case)" (words on Visits, Enquiries, All branches, Workout plans); `e2e/demo-showcase-uat.spec.mjs`:149 (words on Members) | PARTLY: the words of Collections ("Nothing matches this period and these filters.", Money.tsx:427) are in no test; there only the person is gone |
| the last digits start with 0 | U, "the last digits start with 0"; U, "one rule: no page keeps its own copy of the number search"; `test/crm/collections.test.ts`:246 (receipt number) | PASS |
| still works: name, email and the last digits | U, same title; `test/crm/members.test.ts`, "matchesQuery" | PASS |

## desk-messages

| Scenario | Proof | Verdict |
| --- | --- | --- |
| no UPI ID (the reported case) | E, "the fees reminder: no UPI ID (the reported case)"; U, same title | PASS |
| the owner adds a UPI ID | E, "the owner adds a UPI ID" | PASS |
| a UPI ID that cannot be read | U, "a UPI ID that cannot be read" | PASS |
| still works: a gym with a UPI ID | `test/crm/launchFixes.test.ts`, "fee reminder: the UPI ID in words and a link with the amount owed" (whole English message); U, same title (Hindi and both) | PASS |

## import-plans

| Scenario | Proof | Verdict |
| --- | --- | --- |
| still works: names that were read right stay right | U, same title (all 15 names) | PASS |
| still works: a plan without a length and without an end date | U, same title; `test/crm/auditC7Import.test.ts`, "a plan name with no length and no end date" (now also "Plan: Gold" in the notes) | PASS (new tests written; ran green in 51793409350) |
| still works: undo of an import | `test/crm/undoImport.test.ts`, "removes them all, and the change sent online is deletions only of imported rows"; `e2e/desk.spec.mjs`, "J9 import members from a CSV, then "Undo this import"" | PASS |
| a price before the word (the reported case) | E, "import: a price before the word (the reported case)"; U, same title | PASS |
| other ways to write a price | U, "other ways to write a price" | PASS |
| days a week | U, "days a week" | PASS |
| time of day | U, "time of day" | PASS |
| a comma, a plan number and a plus | U, "a comma, a plan number and a plus" | PASS |
| a length beside a number of days | U, "a length beside a number of days" | PASS |
| a length in Hindi words | U, "a length in Hindi words" | PASS |
| only days a week, with both dates in the sheet | U, "only days a week, with both dates in the sheet" | PASS |
| the gym has a plan of that name | `test/crm/importPreview.test.ts`, "the gym has a plan of that name" (now also runs the import: the plan still runs 2 months) | PASS (new tests written; ran green in 51793409350) |
| the owner reads the preview | E, "import, phone / computer: the owner reads the preview"; `importPreview.test.ts`, same title; the heading "Plans and payments": `e2e/desk-request-parts.spec.mjs`, "import part: phone: a member stands in the file more than once; a preview that fails does not stop the import" | PASS (new tests written; ran green in 51793409350) |
| many new plans | E, "many new plans"; U, "many new plans: eight lines, then how many more" | PASS |
| a member stands in the file more than once | `importPreview.test.ts`, same title; `e2e/desk-request-parts.spec.mjs`, "import part: phone: a member stands in the file more than once; a preview that fails does not stop the import" | PASS (new tests written; ran green in 51793409350) |
| a file for several branches | E, "a file for several branches" | PASS |
| rows with dates and no plan name | E, "rows with dates and no plan name"; `importPreview.test.ts`, same title | PASS |
| the list cannot be worked out | U and `importPreview.test.ts`, same title; the line on the page and the import after it: `e2e/desk-request-parts.spec.mjs`, "import part: phone: a member stands in the file more than once; a preview that fails does not stop the import" | PASS (new tests written; ran green in 51793409350) |
| no new plan | U, "no new plan, or not worked out yet: nothing is drawn"; `importPreview.test.ts`, "the gym has a plan of that name" (empty list) | PASS |
| the owner corrects the file | E, "the owner corrects the file" | PASS |
| still works: the front desk sees no plans to add | E, "still works: the front desk sees no plans to add" | PASS |
