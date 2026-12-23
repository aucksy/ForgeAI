# Design: money that is not saved is said where the desk looks

## How it works today (code facts, 23 Dec 2026, main 4a24c6cb9; read, not run)

- `apps/dashboard/src/crm/data/outbox.ts` `overlay()`: items with `held` (refused by the server) are left out of the records on screen. `waitingList()` already gives each item's memberId, amountP, at, state.
- `data/cloud.ts` `flushOutbox()`: while a refused new member (`kind 'member'`, held) is on the device, that member's other items are not sent. `forgetOldHeld()` removes held 'member', 'memberEdit' and 'checkIn' items after `HELD_PERSONAL_DAYS` = 30. Then the member's 'sale' and 'payment' items are no longer held back and are sent.
- `removeHeld()` (owner) removes one item only. For a refused new member the plan and payment stay, with the same result.
- `replayRecords()` (outbox.ts, about line 569) holds a payment when its plan is not on the server. It does not look for the member of a sale. Whether the server refuses a plan for a missing member was not read in full: the build must not depend on it.

## Decisions

### D1 The facts
`OfflineInfo` (ui/offlineContext.ts) gets `heldMoney: readonly { memberId: string; amountP: number; at: number }[]`, made in store.tsx from `desk.list`: state 'held' with an amount, plus items that are not held themselves but wait behind a refused new member (`desk.held` with kind 'member' has the memberId). `NO_OFFLINE` gets an empty list.

### D2 The line
`HeldMoneyLine({ memberId })` in ui/offline.tsx. Nothing when there is none. The day is `formatDay` of `at`. Several payments of one member are added into one amount, with the words of "several". Places:
1. screens/MemberDetail.tsx, under the "Still to pay" figure and on the phone's due block (line 441);
2. screens/Money.tsx, each row of the Dues list;
3. ui/FeeDueCard.tsx and Today's dues rows (screens/Today.tsx line 424);
4. forms/CollectPaymentSheet.tsx, under "{money} due in total";
5. screens/Members.tsx, no line (the row is small): a written reason in the source test.
WhatsApp fee messages start from places 1 to 3, so the desk has read the line before.

### D3 The clean-up
`forgetOldHeld()`: a held 'member' item stays while any other item of the same memberId holds a payment or a membership record. Its old 'memberEdit' and 'checkIn' items go as today.

### D4 The removal
`removeHeld(id)`: when the item is a refused new member, all items of that memberId go in the same change. `HeldItem` gets `moneyWithIt: { amountP: number; at: number } | null` and `planWithIt: boolean` for the question. For any other item: as today.

### D5 The guard
In `flushOutbox()`, before `sendItem`: an item that is not a 'member', whose memberId is neither on the server's list (`this.current(false).members`) nor in a waiting 'member' item, is held with the words of the table. This also repairs a device where the clean-up already ran. A person who was removed completely keeps the present path (`isRemovedRefusal`): that check needs the server's answer, so items of kind 'memberEdit' and 'checkIn' are sent as today and only 'sale', 'payment' and 'push' get the guard.

## Words

| Where | Words |
| --- | --- |
| The line, one payment | {money} was taken on {day} on this device, but it is not saved. See the bar at the top. |
| The line, several | {money} was taken in {n} payments on this device, but it is not saved. See the bar at the top. |
| The question, a refused new member with a plan and money | Remove {name} from this device for good? Their plan and {money} taken on {day} will be gone too. They were never sent. |
| The question, with a plan only | Remove {name} from this device for good? Their plan will be gone too. It was never sent. |
| The question, anything else | as today |
| The guard | Not sent: this member is not on your list any more. The money is kept on this device. Add the member again, or remove it here. |
| What's new (panel) | If a payment taken without internet could not be saved, the member's page, Dues and Collect payment now say so, so nobody pays twice. |
| Help article on working without internet | add the same fact, and: The line shows only on the device that took the money. |

## Who sees what

| Role or state | Sees | Can do |
| --- | --- | --- |
| Owner or staff on the device that took the money | The line on the four places; the bar as today | Open the bar; the owner saves it as a cancelled receipt or removes it |
| Owner or staff on another device | Nothing new: that device does not know | As today |
| Trainer | No money screens, as today | Nothing |
| Member | Nothing new in the app | Ask at the desk |
| HQ | Nothing | Nothing |
| A device where nothing was refused | Nothing new | As today |

## Other side

| Action and state | Who must know | What arrives, on which device | Sent from | How told | How fast |
| --- | --- | --- | --- | --- | --- |
| The server refuses a payment | The desk that took it | The bar and the line on the four places, on that computer or phone | The panel on that device | On the screen | 2 seconds after the refusal |
| The same | The owner on another device | Nothing: the desk tells the owner (the bar says "Ask the owner") | None | By mouth | Not told by the panel; written in "Out of scope" |
| The owner saves it as cancelled or removes it | The desk | The line goes | The same device | On the screen | 2 seconds |

## User states

| State | What must be true |
| --- | --- |
| Refused, another desk already took the money (due is 0) | The line shows on the member's page also with no due |
| Refused, then "Try sending again" works | The line goes; the receipt counts |
| Refused new member, 31 days, with money | Member, plan and payment still on the device; nothing sent |
| Refused new member, 31 days, no money and no plan | Gone, as today |
| A device where the clean-up already ran | The plan and payment are held with the guard's words, never sent |
| No internet now | The line still shows |
| Signed in as another person | The same line; the bar's rules as today |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| cloud.ts flushOutbox, forgetOldHeld, removeHeld | sending what waits, check-ins, member edits | still works: what waits is sent once and in order, check-ins and member edits too | apps/dashboard/test/crm/offlineDesk.test.ts, offlinePayments.test.ts, offlineReview.test.ts; e2e/offline3.spec.mjs |
| offline.tsx DeskBar | the bar, "Save as cancelled receipt" | still works: the bar and "Save as cancelled receipt" | apps/dashboard/test/crm/offlineReview.test.ts; e2e/offline3.spec.mjs |
| Money.tsx, MemberDetail.tsx, Today.tsx, FeeDueCard.tsx, CollectPaymentSheet.tsx | dues totals, exports | still works: dues totals and exports leave refused money out | apps/dashboard/test/crm/offlineReview.test.ts |
| offlineContext.ts | "Waiting to send" marks | still works: the "Waiting to send" marks | apps/dashboard/e2e/offline.spec.mjs |
| helpArticles.js, whatsNew.ts | the help pages, What's new | still works: the help pages and What's new | deploy/panel/helpArticles.test.mjs; apps/dashboard/test/crm/whatsNew.test.ts |

## Sources of truth and refresh

This device's own waiting list (`desk.list`). It changes with each send, refusal, save as cancelled and removal, and the screens follow at once. Nothing is read from the server.

## Known limits, accepted

- Another device does not know about refused money here.
- Clearing the browser's data deletes what waits, as today; the panel warns before its own "Clear offline copy".

## Android and iPhone

No change in the member app. The line shows in the panel on Android, iPhone and computer.
