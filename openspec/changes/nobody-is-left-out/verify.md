# Verify: nobody-is-left-out (R-1366)

A fresh checker read the asserts of each test on 27 Dec 2026. The checker ran no test.

Runs: whole run 52085870232 on 6dc562121 (27 Dec 2026): types, unit, server, database, crawl and all browser tests green but one new check that asked for one button where the page has two (TF-503, a fault of the test); repaired in e166a8c40 and green alone in the small try-out 52089510136. The panel code is the same in both

PASS = an assert covers the THEN lines. PARTLY = one THEN line has no assert. NOT PROVEN = no assert.

## Each scenario of the spec and its proof

| Scenario | Proof | State |
| --- | --- | --- |
| the internet goes after the PIN is saved | apps/dashboard/e2e/whatsapp-code-uat.spec.mjs, the "Forgot your PIN?" test, step R-1366 (C-55): the second tap opens Today, and the PIN was saved one time | PASS |
| the answer of the save gets lost | apps/dashboard/e2e/whatsapp-verify-uat.spec.mjs, step R-1366 (C-55): the second tap opens Today, one save | PASS |
| another PIN after that | apps/dashboard/e2e/whatsapp-verify-uat.spec.mjs "R-1366, phone: the PIN was saved but the answer was lost; another PIN after that needs a new check" (test added after the check, 27 Dec) | PASS |
| a PIN was set on another device | apps/dashboard/e2e/pin.spec.mjs, step R-1366 (C-55): no box at first, then "Your current PIN" in the same window; the new PIN is not typed again and is saved | PASS |
| 7 members with one name | apps/dashboard/e2e/assistant-uat.spec.mjs "AI Assistant R-1366: 7 members with one name: the true count, and each of them can be picked"; apps/dashboard/test/crm/assistant/maskMatch.test.ts "12 members with one name: all 12 can be picked, running plans first" | PASS |
| two members with the same full name | The same browser test ("Mobile ends in 4400" and "4401", on 2 rows only); maskMatch.test.ts "two members with the same full name: the end of the mobile number tells them apart" | PASS |
| still works: two members with one name | maskMatch.test.ts "first name only -> that member; two with that name -> he picks; nobody -> none" (both are in the choice); apps/dashboard/e2e/assistant-uat.spec.mjs "R-1366: 2 members with one name: both show at once, with no Show all" (test added after the check, 27 Dec) | PASS |
| a person who joined online | apps/dashboard/test/crm/enquiries.test.ts, followUpMessage, 'the note "%s" does not go out as it is' | PASS |
| a question from the web page | The same table of notes (the exact words of the question) | PASS |
| a long question | enquiries.test.ts "a long question from the web page never ends inside a word" | PASS |
| somebody who says that they are a member | enquiries.test.ts "somebody who says that they are a member is not asked to start this week" | PASS |
| still works: what the desk typed | enquiries.test.ts "English: first name, the gym, what they asked about, signed" | PASS |
| free days as a prize | apps/dashboard/test/crm/challenges.test.ts "the line under the list: all given, by hand for some, or the old by-hand line" (owner and desk, exact words) | PASS |
| the challenge ended and every winner was skipped | apps/dashboard/test/crm/challengeConfirm.test.ts "the line under the list asks the owner to check, and tells the desk who decides" | PASS |
| the challenge ended and the owner gave the days | challenges.test.ts, the same test as "free days as a prize" (the exact line, without "by themselves") | PASS |
| an old open order | supabase/tests/0219_every_open_order.sql "1ordered", "2ready", "3count" (the list holds them); 0219_every_open_order.sql "6finished", "6left" (order 1 handed over, order 2 cancelled, behind 300 newer ones) (test added after the check, 27 Dec) | PASS |
| old closed orders | 0219 "4closed", "3count" | PASS |

## Still works

The design has no impact map table. The "still works" scenario of the spec stands in the table above.

## Live look

28 December 2026, 19:43 to 19:45 IST, on the test gym Crispy Curves, on the live gym panel 6ba77938 (from a824396b4; whole run 52185508595 and journeys J1 to J8 52185610735 green).
Database 0219 is live (19:01), its text and rights read back right. Shop, Orders opens: 0 orders in each state, as the test gym has none.
37 server calls of Today, none failed; no fault line in the browser. "What's new" has its 18 lines for 28 December.
