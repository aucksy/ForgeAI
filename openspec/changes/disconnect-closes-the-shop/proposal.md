# A disconnected shop takes no orders (change id: disconnect-closes-the-shop, card R-1365)

Read in the code of 27 Dec 2026 (08d55e653). Nothing live was read. Source: audit find FN-L14-panel-shop-01 (C-14).

## Mentor view

- **Right problem: yes.** "Disconnect the shop" only forgets the key in one browser. The shop stays open on our server. A member can still order and wait at the desk for something nobody at the gym saw.
- **Simpler way:** only change the words ("members can still order"). Not enough: the owner then has no way to stop the orders.
- **What not to build:** a new "closed" mark in the database. The server refuses an order for a product that is off sale already (`member_place_order`, answer GONE). Taking every product off sale closes the shop with calls that are live today. No database step, no waiting for a yes.
- **Who has this button:** only a gym that is kept in one browser and turned the shop on. An online gym and a demo gym do not have it. So few people see this, and it is small.
- **My recommendation:** build it.

## Owner summary

**What goes wrong today.** You keep your gym in one browser. You turned the shop on, and now you tap "Disconnect the shop". Asha still sees your protein bars in her app. She orders two. No screen of your gym shows her order.

**What changes for you.**
1. "Disconnect" first takes all your products off sale on our server. Then nobody can order.
2. When an order is still open, the shop stays with you and the box says: "1 order is still open. Hand it over or cancel it in Shop, then tap 'Disconnect the shop' again."
3. With no internet it says so, says what is done already, and the shop stays connected.
4. The box says that you can't undo this, and to take down the QR poster with the old gym code.

**What does not change.** Members, plans, payments and check-ins stay in the browser. Products and old orders are not deleted.

**Cost.** Rs 0. No database step, no app release. One panel deploy, on your yes.

**Questions for you:** none.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner of a gym kept in one browser, shop on | The box with the new words, "Closing the shop…", the reason when it stays | Finish the open orders, tap again |
| Owner of an online gym or a demo gym | No such button, as today | Nothing new |
| Member who joined that shop | The shop with no products; an order that is still in the bag is refused, as for any product off sale | Nothing |
| Front desk, trainer, HQ | Nothing | Nothing |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner disconnects | The member who wants to buy | The products are gone from the shop | The next time the shop loads |
| A member ordered before that | The owner | The box stops and says how many orders are open | At once |

## Root cause

- **What was missed:** the plan of the shop said what this browser forgets, and not what the server still does for members.
- **First stage that could have caught it:** the plan, table "Other side" (it did not exist in October 2026).
- **Type:** ONE-SIDE-ONLY (one side ends something, and the other side goes on). The table "Other side" is in each plan since 16 Dec 2026, so the type has its check.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| Disconnect keeps every member, plan, payment and check-in | Settings, "Danger zone" | Unchanged |
| A demo gym starts over, a real gym disconnects | ShopProvider `startOver` | Unchanged |
| R-850: sign-out clears the help questions | `cleanOnSignOut` | Unchanged |

## Out of scope

- The order list gives the newest 300 orders (C-56, own card). An open order older than that is not counted here until C-56 is built.
- Joining with the old code still works; the member then sees a gym with no products. The box tells the owner to take the poster down.

## Impact

apps/dashboard: shop/closeShop.ts (new), shop/ShopProvider.tsx, ui/screens/Settings.tsx; tests: test/crm/closeShop.test.ts, e2e/disconnect-shop.spec.mjs, e2e/support.mjs.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: 27 Dec 2026, fresh critic, 16 points, all answered in review.md
- No new design: words in a box that exists, one line for an error, one busy word on the button
- Needs his own yes later: the panel deploy
