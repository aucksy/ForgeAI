# Design: small-true-numbers

**D1. Ended recently = 45 days.** `ENDED_WITHIN_DAYS` in logic/audience.ts becomes `WINBACK_WINDOW_DAYS` (45, logic/membership.ts). The assistant's `DEFAULT_DAYS.ended`, `WINBACK_DAYS` in suggestions.ts and the words in deploy/panel/assistCatalogue.js take the same number. `acrossBranches` asks `endedRecently(view)`; the filter reads "Plan ended (last 45 days)". The group id `ended30` keeps its name. A person who says a number of days to the assistant still gets that number.

**D2. Ends in 7 days, a plan that has not started.** The member view gets `bookedUntil`: the last day of all booked gym plans when nothing covers today. One helper, `endsInDays(view, today)` in logic/membership.ts, gives the days for every place: `endingSoon` (Messages, All branches, Monday summary, assistant, the message line on Today), the four tiles of Today, the call list on Today and the "Plan ending" message. The call list on Today and the number on "Members" in the menu use one rule (`onCallList`), and a booked plan that ends soon stands there with the plans that end soon (`compareCalls`). A trial week with a yearly plan booked after it does not count. The message names the plan's own last day ("ends on 3 Jan"), never "today". The state stays `upcoming`; no page changes its label.

**D3. Written off.** `cancelMembership` keeps `cancelledAt` (ms) on the plan; `uncancelMembership` takes it away. It is read only while the plan is cancelled. `givenUpOn` decides if a cancel is money that the gym gave up. It is NOT when: the plan was written down on the day of the cancel; one of its receipts is cancelled too (the money went back; a receipt that was cancelled and written again later is a correction and does not count); or the member got another standing plan of the same kind for the same days, written down from the day before the cancel to the day after it (it was replaced; a plan sold weeks later is a new sale). `owedListOn(day)` keeps a given-up plan as owed on the days before, and `writtenOffIn` adds the unpaid money inside the window, so the fall of the line and the words are the same sum. A plan that had not started is not in it. A plan cancelled before this panel stays as today. The words stand on the "Fees due" tile of "Your numbers" and on its page: "₹2,000 written off (plan cancelled)", or "(2 plans cancelled)", only above 0. The first "Fees due" tile of Today and Money -> Dues do not change. Only the owner sees money totals, so only the owner sees it.

**D4. Not handed over** (0224 parts C and D, ShopScreen.tsx). `owner_set_order_status` takes `collected` to `ready` when the key is an owner's and the order changed less than 7 days ago. Staff: `OWNER_ONLY`. Older: `BAD_STEP`. The collected card of the owner says when it was collected and has the button "Mark as not collected". It asks one question: "Mark order 1042 as not collected?", with the words that it goes back to Ready, the sum that leaves the shop money, and that it counts on the day it is collected again. No button while online money of the order must go back to the member: that line hangs on "Collected". The desk's list of online payments can be late, so the tap asks the payment server first: money that came in after the hand-over, or no answer while online payments are on, stops the step and says so. An online payment stays on the order. The stock does not move, because "Ready" keeps it too. The member's app shows "Ready" again and sends no pop-up (part D: 0205 would send a second one). A refusal says "This order cannot go back to Ready now. We updated the list."

**D5. The offer day goes with its check-in** (0224 part B). A trigger on the check-in record: when a check-in is taken back, its day leaves the offer, but only when no other check-in of that day counts for the offer, and only while the reward is not earned. So the desk's list and the member's app are right at once, and the phone does not have to send anything. A reward that is earned or given stays: the desk and the owner decide. A fault in the trigger never stops the desk. Known and accepted: a check-in that was undone by mistake and written again counts for the offer from the next day on, because the member's app sends its days once a day.

**D6. The assistant.** One day of "who came" and "who is inside now" give one row for each member (the newest check-in). A custom period that starts after today gives the card "These days have not come yet." with no number.

**D7. Words.** AllBranches: more branches, but this sign-in cannot open them: "Sign in with your mobile number" / "Your gym has 3 branches. This device still uses an old sign-in that opens only this branch. To see all branches together, sign in with your mobile number and PIN. Write to MettleUp, and we will help you.", with a button to "Help and feedback" (this sign-in has no "Sign out" button, and an owner with no PIN must not lose it). `SUSPENDED_WORDS`, `PLAN_READ_ONLY` and the desk's banner of a plan that has run out: "You can still look at everything, and the owner can download the data." The owner's banner keeps "download your data". PayMettleUp: an amount that is not the price gives the hint "The price above is ₹1,499. Look at the amount again before you send it." The three join texts and the page helper say "They pay online or at the desk" only while the Worker's JOIN_PAY switch is on. The printed poster keeps "Pay at the desk": the desk always takes money.

**D8. HQ.** `membersRegister` leaves out archived members in the gym list, in the branch groups and in the system page (0224 part A: three swaps on the live text, so it works before and after 0215). The filter and the tile say "Trial or plan ended, not paid".

**Order of the live steps:** 0224 first, then the panel and HQ in any order. New panel on a server without 0224: "Mark as not collected" says that the order cannot go back now. Old panel on a server with 0224: works as before.

## Impact map

| Touched part | Also used by | Still works, and the test |
| --- | --- | --- |
| The rule "ends in N days" (logic/membership.ts) | tiles of Today, member list of a tile, booked renewal | Tiles and list use one rule, and a booked renewal is in none of them: deskMoneyTrue.test.ts, homeTiles.test.ts |
| "Ended recently" 45 days | message groups, call list, assistant | The other message groups are the same: audience.test.ts; call list: membership.test.ts; assistant with a said number of days: assistant/answer.test.ts |
| WhatsApp text "Plan ending" | running plan, Hindi text | A running plan reads as before, in English and Hindi: whatsapp.test.ts |
| All branches | Monday summary, branch totals | Monday summary and branch totals agree: deskMoneyTrue.test.ts, branches.test.ts |
| Past days of "Fees due" | owed list, Money -> Dues, sales on credit | The owed list of today, Dues and credit sales are the same: ownerNumbers.test.ts, desk-money-true.spec.mjs |
| Shop order steps | money back, expenses, stock, cancel | Money back stays, cancel stays final, stock and expenses count once: onlineMoneyTold.test.ts, uat_shop_orders.sql, 0224 test |
| Order pop-ups | first ready pop-up, cancelled pop-up | The first ready and the cancelled pop-up come as before: 0205 test, 0224 test |
| Check-in record (trigger) | check-in, undo of a check-in, offer reward, challenges | Check-in and its undo save as before, an earned offer reward stays, challenges read the record themselves: 0025 test, 0224 test, checkin.test.ts |
| HQ counts | gym list, groups, system page | All three lists, groups and the system page have one count: 0224 test, 0031 test |
| Join texts | join page, web page helper, invite message | The join page, web page helper and invite message say "at the desk" while the switch is off: planLists.test.mjs, oneLink.test.ts |

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | All of it | Put a collected order back for 7 days |
| Front desk | 45 days, one row for each person, the paused words | Nothing new; no money totals, no "Mark as not collected" |
| Trainer | Nothing new | Nothing new |
| Member | "Ready" again on an order; one day less in the offer when the desk takes a check-in back | Nothing new |
| HQ (Aakash) | The member count, the filter words | Nothing new |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner puts an order back to "Ready" | The member | The order in the app says "Ready"; no pop-up | When the app comes to the front |
| The same | The other desk | The card moves from Collected to Ready | At the next refresh |
| The desk takes a check-in back | The member | The count of the offer in the app is one day less | At once on the server; the app reads it when the gym tab opens |
| The owner cancels a plan with money owed | The owner | The line under "Fees due" | At once |

## States

- No internet: "Mark as not collected" waits like the other order buttons (the shop needs internet).
- Two people at once: the server locks the order; the second one gets "BAD_STEP" words and the fresh list.
- MettleUp paused the gym: the server refuses, as for each order step.
- Hinglish: the new lines have a twin in hinglish.ts where the page is in Hinglish.
