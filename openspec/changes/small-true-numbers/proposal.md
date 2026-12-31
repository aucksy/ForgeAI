# The same number on every page (change id: small-true-numbers, card R-1390)

Read in the code of 27 Dec 2026 (258cc51b2). Nothing live was read. Source: audit rows A-43, A-10, D-52, A-29, A-59 (C-30) and C-44. Of their 40 finds, 22 are repaired already, 11 are repaired here, and 7 stay on a later list with a reason (below).

## Mentor view

- **Right problem: yes.** An owner believes a panel only when two pages give the same number. "18 people ended" on Today and "13 people" in the message to them makes the owner count by hand.
- **Simpler way:** change only the words. Not enough: the numbers and the message groups really differ.
- **What not to build:** a new report, an undo for each step of an order, or a history of each cancelled receipt.
- **My recommendation:** one rule for "ended recently", one line for money that is written off, and small true words. Only the owner can undo a hand-over, because it takes money out of the takings.

## Owner summary

1. **"Ended recently" is 45 days on every page**: Today, Messages, All branches and the AI assistant. Today some say 30 and some 45. (Your answer of 2 December.)
2. **A cancelled plan with money owed shows it.** "Fees due" says "₹2,000 written off (plan cancelled)", and the line of the days before stays as it was. This works for plans that are cancelled after this panel is live.
3. **A one-week plan that starts tomorrow** counts as "ends in 7 days" on every page.
4. **Shop: "Collected" by mistake.** The owner has 7 days to put the order back to "Ready". The page asks first. The money then no longer counts as taken. The front desk cannot do this.
5. **Workout offer.** When the desk takes a check-in back, that day no longer counts for the free days.
6. **AI assistant.** "Who came today" lists each person once. A question about days that have not come says so; it no longer shows 0.
7. **True words.** An owner who signed in the old way no longer reads "Your gym has one branch". The front desk no longer reads "download your data". When you type an amount for MettleUp that is not the price, the page shows the price.
8. **HQ (only you).** The member count leaves out archived members. The filter says "Trial or plan ended, not paid".

**Cost.** Rs 0. One database step (0224), one panel deploy and one HQ deploy, each on your yes. No app release.

**Questions for you:** none.

Who sees what, and the other side: design.md.

## Root cause

- **What was missed:** each page counted in its own way, and a step that a person takes back was not looked at.
- **First stage that could have caught it:** the plan, question "which other pages show this number, and what happens when the step is taken back?".
- **Type:** SAME-NUMBER-TWO-RULES and STATE-NOT-COVERED. Both are in the gap register.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-852 Q1 (Aakash, 2 Dec 2026, "yes, all your picks"): 45 days everywhere | Today, Messages, All branches, assistant | Built here |
| R-852 Q4: "Rs X written off (plan cancelled)" | Fees due | Built here |
| R-852 Q5: a short plan that starts later and ends inside 7 days counts | endingSoon | Built here |
| R-1186: a booked renewal is not ending | endingSoon, renewalsDue | Kept |
| 0002: collected and cancelled are final for the desk | owner_set_order_status | Kept for the desk; the owner gets one step back for 7 days |
| 0041: a cancelled receipt changes only its mark and its reason | the server | Kept: a cancelled receipt gets no new field |
| 0025: the server counts a day only with a check-in in the register | member_offer_days, the new trigger | Kept, and now also when the check-in goes |
| 0205: a pop-up each time an order gets ready | _push_note_order | Kept, but not for an order that comes back from Collected |
| R-1381: "must go back" for a payment after the hand-over | orderMoney | Kept: no "Mark as not collected" while it stands |
| F221: days by location wait for a tap | _offer_give | Kept |
| R-1113: online payment on the join page is off | JOIN_PAY | Kept; the words follow the switch |

## Not in it, with the reason

- A confirmed payment to MettleUp that HQ takes back: it changes what a gym paid, so it needs Aakash. No gym pays in the panel today.
- A refund at the payment company after the receipt is saved: on the list "before PAY_LIVE".
- Refund words on the "Pay online" card for MettleUp: that card is off.
- "They paid on your join page" for a person marked as lost: before JOIN_PAY.
- The desk's Plus lock card, and a request that a member takes back while MettleUp has paused the gym: Plus is off, and no gym is paused.
- The AI cost of a day with two AI companies: the page says "about", and the second one is only the backup.
- The line of the past days after a cancelled RECEIPT: the server keeps no day of the cancel.

## Capabilities

### New Capabilities
- `true-numbers`: which rule each count of the panel and of HQ uses, and what a step back does to it.

## Impact

apps/dashboard/src/crm/logic/{audience,membership,homeTiles,whatsapp,ownerNumbers,gymState,weekSummary}.ts; apps/dashboard/src/crm/assistant/{answer,suggestions}.ts; apps/dashboard/src/crm/branches/{AllBranches.tsx,logic.ts}; apps/dashboard/src/crm/data/local.ts; apps/dashboard/src/crm/types.ts; apps/dashboard/src/crm/ui/{OwnerNumbers.tsx,WhatsAppSheet.tsx,screens/PayMettleUp.tsx,screens/Today.tsx}; apps/dashboard/src/crm/shop/{logic.ts,ShopProvider.tsx,ShopScreen.tsx,InviteScreen.tsx,JoinCode.tsx}; apps/dashboard/src/crm/auth/signin.ts; apps/dashboard/src/crm/logic/whatsNew.ts; apps/dashboard/src/crm/lang/hinglish.ts; deploy/panel/{assistCatalogue,pageChat,helpArticles}.js; apps/hq/public/{app,logic}.js; supabase/migrations/0224_small_true_numbers.sql.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel and HQ, not the Android app
- Critic review: done 27 Dec 2026, 14 points, all answered in review.md (12 changed the plan and the code, 2 are words)
- No new design: one line under a number that exists, and one quiet button with a question on a card that exists
- Needs his own yes later: database step 0224, the panel deploy and the HQ deploy
