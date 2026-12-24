# Design: money that is not saved is said where the desk looks

## How it works today (code facts, 23 Dec 2026, main 4a24c6cb9; read, not run)

- `apps/dashboard/src/crm/data/outbox.ts` `overlay()`: items with `held` (refused by the server) are left out of the records on screen. `waitingList()` already gives each item's memberId, amountP, at, state.
- `data/cloud.ts` `flushOutbox()`: while a refused new member (`kind 'member'`, held) is on the device, that member's other items are not sent. `forgetOldHeld()` removes held 'member', 'memberEdit' and 'checkIn' items after `HELD_PERSONAL_DAYS` = 30. Then the member's 'sale' and 'payment' items are no longer held back and are sent.
- `removeHeld()` (owner) removes one item only. For a refused new member the plan and payment stay, with the same result.
- `replayRecords()` (outbox.ts, about line 569) holds a payment when its plan is not on the server. It does not look for the member of a sale. Whether the server refuses a plan for a missing member was not read in full: the build must not depend on it.

## Decisions

### D1 What counts as not saved (one pure rule in data/outbox.ts)
`stuckIds(items)`: an item is STUCK when it is `held`, or when it belongs to a member whose own new-member item (`kind 'member'`) is held here. Used by:
- `overlay()`: a stuck plan or payment is left out of the records on screen, as a held one is today;
- `waitingSummary()` and `waitingList()`: stuck items are counted as "not saved", never as "waiting to send" (so Today and the bar do not say "Sending…" without end);
- the counts that switch off "Sign out" (auth/PeopleScreen.tsx) and the branch switch (branches/BranchSwitch.tsx): a stuck item does not switch them off. The list is filed by gym and stays on the device.
`heldMoneyOf(items)`: `readonly { memberId; memberName; amountP; at; plan: boolean; receiptNo: string | null }[]`, one for each stuck payment, and one for each stuck sale (amountP 0 when nothing was paid). `OfflineInfo` (ui/offlineContext.ts) gets it as `heldMoney`, made in store.tsx; `NO_OFFLINE` gets an empty list. The name is read from the item itself (a refused new member is not in the records), else from the records, else "A member".

### D2 The lines, in ui/offline.tsx
`HeldMoneyLine({ memberId })`, the full line, on the screens where the desk takes money. Nothing when there is none. The day is `formatDay(dateISOFromEpoch(at))`. Several payments become one sum. A stuck sale with no money gets the plan line.
1. screens/MemberDetail.tsx: directly under the "Still to pay" tile (lines 557 to 562), and in the same place when nothing is due;
2. screens/Money.tsx: each row of the Dues list;
3. forms/CollectPaymentSheet.tsx: under "{money} due in total";
4. forms/SellMembershipSheet.tsx: at the top of the sheet, for "Renew" and for a new sale.
`HeldMoneyMark({ memberId })`, the short line with no amount, where a list only leads to the person or starts a WhatsApp fee message:
5. screens/Today.tsx: the fee rows (line 424) and "Came in today with an ended plan or fees due" (lines 492 to 553);
   Code review 23 Dec: also "Talk to these members" (plans ending or ended).
6. ui/FeeDueCard.tsx: it stands in the bell, and its approved design says "Never an amount";
7. screens/Members.tsx: the rows with the fee message button (line 344).
Added by the code review of 23 Dec 20:30:
8. assistant/ui/Cards.tsx: the full line on the change card of a payment and of a renewal, above its button; the note of D7 on the card of a new member; the short line under each member in an answer;
9. ui/PlanRequestsCard.tsx: the full line on each "renew" request, because Approve sells a plan and "Save payment" takes money. Not on a pause (it takes no money);
10. ui/OwnerNumbers.tsx and ui/WhatsAppSheet.tsx (one by one): the short line for messages about fees, plans ending and plans ended (`asksForMoney` in logic/whatsapp.ts, one rule for both).
The source test reads src/crm/ui, src/crm/assistant and src/crm/pay, and also matches `recordPayment(` and `sellMembership(`. pay/SaveOnlinePayment.tsx has a reason and no line: it saves money that already came in online.
No line, with the reason written in the source test: Attendance.tsx (a mark only; the money is asked on the member's page), DueDaySheet.tsx (sets a day, takes no money), Receipt.tsx (a saved receipt).

### D3 The clean-up
`forgetOldHeld()`: a held 'member' item stays while any other item of the same memberId carries a payment or a plan. Its old 'memberEdit' and 'checkIn' items go as today.

### D4 Removal, and "Clear offline copy"
`removeHeld(id)`: when the item is a refused new member, all items of that memberId go in the same change. `HeldItem` gets `memberName`, `moneyWithIt: { amountP: number; at: number; n: number } | null` and `planWithIt: boolean` for the question. For any other item: as today. The bar's own line of a refused new member names the money for everybody (staff do not see the question).
`clearDeviceWaitingWords` also gets what is not saved (`notSavedOf`): payments with their sum, plans with nothing paid, and other refused things. The first sentence counts only what still waits to be sent (waiting minus stuck); with none, it asks "Clear the offline copy on this device?". The red button still counts everything that goes.

### D5 The guard against a sale for nobody
In `flushOutbox()`, before `sendItem`, for an item that carries a plan record (kind 'sale') and only for that: when its memberId is neither in `this.current(false).members` nor in a waiting 'member' item, read the records again once (`pull`), look again, and if still missing hold it with the words of the table. A lone payment is not guarded: the server already refuses one whose plan is missing, and a person removed with "Remove test member" keeps the present path (removeTestMember.test.ts 100 to 114 stays green with no change). `memberMissing: true` is stored on the held item: the bar then shows no "Save as cancelled receipt" for it, because that would send the plan of a person who does not exist.

### D6 The screen follows at once
`refresh()` in cloud.ts (lines 955 to 960) returns true also when the held state of an item changed, so the records are drawn again and a payment that was refused a moment ago leaves the totals.

### D7 The same person is added again (code review 23 Dec)
`refusedMembersOf(items)` in data/outbox.ts: each refused new member here with name, mobile and the money taken. `RefusedMemberNote({ phone })` in ui/offline.tsx shows the warning when the typed mobile is the same: above every step of the add form, and on the assistant's card of a new member. It never stops a save: the owner may have decided to add the person again.

### D8 "All sent" only when it was sent (code review 23 Dec)
`DeskState.takenOff` counts things that left the list and are not on the server. Two windows of the panel share one list, so a removal in one window is seen by the other. `saysAllSent` (ui/offlineContext.ts) is false when that number moved. A change of details that another window sent cannot be told apart, so nothing is said then.

## Words

{money}, {day}, {n}, {name}, {no} are filled in.

| Where | Words |
| --- | --- |
| Full line, staff and trainer | {money} was taken on {day} on this device, but it is not saved. Do not take it or type it in again. Ask the owner. |
| Full line, owner | {money} was taken on {day} on this device, but it is not saved. Do not take it or type it in again. The bar at the top of the page shows why. |
| Full line, several | the same with "{money} was taken in {n} payments on this device, but it is not saved." |
| Full line, a plan with no money, staff and trainer | A plan was sold on {day} on this device, but it is not saved. Do not sell it again. Ask the owner. |
| The same, owner | A plan was sold on {day} on this device, but it is not saved. Do not sell it again. The bar at the top of the page shows why. |
| Short line | A payment or plan of this member is not saved. Open their page first. |
| The bar, a refused new member with money (added to its line) | {money} taken on {day} waits with this member and is not saved. |
| The question, a refused new member with a plan and one payment | Remove {name} from this device for good? Their plan and {money} taken on {day} will be gone too. They were never saved. |
| The question, several payments | Remove {name} from this device for good? Their plan and {money} taken in {n} payments will be gone too. They were never saved. |
| The question, with a plan only | Remove {name} from this device for good? Their plan will be gone too. It was never saved. |
| The question, anything else | as today |
| "Clear offline copy", added when money is not saved | {money} in {n} payments was never saved. It will be gone too. (1 payment: "{money} in 1 payment was never saved. It will be gone too.") |
| "Clear offline copy", only refused things (first sentence) | Clear the offline copy on this device? |
| "Clear offline copy", a plan with nothing paid | 1 plan with nothing paid was never saved. It will be gone too. ({n} plans with nothing paid were never saved. They will be gone too.) |
| "Clear offline copy", other refused things | 1 new member, change or check-in was never saved. It will be gone too. ({n} new members, changes or check-ins were never saved. They will be gone too.) |
| The add form, the mobile of a refused new member | {name} with this mobile number is already on this device, but not saved. {money} was taken. Look at the bar at the top before you add them again. (Nothing taken: without the second sentence.) |
| The guard, staff and trainer | Not saved: {name} is not on your member list. {money} from {day} is kept on this device. Ask the owner. |
| The guard, owner | Not saved: {name} is not on your member list. {money} from {day} is kept on this device. Add the member and this payment again by hand, then remove this one. |
| The guard, no money | the same without the sentence about {money}; owner: "Add the member and the plan again by hand, then remove this one." |
| What's new (panel) | If a payment taken without internet could not be saved, the member's page, Dues and "Collect payment" now say so on that device. |
| Help article on working without internet | the same fact, and: The line shows only on the device that took the money. |

## Who sees what

| Role or state | Sees | Can do |
| --- | --- | --- |
| Owner on the device that took the money | The lines of D2; the bar with the reason | Try again, save as a cancelled receipt, or remove it |
| Staff on that device | The lines of D2 with "Ask the owner" | Ask the owner |
| Owner or staff on another device | Nothing new: that device does not know | As today |
| Trainer on that device | The member's page as today, with the same line as staff | Ask the owner |
| Member | Nothing new in the app | Ask at the desk |
| HQ | Nothing | Nothing |
| A device where nothing was refused | Nothing new | As today |

## Other side

| Action and state | Who must know | What arrives, on which device | Sent from | How told | How fast |
| --- | --- | --- | --- | --- | --- |
| The server refuses a payment | The desk that took it | The bar and the lines of D2, on that computer or phone | The panel on that device | On the screen | 2 seconds after the refusal |
| The same | The owner on another device | Nothing: the desk tells the owner (the bar says "Ask the owner") | None | By mouth | Not told by the panel; written in "Out of scope" |
| The owner saves it as cancelled or removes it | The desk | The line goes | The same device | On the screen | 2 seconds |

## User states

| State | What must be true |
| --- | --- |
| Refused and nothing is due | The line shows on the member's page also with no due |
| Staff's payment older than 31 days, refused; then the owner opens the panel here | It is sent again and accepted, as today; the line goes. Nobody typed it in twice, because the line said not to |
| A refused new member waits with money | "Sign out" and the branch switch work; the money is in no total |
| A refused renewal | "Renew" says that a plan was sold and is not saved |
| Refused, then "Try sending again" works | The line goes; the receipt counts |
| Refused new member, 31 days, with money | Member, plan and payment still on the device; nothing sent |
| Refused new member, 31 days, no money and no plan | Gone, as today |
| A device where the clean-up already ran | The plan and payment are held with the guard's words, never sent |
| No internet now | The line still shows |
| Signed in as another person | The same line, with the words of their role |
| Two panel windows, one with an old copy | The guard reads again before it holds anything |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| outbox.ts overlay, waitingSummary, waitingList | sign out, branch switch, the counts of what waits | still works: sign out and the branch switch wait for what is still to send | apps/dashboard/test/crm/offlineReview.test.ts, offlineDesk.test.ts; new cases in offlineMoneySaid.test.ts |
| cloud.ts flushOutbox, forgetOldHeld, removeHeld | sending what waits, check-ins, member edits | still works: what waits is sent once and in order, check-ins and member edits too | apps/dashboard/test/crm/offlineDesk.test.ts, offlinePayments.test.ts, offlineReview.test.ts; e2e/offline3.spec.mjs |
| offline.tsx DeskBar | the bar, "Save as cancelled receipt" | still works: the bar and "Save as cancelled receipt" | apps/dashboard/test/crm/offlineReview.test.ts; e2e/offline3.spec.mjs |
| Money.tsx, MemberDetail.tsx, Today.tsx, Members.tsx, FeeDueCard.tsx, CollectPaymentSheet.tsx, SellMembershipSheet.tsx | dues totals, exports | still works: dues totals and exports leave refused money out | apps/dashboard/test/crm/offlineReview.test.ts |
| offlineContext.ts | "Waiting to send" marks | still works: the "Waiting to send" marks | apps/dashboard/e2e/offline.spec.mjs |
| helpArticles.js, whatsNew.ts | the help pages, What's new | still works: the help pages and What's new | deploy/panel/helpArticles.test.mjs; apps/dashboard/test/crm/whatsNew.test.ts |

## Sources of truth and refresh

This device's own waiting list (`desk.list`). It changes with each send, refusal, save as cancelled and removal, and the screens follow at once. Nothing is read from the server.

## Known limits, accepted

- Another device does not know about refused money here.
- Clearing the browser's data deletes what waits, as today; the panel's own "Clear offline copy" now names the money.
- A panel tab that was opened before the deploy keeps the old clean-up until it is loaded again.
- A sale that waits for a person removed with "Remove test member" is held; the owner removes it. Test gyms only.
- request-done-by-hand (D10) also writes in outbox.ts, cloud.ts, store.tsx, whatsNew.ts and helpArticles.js. It is built first; the two rules do not touch each other.

## Android and iPhone

No change in the member app. The line shows in the panel on Android, iPhone and computer.
