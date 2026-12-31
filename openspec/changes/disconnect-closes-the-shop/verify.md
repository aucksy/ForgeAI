# Verify: disconnect-closes-the-shop (R-1365)

A fresh checker read the asserts of each test on 27 Dec 2026. The checker ran no test.

Runs: whole run 52085870232 on 6dc562121 (27 Dec 2026): types, unit, server, database, crawl and all browser tests green but one new check that asked for one button where the page has two (TF-503, a fault of the test); repaired in e166a8c40 and green alone in the small try-out 52089510136. The panel code is the same in both

PASS = an assert covers the THEN lines. PARTLY = one THEN line has no assert. NOT PROVEN = no assert.

## Each scenario of the spec and its proof

| Scenario | Proof | State |
| --- | --- | --- |
| no open order | apps/dashboard/test/crm/closeShop.test.ts "no open order: every product that is on sale goes off sale, and the orders are read after that"; apps/dashboard/e2e/disconnect-shop.spec.mjs "R-1365 phone / computer: disconnect waits for an open order, then closes the shop on the server" (0 products on sale, the key is gone); 0020_gym_side_retries.sql "1k an order for a product that is off sale" (GONE) (test added after the check, 27 Dec) | PASS |
| an open order | The same browser test (0 on sale, the exact words "1 order is still open", the key is kept); closeShop.test.ts "the words say how many orders are open and what to do" | PASS |
| an order comes in at the same moment | closeShop.test.ts "open orders keep the shop connected, also one that came in while the products went off sale" (closed is false, 2 open orders); the words of the box: the browser test | PASS |
| no internet | closeShop.test.ts "a cut in the middle says that a part is done, and the next try finishes it"; the browser test (exact words, one product less on sale, the key is kept, the next tap goes on) | PASS |
| the shop is gone from the server | closeShop.test.ts "nothing done yet: offSale is false; a deleted product and an unknown key do not stop it" (BAD_KEY gives closed: true); the browser test shows that the key goes after closed: true | PASS |
| still works: the gym's own records | apps/dashboard/e2e/disconnect-shop.spec.mjs: members, plans, memberships, payments and visits of the browser are read before and after, and are the same (test added after the check, 27 Dec) | PASS |

## Still works

The design has no impact map table. The "still works" scenario of the spec stands in the table above.

## Live look

28 December 2026, 19:43 to 19:45 IST, on the test gym Crispy Curves, on the live gym panel 6ba77938 (from a824396b4; whole run 52185508595 and journeys J1 to J8 52185610735 green).
Shop opens with its orders and products. The shop was not disconnected live: that would change the test gym.
37 server calls of Today, none failed; no fault line in the browser. "What's new" has its 18 lines for 28 December.
