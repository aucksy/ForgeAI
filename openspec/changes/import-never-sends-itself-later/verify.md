# Verify: import-never-sends-itself-later (R-1261)

Run: 51754159910 on commit 901da5850 (25 Dec 2026), all jobs green. Nothing of this change is in the newer commit 657ba952e. PASS = the named test ran green in that run, and I read what it asserts. Nothing was tried live.

Short names: **import** = `apps/dashboard/test/crm/importNotSentLater.test.ts` (15 tests), **J19b** = `apps/dashboard/e2e/import.spec.mjs`, "J19b R-1261 online import: the internet drops at the plans and payments; undo, then the same file again: each receipt once", **J34e** = `apps/dashboard/e2e/offline3.spec.mjs`, "J34e R-1261 a cancelled receipt whose save got no answer: it waits as a cancel, no money, and arrives by itself".

| Scenario (exact title) | Proof: test file and exact test name | Verdict |
|---|---|---|
| the internet stops during an import | import, "nothing of it waits on this device, and no words about a payment are shown"<br>J19b (the exact words of the page, and 0 plans and 0 receipts after the internet is back) | PASS |
| the next payment after a stopped import | import, "the page stays open: nothing of the import is sent at the next look, and the next payment is saved at once" | PASS |
| an import of plans without a paid amount | import, "no plan arrives by itself at the next look, and the next payment is saved at once"<br>import, "the next payment is saved at once, also before this device looks again" | PASS |
| still works: a change of an imported plan | import, "still works: more days, a cancel or a renewal of an imported plan that got no answer is sent at the next look" | PASS |
| the same file comes in from another device | import, "another device imports the same file: each plan and receipt is there once, also after this device looks again" | PASS |
| only the answer was lost | import, "it had landed and only the answer was lost: undo, then the same file again, gives each record once" | PASS |
| an import that waits from an older panel: no part is sent, and the desk gets the one line | import, "another device saved meanwhile: no part of it is sent, and the desk reads what to do"<br>import, "it is on the server already: it leaves the list without a word" | PASS |
| an import that waits from an older panel: the line is seen on the bar, and OK hides it | offline-money-said, "R-1261 an import that an older panel kept here is not sent" (green in run 51760180570 on 826916f77)<br>picture r1261-phone-old-import | PASS |
| another device saves in between | import, "another device saved meanwhile: the cancel arrives, and nothing else of the receipt changes"<br>import, "another owner sends it from this device: the money keeps the person who took it"<br>J34e | PASS |
| a cancel that waits | import, "while it waits, it is shown as a cancel and never as money taken"<br>J34e (the row "Cancel of receipt 2026-27/0001, ₹500 (not confirmed yet)") | PASS |
| another device cancelled it first | import, "negative: another device cancelled it first: its reason stays" | PASS |
| still works: one payment without an answer | import, "negative: one payment without an answer is sent once, as before"<br>`apps/dashboard/e2e/offline3.spec.mjs`, "J34d a payment whose save got no answer: kept, not printable yet, never taken twice, sent once" | PASS |
| The right payment comes just after a cancel that waits | `apps/dashboard/test/crm/offlineReview.test.ts`, "R-1261: behind a cancelled receipt that got no answer, the right payment is taken offline; both arrive, in order" | PASS |
| The server refuses a cancel | `apps/dashboard/test/crm/offlineMoneySaid.test.ts`, "R-1261: a refused cancel of a receipt is not money that was taken" (the refused cancel is written into the list by hand; no server refuses it in the test) | PASS |
| lock: "Undo this import", then the same file again | `apps/dashboard/e2e/desk.spec.mjs`, "J9 import members from a CSV, then "Undo this import""<br>`apps/dashboard/test/crm/undoImport.test.ts`, all 8 tests<br>J19b | PASS |
| lock: a payment of a member who came from an import still waits and is sent once | import, "negative: one payment without an answer is sent once, as before" (the plan is from an import)<br>import, "R-1261: a payment on an imported plan, and the cancel of an imported receipt, are still money that waits here" | PASS |

How the names show in the run: the browser tests are listed by name. For the unit files the run lists the file and its number of tests: importNotSentLater 15, offlineReview 21, offlineMoneySaid 53, undoImport 8, all green.

Count: 16 PASS, 0 FAIL, 0 NOT PROVEN.

The first reading was done by a fresh agent on run 51754159910. The builder then wrote tests for the missing rows and read their pictures (25 Dec 2026, 15:20). In run 51760180570 all browser parts are green; one other job is red on a faulty test of the mail server (TF-406), which has no part in this change.
