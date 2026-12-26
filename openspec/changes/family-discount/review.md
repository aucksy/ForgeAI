# Critic review (goldfish-critic, fresh, extra high), 25 Dec 2026, 01:40 IST

Verdict: NOT READY. 0 P0, 4 P1, 4 P2, 7 P3. Read in the code of D:/Apps/ForgeAI/wt-admin-mail; nothing was run. Paths are under apps/dashboard/src/crm.
Decision of the Admin lead: all 15 are taken, by the repairs below. Finding 4 becomes task 0, a small change that can land alone.

## P1
1. **The owner cannot see who gave the discount, but the plan says so** (proposal.md:25 and :52, design.md:167). `MembershipRow` (ui/screens/MemberDetail.tsx:1366-1493) never shows the seller; `soldByName` is only written (SellMembershipSheet.tsx:261); the Excel "Sold by" is an id (logic/gymExport.ts:79). One Ravi can be named for 30 strangers. REPAIR: D7: "Sold by {name}" on a plan row that has a discount, both languages; on the named person's page a line for the owner "Named in {n} family discounts"; a scenario and a picture for both.
2. **A rupee discount above the plan price shows a wrong total and seems to take off the joining fee.** ₹500 off a ₹100 plan with a ₹500 fee: "Total to pay ₹100", and the UPI QR gets ₹100; with no fee the total is −₹400 (SellMembershipSheet.tsx:176-185, QR :700; the error comes only after "Next", :210-238). REPAIR: D5: do not fill the box; in place of the link: "The family discount of {rate} is more than this plan's price. Tap “Give a discount” to type a lower sum." The same in `setPlanId`. D6: a warning on save when a gym plan on sale costs less than the sum. Rewrite spec.md:102; test the total and the QR sum.
3. **Emptying the discount box does not take the family member away** (design.md:61, :66, :68). Then ₹300 for a festival is saved as "Family discount with Ravi"; or another plan brings the 10% back by itself; or "Change price" makes the reason family again. REPAIR: `familyOn = familyWith !== null`, so the picked block stays with an empty box; reason and person are saved only when the discount is above 0; only "Remove family discount" or a PT plan clears the person; refill on a plan change only when the box was not empty. Three scenarios.
4. **The false ready message is live now, and the plan cannot hide it alone** (messageTemplates.ts:297-311, MessagesSection.tsx:370; proposal.md:44). Task 2.4 needs 1.2 and 1.3. After "Way back" the old message returns. REPAIR: task 0, its own small change: `readyTemplates(group, false)`, filter `startWith`, no word changes, one test. "Way back" then goes to that version.

## P2
5. **The setting goes off during a WhatsApp send: the next members get a message with only the gym's name** (MessagesSection.tsx:655, live text :171, :182, :229; SendQueueSheet.tsx:54). Also: /messages/family opens the hidden message (:122-124); hand-changed words keep the old percent (:171); timed messages go out with the old number. REPAIR (D8): work it out on every draw: 'family' is not picked while the rate is null, also at opening; when the rate changes or goes off, close the send sheet, clear the hand-changed words and the confirm step; on Plans after Off or a new number: "Messages already timed still show the old discount. Cancel them in Messages & offers."
6. **A wrong family member cannot be seen before saving or corrected after.** "Check and save" shows no discount and no name (SellMembershipSheet.tsx:1009-1015, MemberFormSheet.tsx:1040-1045); the server refuses a desk change of a saved sale (0126_fee_due_day.sql:74). REPAIR: a Check row "Discount: ₹150 · Family discount with {name}" in both sheets (MemberFormSheet.tsx joins the file list, task 2.2 changes); the no-correction case goes to Known limits.
7. **"Again" names a former partner for ever** (D4, design.md:55). REPAIR: offer a name only when that person's newest uncancelled gym plan had the family discount. Scenario "the previous renewal had no family discount".
8. **Requests from the app are wrongly "do not apply", and spec.md:122-124 is false**: a request paid online skips Payment (MemberFormSheet.tsx:260); a member who read the offer and renews in the app is approved at the full price with no hint. REPAIR: that scenario is only for requests that pay at the desk; add "a request paid online: no link, price as paid"; help text: "Approve uses the plan price. For a family discount, sell with Renew instead."

## P3
9. A discount that rounds down to ₹0 (1% of ₹99, a ₹0 plan): hide the link (selling.ts:218-220).
10. The link silently replaces a hand discount and its reason; "Received now" typed before stays too high. Say that picking or removing clears "Received now" and the UPI tick, as `setPlanId` does; add a scenario.
11. In Add member a buyer can be his own family ("same person"). Clear `familyWith` when it equals `memberId`; a test.
12. After a lost answer a second press compares only plan, price and money (data/local.ts:441-448). Add `familyWith`.
13. The receipt test of task 3.1 would go red without a bug: the staff box on that page shows the reason (Receipt.tsx:141-144; r893-uat.spec.mjs:151). Look for "Family" and "Ravi" only inside the receipt paper.
14. "Offer till 31 Jan" ends nothing. Known limits, and a line beside "Till": "Switch the discount off on Plans after this day."
15. The optional box needs the label "Till (optional)" (messageTemplates.ts:179-180).

## Checked and right
The five places in cloud.ts; the server takes a sale with an unknown field; only the owner saves the gym record; Add member passes `familyWith` on; the discount is from the plan price, rounded down (₹150 and ₹1,850 are right); archived people are left out; the Excel shows no other person's name; no migration sends the reason to a member; the new message fits in 300 letters in "Both".
Not checked: the 15-second refresh, the inside of CollectOnline, the Hinglish lines that exist, the length limits of the help article.

## After the repair (25 Dec 2026)
All 15 repairs are in the four files. Checked in the code of D:/Apps/ForgeAI/wt-admin-mail while writing:
- **Finding 4, the yes.** desk-small-2 has no quote that names the hiding: its proposal and D36 ("line 36" = item 36) say that his words name the discount only, "say it to him once more by name". So the yes is not proven yet.
- **Finding 4, done twice.** desk-small-2 D36 plans the same hiding in another way (`hidden: true`, `templatesIn` gives 5). Only one may be built. Section 0 and D8 say what to do in each case.
- **Finding 8 and the help.** The planned additions do not fit: `renew-or-take-payment` has 117 of 120 words, `plans-and-prices` 105, and all articles together 46,478 of 46,500 letters. The plan now has one new article and a higher total limit.
- **Finding 10.** `setPlanId` clears "Received now" but not the UPI tick itself (`upiSeenP` stays). The plan clears both.
- **Finding 1.** A sale by the owner keeps no seller name (`takerOf` gives null, and the server writes a name only for a staff sign-in), so "Sold by" shows only for staff.
- **Finding 2, words.** "Tap “Give a discount”" is not true when the box is open already. The line now says "You can type a lower discount yourself."
- **Finding 5, words.** "Messages already timed" is not true when there are none. The line now starts with "If".
- **Finding 7.** "That person's newest plan" is read as the newest gym plan of the one who got the discount, in both directions.
- **New: live today, without this plan.** A discount typed by hand above the plan price shows the same wrong total and QR until "Next" (finding 2). This plan does not fix it; it needs its own tracker row.
- **New.** test/crm/whatsNew.test.ts lists the waiting news ids, so task 4.1 edits it too.

## Correction in the build (25 Dec 2026)

Finding 1 said that a sale by the owner keeps no seller name. The code says otherwise: `takerOf` (auth/permissions.ts:96) gives the name of each signed-in person, also of the owner. D7 and the spec now say: the line stands when a name is saved.

## Picture review (26 Dec 2026, run 51825595772; skills impeccable and ui-ux-pro-max, then a fresh screen reader)

Repaired:
- P1 The message said "off any gym plan", but the desk does not take it off a PT plan or the joining fee. The message and the front desk's line on Plans now say so.
- P2 While the search is open, the full-price buttons stand under it: a line says "No discount is added yet. Tap the person to add it."
- P2 Two people with one name: the picked person's phone number stands under the name on the Payment step.
- P2 "You can still give the discount" stood there when it was given already. The line now says how to take it off, and only when a discount is in the box.
- P2 100 typed for 10: the owner sees "Monthly: ₹1,500 becomes ₹0." before he saves.
- P2 "Saved" covered the line about a plan that costs less: that line now stands above the button, before the save.

Not changed, with the reason:
- The box with the number stays open to edit, with no way back to the gym's number: a tap on "Remove family discount" and the link again gives it.
- "Named in 1 family discount" has no names: the other person's page has them.
- "Plans" and "Messages & offers" in two lines are not links, and the line about a message set for later shows without a look for one: P3, for later.
- The row "Discount" of the total keeps its old word; "= ₹150" stands under the box.

Length: English and Hindi together may have 300 letters, so the message is short: 289 with ₹1,500, 297 with ₹10,00,000 (the first longer words failed the length test in run 51830648257).

## Fresh code review of the sums (27 Dec 2026, read only, commit a60c2ddc7)

A fresh reader read the code against the plan. No serious fault: the discount comes off the plan price only, the joining fee and the receipt are untouched, no name is saved without a discount, no sale is saved twice, and only the owner sets the number. Five small faults, all repaired with a test in family-discount.spec.mjs:

1. After a plan that is too cheap, the box stayed empty also on a plan that fits. REPAIRED: the panel remembers that it emptied the box itself, and fills it again (g).
2. With a person picked, "nobody found" named the button "Give a discount", which is not on the page then. REPAIRED: its own line (e).
3. With a person picked, the owner's "Change price" asked for a reason that has no place there. REPAIRED: its own line (h).
4. A sum that rounds down to ₹0 said that the box is empty. REPAIRED: its own line (g).
5. One tap on the link counted as typing when the form was closed. REPAIRED (h).

Kept on purpose: when the owner changes the number while a sale is open, that sale keeps its sum (design.md, "Edge cases"), and the desk sees the sum on the bill before it saves.
