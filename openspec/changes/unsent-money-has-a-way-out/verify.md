# Verify: unsent-money-has-a-way-out (R-1363)

## The 5 finds of A-18, one row each (read in the code of this branch, 27 Dec 2026)

| Find | State | Where |
| --- | --- | --- |
| FN-L5-panel-auth-data-01: refused cash is missing beside the member | Closed by R-1183; the bar now also opens the member | ui/offline.tsx; e2e/offline-money-said.spec.mjs |
| FN-L5-panel-auth-data-02: "Remove from this device" does not name the receipt | Closed by R-1207 | ui/offline.tsx receiptOutWords |
| FN-L5-panel-auth-data-03: money of a refused new member is sent for nobody after 30 days | Closed by R-1183 | data/cloud.ts forgetOldHeld |
| FN-B-time-panel-auth-data-01: a person leaves, and nobody is told of the cash on the phone | Closed by this change | auth/PeopleScreen.tsx, ui/Welcome.tsx, branches/OtherBranchHere.tsx |
| FN-L5-server-database-2-03: receipts stay stuck when the gym's plan ran out | PARTLY: the bar says why and leads to "Pay now". If such a gym may still save receipts is a decision about price (Aakash), before PLAN_GATE_ON is turned on. Today no gym is in this state | ui/offline.tsx blockedWords |

## Each scenario of the spec and its proof

Try-out run 52039883139 (27 Dec 2026, code of 09b923ca8 with the newest main): 28 of 28 browser tests and 4,763 of 4,763 panel tests green; quick check 52039883063 green. Run 1 (52037910325) was red: the tests of this change were wrong in 4 places and one mark had no test (fault row TF-482).

| Scenario | Proof (under apps/dashboard) |
| --- | --- |
| a person who was signed in | e2e/unsent-money-way-out.spec.mjs, test 1; pictures remove-box |
| sign out everywhere | e2e/unsent-money-way-out.spec.mjs, test 1. The owner's own devices: read in PeopleScreen.tsx (`!person.me`), no test |
| a person who never signed in | e2e/unsent-money-way-out.spec.mjs, test 1 (Kiran), added after run 2: proven by the whole run |
| a removed person's phone with one payment | e2e/unsent-money-way-out.spec.mjs, test 1: no name and no sum on the page; pictures removed-phone |
| the owner signs in there | e2e/unsent-money-way-out.spec.mjs, test 1: saved one time, in the name of the taker, and the line is gone |
| the line tells the owner to sign out again | test/crm/unsentMoneyWayOut.test.ts "each line says who must sign in"; pictures removed-phone |
| the money waits for the owner's other branch | e2e/unsent-money-way-out.spec.mjs, test 4; pictures other-branch |
| another gym's money | test/crm/unsentMoneyWayOut.test.ts "a list of another gym is not read into this one" |
| nothing waits | test/crm/unsentMoneyWayOut.test.ts "nothing, an empty list …: no line"; e2e/unsent-money-way-out.spec.mjs, end of test 1 |
| the page is opened again | e2e/unsent-money-way-out.spec.mjs, test 1 (reload) |
| a paused gym | e2e/unsent-money-way-out.spec.mjs, test 4; test/crm/unsentMoneyWayOut.test.ts; pictures paused-bar |
| sign out and the branch switch in a paused gym | e2e/unsent-money-way-out.spec.mjs, test 4; pictures paused-sign-out |
| a payment that only another person can send | e2e/unsent-money-way-out.spec.mjs, test 1 (Kiran); test/crm/unsentMoneyWayOut.test.ts; pictures colleague-sign-out |
| still works: they wait while things can be sent | test/crm/unsentMoneyWayOut.test.ts "a branch can be left …" and "no internet: the sign-out waits"; e2e/unsent-money-way-out.spec.mjs, test 4 (the list is closed while offline) |
| the plan ran out | e2e/unsent-money-way-out.spec.mjs, tests 2 and 3 (owner: "Pay now"; front desk: no button) |
| the gym works again | test/crm/unsentMoneyWayOut.test.ts; test/crm/offlineMoneySaid.test.ts "after a real send: yes"; e2e/unsent-money-way-out.spec.mjs, test 4 (saved one time) |
| a short fault of the server | test/crm/unsentMoneyWayOut.test.ts "a broken or busy server is 'Sending'" |
| more than the member owes | test/crm/unsentMoneyWayOut.test.ts (OVER_DUE gives a line); e2e/unsent-money-way-out.spec.mjs, tests 2 and 3 open the page from a refused payment (TOO_OLD); pictures refused-owner, refused-front-desk |
| a refused new member | test/crm/unsentMoneyWayOut.test.ts "not for a refused new member" |
| a refused new member with money, after 30 days | test/crm/offlineMoneySaid.test.ts "31 days later member, plan and money are still here" |
| money behind a refused new member | test/crm/offlineMoneySaid.test.ts "the money is in no total"; e2e/offline-money-said.spec.mjs "a refused new member with money" |
| "Clear offline copy" with refused money | e2e/offline-money-said.spec.mjs "Clear offline copy"; test/crm/offlineMoneySaid.test.ts |
| "Clear offline copy" with a refused plan and nothing paid | test/crm/offlineMoneySaid.test.ts "names a plan with nothing paid" |
| "All sent" is said only when it was sent | test/crm/offlineMoneySaid.test.ts, group D8 (5 tests) |
| a payment is refused while the panel is open | test/crm/offlineMoneySaid.test.ts "refused while the panel is open" |
| a refused new member with no money and no plan, after 30 days | test/crm/offlineMoneySaid.test.ts "with neither: gone, as today" |
| the member is gone from the device already | test/crm/offlineMoneySaid.test.ts, group D5 |
| a person removed with "Remove test member" | test/crm/offlineMoneySaid.test.ts "a lone payment is not guarded" |
| the owner removes a refused new member | test/crm/offlineMoneySaid.test.ts "the owner removes the member"; e2e/offline-money-said.spec.mjs |
| still works: what waits is sent once and in order, check-ins and member edits too | test/crm/offlineMoneySaid.test.ts "two windows: … saved once"; the offline tests of the whole suite |
| still works: sign out and the branch switch wait for what is still to send | test/crm/offlineMoneySaid.test.ts "the branch switch itself"; test/crm/unsentMoneyWayOut.test.ts |
| still works: the bar and "Save as cancelled receipt" | e2e/offline-money-said.spec.mjs (both sizes, both roles); e2e/unsent-money-way-out.spec.mjs, tests 2 and 3 |
| still works: the help pages and What's new | deploy/panel/helpArticles.test.mjs (21 of 21); e2e/whatsnew.spec.mjs and newdots.spec.mjs |

## Pictures

16 pictures of run 52039883139 (phone 360x800 and computer 1280x900, dark) read on 27 Dec 2026 with the skills impeccable and ui-ux-pro-max. Each says what waits, why and who must act. No text is cut, and the buttons are about 44 high. The blue box in some pictures is the tap mark of the test browser, not a part of the panel. Seen and older than this change: on a phone the floating QR button covers the end of a line of the card behind it.

## Whole run, landing and live look

28 December 2026, 19:43 to 19:45 IST, on the test gym Crispy Curves, on the live gym panel 6ba77938 (from a824396b4; whole run 52185508595 and journeys J1 to J8 52185610735 green).
The panel opens. No payment was held back on a phone live: that needs a phone without internet.
37 server calls of Today, none failed; no fault line in the browser. "What's new" has its 18 lines for 28 December.
