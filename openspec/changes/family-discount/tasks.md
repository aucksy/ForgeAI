# Tasks: a family discount when the front desk sells a plan

Read proposal.md, design.md and specs/family-discount/spec.md first. "D1" is a decision in design.md. Copy each word of the part "Words" letter by letter. This plan holds the five picks A; when the owner's yes names another pick, stop: the planning chat changes the plan first.
Start from origin/main in a fresh worktree. Nothing heavy on the laptop: tests and builds run in GitHub Actions, at most one small test file runs here. Made-up people only. All paths are in apps/dashboard unless another folder is named; `src/crm/` is written in full. MemberFormSheet.tsx holds NUL characters: a search skips it, so open it.

## 0. Hide the false ready message (lands alone)

BUILT IN desk-small-2 line 36; skip this section when it is on main.
A change of its own (`hide-family-message`, lane Standard); it needs nothing from sections 1 to 5. Owner yes: see D:/Brain/Handoffs/2026-12-23-new-setup/private-plans/desk-small-2 line 36. Another helper checks that quote; no push to land/ before the result is in the Gate.
desk-small-2 (D36, tasks 36.1 to 36.4) plans the same hiding in another way. Only one of the two is built. If origin/main hides the message already, skip this section; D8 says what to do then.

- [ ] 0.1 Test first, test/crm/messageTemplates.test.ts, a new `it('the message "Couple and family" is hidden until a sale can give the discount')`: `readyTemplates('offers', false)` has 5 and no id 'family'; `readyTemplates('offers', true)` has 6; `readyTemplates` with false gives the same as `templatesIn` for 'news', 'events' and 'personal'; `readyTemplateById('family', false)` is null, with true it is the message; `readyTemplateById('birthday', false)` and `readyTemplateById('festival-offer', false)` are found; null, undefined and 'nothing' give null. Line 81 (`templatesIn('offers')` has 6) stays. Proof: red before 0.2, green after.
- [ ] 0.2 src/crm/logic/messageTemplates.ts, after `templatesIn`, two pure functions; no word of a message changes:
  `readyTemplates(group: TemplateGroup, family: boolean): Template[]` = `templatesIn(group).filter((t) => family || t.id !== 'family')`;
  `readyTemplateById(id: string | null | undefined, family: boolean): Template | null` = null for 'family' when `family` is false, else `templateById(id)`.
  src/crm/shop/MessagesSection.tsx: `opening = readyTemplateById(startWith, false)`; the buttons come from `readyTemplates(group, false)`; the import `templatesIn` goes. Proof: 0.1.
- [ ] 0.3 e2e/messages.spec.mjs, a new test 'the message "Couple and family" is not offered', at 360 px: Messages & offers, "Offers": the group "Ready messages" has 5 buttons and no "Couple and family"; `#/messages/family` opens the page on "Gym news" with no message picked and no box "Title". Still works, in the same test: "Festival offer" opens with its boxes; "Write my own" sends in the app; a timed message with the title "Couple and family offer" (in the fake server's list) still shows "Goes out" and can be cancelled. The other tests of this file do not change. Proof: the CI run id and one picture of "Offers", read.
- [ ] 0.4 Help: no article names this message (all 88 read, 25 Dec 2026), so no help file changes. What's new: no line, because the hidden message promised something false. docs/OWNER-INBOX.md row F314: "hidden now" gets the day of the deploy. Proof: the diff.

## 1. Rules (tests first)

- [x] 1.1 Test first: new test/crm/familyDiscount.test.ts, with the helpers of test/crm/fixtures.ts. Cases: `familyDiscountOf` (off, 1, 10, 100, 0, 101, 7.5, text; ₹1, ₹200, ₹10,00,000, more, with paise); `checkFamilyDiscount` for each unit with the exact words; `familyRateWords`; `familyBox`; `familySlots`; `familyFit` (10% of ₹1,500 ok; 1% of ₹99 and any percent of ₹0 zero; ₹500 on ₹100 above; ₹100 on ₹100 ok); `plansBelow` (a PT plan, a plan not for sale and a ₹0 plan do not count); `familyCandidates` (buyer, archived, pass member, 1 letter, name, last digits of a phone, 6 hits give 5, people with a plan first); `familyStatus`; `familyAgain` (both directions; the holder's newest gym plan has no family discount; a newer PT plan does not count; cancelled; ended; booked; archived; the newest of two; a new person with id null); `familyNamedCount` (0, 1, 3, cancelled does not count). Proof: red before 1.2, green after. (written, not run yet)
- [x] 1.2 New src/crm/logic/familyDiscount.ts with the functions of D1, D3, D4 and D7. src/crm/logic/selling.ts: `export const FAMILY_REASON = 'Family discount'`; `DISCOUNT_REASONS` does not change. Proof: 1.1; test/crm/selling.test.ts, not changed. (written, not run yet)
- [x] 1.3 src/crm/types.ts and src/crm/data/adapter.ts: the two optional fields (D1, D2). src/crm/data/local.ts `sellMembership`: D2. src/crm/data/cloud.ts: the five places of D1. Tests added first. test/crm/local.test.ts: a sale with `familyWith` and a discount keeps it; without a discount, or with the buyer's own id, it does not; the same `requestId` with the same person gives the saved plan back; with another person it throws `alreadySavedWords`; `updateGym({ familyDiscount })` is still there after `load()`. test/crm/cloud.test.ts: the setting goes to the server and back, "Off" removes the key, and saving it keeps `joinTrialDays` and an unknown key. test/crm/offlineDesk.test.ts: a sale without internet keeps `familyWith` when it is sent. Proof: the three files. (written, not run yet)
- [x] 1.4 src/crm/logic/messageTemplates.ts: the new words and the optional "Till" of the id 'family' (D8, Words). Test first in test/crm/messageTemplates.test.ts: the family words with a percent, with rupees, with and without "Till", in English, Hindi and both; at most 300 letters each; `missingSlots` is empty without "Till". Proof: that file. (written, not run yet)

## 2. Screens

- [x] 2.1 New src/crm/ui/FamilyDiscountCard.tsx, drawn in src/crm/ui/screens/Plans.tsx (D6). Proof: 3.1. (built, not run)
- [x] 2.2 New src/crm/ui/forms/FamilyPick.tsx (`FamilyPick`, `FamilyCheckRow`). src/crm/ui/forms/SellMembershipSheet.tsx: `useSale`, `SalePaymentFields` and "Check and save". src/crm/ui/forms/MemberFormSheet.tsx: one line, `{withSale && <FamilyCheckRow sale={sale} onChange={() => go('payment')} />}` after the row "Payment" of "Check and save" (D5). Proof: 3.1; test/crm/r978Parity.test.ts, test/crm/r978OneForm.test.ts and test/crm/r1097AddMemberPlan.test.ts, not changed. (built, not run)
- [x] 2.3 src/crm/ui/screens/MemberDetail.tsx: `MembershipRow` and the card "Memberships" (D7). Receipt.tsx and receiptDoc.ts are not edited. Proof: 3.1; test/crm/f455ReceiptPlan.test.ts, not changed. (built, not run)
- [x] 2.4 src/crm/shop/MessagesSection.tsx (D8). In e2e/messages.spec.mjs the test of 0.3 stays as it is: its gym has no family discount. Proof: 3.1 and that file. (built, not run)
- [x] 2.5 src/crm/lang/hinglish.ts: each line of "Words" that has a Hinglish text, as a new group at the end of the sale words. Proof: test/crm/hinglish.test.ts. (built, not run)

## 3. Tests on the screen and pictures

- [ ] 3.1 New e2e/family-discount.spec.mjs, with the helpers of e2e/support.mjs (`gymWithMonthlyPlan`, `addMember`, `sellTo`, `openSaleBox`, `sellSave`, `sheet`, `tile`, `expectFitsPhone`), at 360 px and at 1280 px, one test for each line:
  a. Plans: set 10%; the wrong numbers; the front desk's view; ₹500 with a ₹100 plan on sale shows the amber line; from 10% to Off shows the line about timed messages.
  b. Add Ravi with a plan, then Meena with the family discount (₹1,500 plan, ₹500 fee): discount ₹150, total ₹1,850, the row on "Check and save"; pay ₹1,000, ₹850 due; her page with "Sold by"; his page with "Named in 1 family discount" for the owner and without it for the front desk.
  c. Her receipt: "Family" and "Ravi" are not inside `.print-sheet` and not in the WhatsApp text. The staff box under it (`r995-staff-reason`) says "Family discount".
  d. Renew Meena in one tap; renew Ravi, who is offered Meena; after a renewal without the discount the link names nobody.
  e. Change person; remove; another plan; a PT plan; nobody found; a member whose plan ended.
  f. The box emptied: Ravi stays, no discount and no name is saved; ₹300 typed again is with Ravi; after "Remove", ₹300 needs a reason; the box emptied and then another plan: it stays empty.
  g. ₹500 off on a ₹100 plan with a ₹500 fee: no link, the line, "Total to pay" ₹600 and the UPI QR for ₹600; the same when Ravi is picked first and this plan after. 1% of a ₹99 plan: no link and no line.
  h. A discount by hand of ₹300 with "Festival offer" and "Received now" typed by UPI and ticked, then the link: ₹150, "Received now" empty, no tick.
  i. Add member: Ravi is picked as family, then the number is changed to Ravi's own and the desk says "same person": no family member and no discount.
  j. A request that pays at the desk has the link; a request paid online has no Payment step and no link.
  k. No internet, then internet again: one sale, with its family member.
  l. The setting off: no link and no message. With 10%: the message says 10%. With the send sheet open, the setting goes off on another device: the sheet closes, nothing is picked; the same with 10% to 15%: the sheet closes, the words say 15%; `#/messages/family` with the setting off.
  Proof: the CI run id of `gh workflow run ci.yml` on lab/f314-design.
- [ ] 3.2 Pictures from the same run, real build, at 360 px and 1280 px: Plans with Off, 10%, a wrong number, the two amber lines, as the front desk; the Payment step with the link, the search with three hits, nobody found, the picked block, the picked block with an empty box, "no plan now", the discount above the price, the "again" link; "Check and save"; Meena's page; Ravi's page; the message with and without a last day. Read each picture and check each number against its label. Fresh-eyes review (fresh-eyes-screens), every real find fixed, at most 2 rounds. Then the pictures go to the main chat for the owner's look. Stop here until his yes is in the Gate of proposal.md.
- [ ] 3.3 Regression, in the same CI run: each test in the column "Test or flow" of the impact map, not changed. Proof: the run id.

## 4. Words, help and records

- [x] 4.1 src/crm/logic/whatsNew.ts: the entry `pending-family-discount`, first in `ADMIN_NEWS_PENDING`, with the two lines of the design. test/crm/whatsNew.test.ts: the same id, first in the list of waiting ids. It moves to `ADMIN_NEWS` in the commit of the deploy. Proof: that file. (built, not run)
- [x] 4.2 deploy/panel/helpArticles.js: the new article of the design, after `plans-and-prices`. deploy/panel/helpArticles.test.mjs: `MAX_TOTAL_CHARS` goes up by 700 from what origin/main has, with a comment that names this change.  (27 Dec: two very short articles became one, because the library holds 90 at most.) Proof: that test and deploy/hq/english.test.mjs.
- [x] 4.3 docs/system-map: the rows F-panel-707, F-panel-1112, F-panel-406, F-panel-1110, F-panel-726 and F-panel-808 say how it works now, and the two new screen files and logic/familyDiscount.ts join the map. docs/OWNER-INBOX.md row F314. Proof: the diff.

## 5. Going live

- [ ] 5.1 Push to land/family-discount and read the CI result. Proof: the run id.
- [x] 5.2 A fresh code review of the sums (read only): no wrong total or QR sum, no discount off the joining fee, no name on a receipt, no name saved without a discount. Proof: its report in review.md.
- [ ] 5.3 One yes line for the panel deploy in READY-FOR-MY-YES.md: "Put the family discount live in the gym panel. It is off for each gym until the owner sets a number. No price changes by itself." After his yes: deploy.
- [ ] 5.4 Live proof on Crispy Curves with made-up test members, with date and time: a front desk sign-in sells with the family discount, and the server takes it (this proves that no database change is needed); the owner sees the name and who sold it; the receipt link has no "Family" and no name. Then the setting goes back to what it was.
- [ ] 5.5 A fresh agent runs openspec-verify-change and writes verify.md, one row for each scenario. Proof: verify.md.

## Open from build

- 1.2: when the person named on the buyer's plan has left, may another person who named the buyer be offered? Answer: yes; `familyAgain` goes through one list, the person named first, then the others, and offers the first who has a plan (D4, last sentence).
- 1.2: a discount in rupees and a plan of ₹0? Answer: `familyFit` gives 'above', as D1 defines it; there is no link, but D5 shows the "too high" line.
- 1.3: test/crm/cloud.test.ts compares the whole gym record of the copy on this device. Answer: that line now has `familyDiscount: null` too, as `joinTrialDays` has.
- 1.4: a test of today in test/crm/messageTemplates.test.ts named the old family words. Answer: it now has the new words.
- 1.2: test/crm/hinglish.test.ts wants a Hinglish line for the two wrong-number lines of `checkFamilyDiscount`. Answer: they come with task 2.5; that test is red until then.
- 2.2: the link stands in the row of links, the search and the picked block stand under it; which part draws the link? Answer: FamilyPick.tsx has a third small part, `FamilyLink`, for that row; "search open" is kept in `SalePaymentFields`, so leaving the step closes the search.
- 2.2: where does the picked block stand, "under the row of links" or "in place of the reason chips"? Answer: under the row of links (above the discount box); the reason chips are not drawn.
- 2.2: the picked person is removed from the gym's records while the sale is open? Answer: the page says "Family discount" with no name.
- 2.1: a save that fails? Answer: its reason stands in the red box above the button, and the button is free again.
