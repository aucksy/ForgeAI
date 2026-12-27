# Fresh review: old-dues-said (R-1203)

Read on 24 Dec 2026, by reading only: `git diff desk-small old-dues-said` (5 commits, last eb500212a) and the code around it. Nothing was run.

## Verdict

**No serious find. No MUST.** No path was found where the new line shows a wrong amount, the money of another member, or an amount to a person who could not see it before. Repair the 3 SHOULD items before the cloud run: they are words about giving money back, which is the money this change is about.

Paths are under apps/dashboard.

## SHOULD

### S1. "Give the extra back" still stands while old money is owed (UPI payment above the price)
- **Where:** src/crm/logic/renewPay.ts:168.
- **How it goes wrong:** Monthly costs ₹1,500, she says she paid ₹2,000 by UPI, and she owes ₹1,000 on Starter. The card says "...₹500 more than this plan costs now: save ₹1,500 on their member page and give the extra back." The line under it says "They still owe ₹1,000 on Starter." The desk is told to hand back ₹500 that the gym may keep for Starter. The change already repairs the sister sentence (line 163), so the two now disagree. tasks.md has this as an open question; my answer is yes, change it here.
- **Repair:** in that `if (left < 0 && sold)` block:
  ```ts
  const save = `Check your bank or UPI app. They paid ${formatINR(payAmountP(s))}, ${formatINR(-left)} more than this plan costs now: save ${formatINR(sold.unpaidP)} on their member page`;
  return owesMore ? `${save}. Do not give the ${formatINR(-left)} back yet: look at what they still owe below.` : `${save} and give the extra back.`; // member-words
  ```
  Add one row to test/crm/renewPay.test.ts: `saidState`, `{ unpaidP: 400000, totalP: 400000, receiptSaved: false }`, with 0 and with 100000.

### S2. The new sentence speaks of extra money when there may be none
- **Where:** src/crm/logic/renewPay.ts:163. Also proposal.md (table), specs/old-dues/spec.md ("said paid by UPI") and test/crm/renewPay.test.ts.
- **How it goes wrong:** she paid ₹1,500 by UPI and the desk saved that same ₹1,500 by hand with "Collect payment". Nothing is extra. The old text said "**If** this UPI payment is extra, give it back." The new text, "Before you give extra money back, look at what they still owe below.", drops the "if" and does not say which money. A desk person can read it as "there is money to give back".
- **Repair:** `This plan is already paid in full. If this UPI payment is extra, do not give it back yet: look at what they still owe below.` Change the same words in the proposal, the spec and the test.

### S3. A third "give it back" is not in the plan's open list
- **Where:** src/crm/pay/SaveOnlinePayment.tsx:77, shown in "Paid online, receipt not made" and under money for a request that was taken back.
- **How it goes wrong:** she paid ₹2,000 online for a ₹1,500 plan and owes ₹1,000 on Starter. The request row says "Sort it under "Paid online, receipt not made"." There the desk reads "Only ₹1,500 is due on this plan, so ₹500 is extra: give it back to them." That card says nothing about Starter, except as a second choice in "Save it to". tasks.md, "Open from build", names two such sentences; this is the third.
- **Repair:** the smallest is to add it to "Open from build" and to "Not in it" in proposal.md. To repair the words, use `opts` that are there already: when another option of `opts` has `unpaidP > 0`, say "Only {due} is due on this plan, so {extra} is extra. They also owe money on another plan: ask them before you give it back." and add its Hinglish. The file is not in the `file_boundary` of docs/changes/R-1203.json, so add it there first.

## SMALL

1. **A plan sold by hand can be called an old plan while the request still waits.** renewPay.ts:122 leaves out only a plan with the request's own id. If the desk sold Monthly by hand with nothing collected, and she paid ₹1,500 online for the request, the row says "Paid ₹1,500 online" and "They still owe ₹1,500 on Monthly (from 17 Oct 2026)." That ₹1,500 is the same money. It is rare: the server closes such a request with the sale, and NeedsYou.tsx reads the list again at once. It stays only when the server did not close it, for example a plan sold up to 1 hour before the request. Repair, if wanted: `?? planClosing(r, mine, today)?.id` before `?? null`, with `createdAt` and `planId` added to the `Pick` and to `request` in oldDuesSaid.test.ts. planRequests.ts does not import renewPay.ts, so there is no import circle.
2. **"This plan is paid in full" without knowing it.** renewPay.ts:149. When the sold plan is not on this device yet (`sold` = null), the price is not known. Example: ₹1,500 paid, the plan costs ₹2,000 with the joining fee: for some seconds the row says "paid in full". The old text had the same fault, so this is no step back. Repair: with old money and `sold` null, say only "Paid online." and change the second row of the new `it.each`.
3. **A payment that the payment company refunded.** The receipts job lists it as refunded and makes no receipt, but the request row still reads "Paid online. This plan is paid in full." while ₹1,500 is unpaid. The old "nothing to collect" was wrong in the same way. Not made by this change; it needs its own tracker row.
4. **"(this does not take it)" is hard to understand.** assistant/ui/Cards.tsx:1002. Better: "(not part of this payment)". Change it in hinglish.ts, oldDuesSaid.test.ts, the spec, the proposal and the AI review file too.
5. **A long plan name with no space can push the amount out on a 360 phone.** ui/forms/SellMembershipSheet.tsx:776: the label now holds a plan name, but its span has `flex: 1` only. Repair: add `minWidth: 0, overflowWrap: 'anywhere'`. The request line and the "Check and save" row: the first has the wrap; the label of the second (ui/forms/MemberSteps.tsx:302) has not.
6. **No browser test opens the assistant's renew card with old money.** Only the unit test holds the row. Add one picture of it at 360 wide, or say in tasks.md 3.3 that nobody has seen it.
7. **tasks.md 3.1** should also name test/crm/oldDuesSaid, test/crm/assistant/screenWords, test/crm/oneRupeeReader and e2e desk-lists-and-amounts: they read Cards.tsx or the assistant's cards.

## Checked by reading, no fault found

- **Roles.** The panel has two roles, owner and staff. Staff already see each member's dues on the Dues tab and "Still due on their other plans" in the renew form (e2e/desk-money-true.spec.mjs:394 holds it). The new line shows one member, never a gym total. The assistant is for owners only.
- **Sums.** `oldDuesOf` uses the same filters as `dueNowForMember` (not cancelled, not booked, cancelled receipts do not count). So the form, the member page and Dues agree. An archived member's dues count in both. PT packs count in both.
- **Old plan states.** Cancelled: 0. Booked: not in the line, until its pay-by day comes. Longer by a pause: still counted. Price 0: nothing unpaid, no line. An unpaid day pass: counted, which is right.
- **The new plan** is left out by `membershipId`, or by the request id before the answer. The assistant leaves out its own sale by `requestId`; that is always a real id on the card, so a plan with no id is never dropped.
- **Receipt of another desk** that is not here yet: the old line stays until the next read, as on Dues.
- **Hinglish.** All 5 new keys match their `t()` text, with the same {values}. The row label goes through `t(row.label)`. The plural guard does not match "{n} other plans".
- **Types.** Imports are all used, and `dueNowForMember` is no longer imported in the form. `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess` are not switched on in these tsconfig files. No type fault seen.
- **Browser tests.** The numbers add up: 2,000 - 1,000 = 1,000; + 800 = 1,800; Dev 3,000 - 2,000 = 1,000. Test ids and the "from 1 Dec 2026" day match the code and the test data. The older specs that expect "nothing to collect" (r950-renewpay-uat, request-done-by-hand, desk-request-parts) use members with no old plan, so they keep their words.

## Not checked

- Nothing was run: no type check, no unit test, no browser test, no picture. "Red before the code" is not proven.
- Live data and the live site.
- Money owed in another branch: the panel holds the records of one branch, so I expect no line for it, but I did not trace it.
- A plan moved from one member to another: I found no such function by name and did not look further.
- The server side of the payments (deploy/panel/pay.js) and of the requests (migration 0182), except through the comments and test copies.
