# Verify: import-never-sends-itself-later (R-1261)

Who and when: a fresh agent that built none of this, 26 Dec 2026, after 22:53 IST. Commit: d76034db1, live (HQ 21:48 IST, gym panel and websites 22:21 IST).
Run: 51978057883 on d76034db1 (tag deploy-panel-20261226T164505Z), all test jobs green: database, panel (264 files, 4,437 tests, and the Worker tests), mobile (739 files), browser journeys 1 to 3 (356, 358 and 358 tests).
PASS = the named test was green in that run and I opened it and read that it asserts the THEN. "Read, not run" is never a PASS for something that a person sees. I tried nothing on the live site or in the live database.

| Scenario (exact title) | Verdict | Proof |
|---|---|---|
| the internet stops during an import | PASS | `apps/dashboard/e2e/import.spec.mjs`, "J19b R-1261 online import: ..." (the words of the page; 0 plans and 0 receipts after the internet is back)<br>`apps/dashboard/test/crm/importNotSentLater.test.ts`, "nothing of it waits on this device, and no words about a payment are shown" |
| the next payment after a stopped import | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "the page stays open: nothing of the import is sent at the next look, and the next payment is saved at once" |
| an import of plans without a paid amount | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "no plan arrives by itself at the next look, ..." and "the next payment is saved at once, also before this device looks again" |
| still works: a change of an imported plan | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "still works: more days, a cancel or a renewal of an imported plan ..." |
| the same file comes in from another device | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "another device imports the same file: each plan and receipt is there once, ..." |
| only the answer was lost | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "it had landed and only the answer was lost: undo, then the same file again, gives each record once" |
| an import that waits from an older panel | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "another device saved meanwhile: no part of it is sent, and the desk reads what to do"<br>`apps/dashboard/e2e/offline-money-said.spec.mjs`, "R-1261 an import that an older panel kept here is not sent: ..." (the line on the screen, OK hides it) |
| another device saves in between | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "another device saved meanwhile: the cancel arrives, and nothing else of the receipt changes" and "another owner sends it from this device: the money keeps the person who took it" |
| a cancel that waits | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "while it waits, it is shown as a cancel and never as money taken"<br>`apps/dashboard/e2e/offline3.spec.mjs`, "J34e R-1261 a cancelled receipt whose save got no answer: ..." |
| another device cancelled it first | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "negative: another device cancelled it first: its reason stays" |
| still works: one payment without an answer | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "negative: one payment without an answer is sent once, as before"<br>`apps/dashboard/e2e/offline3.spec.mjs`, "J34d a payment whose save got no answer: ..." |
| The right payment comes just after a cancel that waits | PASS | `apps/dashboard/test/crm/offlineReview.test.ts`, "R-1261: behind a cancelled receipt that got no answer, the right payment is taken offline; both arrive, in order" |
| The server refuses a cancel | PASS | `apps/dashboard/test/crm/offlineMoneySaid.test.ts`, "R-1261: a refused cancel of a receipt is not money that was taken" (the refused cancel is put on the list by hand) |
| The front desk takes the right payment while an owner's cancel waits on this device | NOT PROVEN | Proven: the payment is refused with the true reason, nothing is saved, and the list for the bar holds only the words about the cancel (`apps/dashboard/test/crm/importNotSentLater.test.ts`, "the front desk signs in on this device: ..."). Not proven: the bar on the screen. No test draws the bar in this state. Smallest missing proof: draw `DeskBar` with this state (as `gymFull.test.ts` does) and read its words, or one step in a browser test |
| An old import that did not finish is the only thing that waited | PASS | `apps/dashboard/test/crm/importNotSentLater.test.ts`, "another device saved meanwhile: no part of it is sent, ..." (`saysAllSent` is false, and this decides the words on the bar)<br>`apps/dashboard/e2e/offline-money-said.spec.mjs`, R-1261: the line "did not finish" on the screen |

Count: 14 PASS, 0 FAIL, 1 NOT PROVEN.

Seen green by name only, not opened by me: J34d and J34e in `offline3.spec.mjs`. The unit test in the same row was opened and carries the PASS.

The reading of 25 Dec had no row for the last two scenarios: they came later (task 1.5). The news line is in the live ADMIN_NEWS of d76034db1.

## Kept: the reading of 25 Dec 2026

The named tests of this part are also in the green run 51978057883. The count below is the old one; the table above wins.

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
