# Design: old-dues-said (R-1203)

Paths are under apps/dashboard/src/crm.

## D1. One source
`logic/membership.ts`: `oldDuesOf(memberships, payments, today, exceptId = null): OldDue[]`, each `{ planName, startsOn, unpaidP }`: not cancelled, not booked, not fully paid, oldest first, without the plan `exceptId`. The caller gives the plans of ONE member. `oldDueTotalP(dues)` is the sum. Without `exceptId` the sum equals `dueNowForMember` (test). Personal training packs count, as in Dues.

## D2. The words, `logic/oldDueWords.ts` (through `t()`, with Hinglish)
- `oldDueLine(dues, thisPlan)`: null | "They still owe {amount} on {plan}." | "They still owe {amount} on {n} other plans."
- `oldDueLabel(dues, thisPlan)`: "Still due on {plan}" for one plan, else null (the caller keeps "Still due on their other plans").
- One old plan with the same name as the new plan: "{plan} (from {day})".

## D3. Requests from the app
- `logic/renewPay.ts`: `renewOldDues(request, memberships, payments, today)`: only a renewal that waits or is approved. `exceptId` = the request's `membershipId`, else the plan whose `requestId` is the request's id (Approve has saved the plan, the answer of the server is on its way).
- `renewDoneNote(s, sold, oldDueP = 0)`: four texts change when `oldDueP` > 0.
- `ui/PlanRequestsCard.tsx`: the line, amber, test id `plan-request-old-due`. It is the LAST line of the text, in both states, because one text says "look at what they still owe below".

## D4. Assistant
`assistant/ui/Cards.tsx`, `changeRows`, 'renew': one more row at the end, only when money is due. The plan that this same card is saving (`requestId`) is left out, so the amount does not jump while it saves. The finished card shows no rows, as today.

## D5. Renew form
`ui/forms/SellMembershipSheet.tsx`: `useSale` gives `otherDues`; both rows (`sale-other-due`, `r978-check-other-due`) use `oldDueLabel`.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| renewDoneNote | Requests from the app only | still works: no old money, the same words | renewPay, saveOnline, requestDoneByHand tests; e2e r950-renewpay-uat, request-done-by-hand |
| The payment part of the renew form | Add member form | still works: Add member form, a new person sees no such row | e2e desk-money-parts |
| changeRows | The other assistant cards | still works: the other assistant cards keep their rows | the "renew" case is the only one that changed; test/crm/assistant/planExecute |
| dueNowForMember (not changed) | Members | still works: Members, "Has dues" is the same | test/crm/deskMoneyTrue |
| dueNowForMember (not changed) | Dues | still works: Dues shows the same sums | test/crm/deskMoneyTrue |
| dueNowForMember (not changed) | receipts | still works: receipts ask for the same money | test/crm/deskMoneyTrue |
| hinglish.ts | The whole panel | still works: The whole panel has a Hinglish line for each new line | test/crm/hinglish |

Source of truth: the gym's records on this device (`snapshot`), read again as today; offline they are the local copy.
