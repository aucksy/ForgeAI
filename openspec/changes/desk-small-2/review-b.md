# Critic review of lines 9 to 11, 13 to 16, 18 to 20, 36, 37 (goldfish-critic, fresh, extra high), 25 Dec 2026, 01:55 IST

Verdict: repair first. 0 P0, 0 P1, 8 P2, 7 P3. Code read only. "crm/" = apps/dashboard/src/crm/. All 15 are taken; "DO" = the decision of the Admin lead.

1. **P2, line 18. The question does not come for the two most natural ways to give days by hand.** D18 skips all but `isGiftReason` (crm/logic/membership.ts:411). "Freeze – Other: brought Ravi" is saved as "Freeze - brought Ravi" (crm/ui/forms/ExtendMembershipSheet.tsx:34); the assistant saves the owner's own words (crm/assistant/plan.ts:463, execute.ts:209). DO: skip only `Freeze - medical`, `Freeze - travel`, bare `Freeze`, a reason with the "app #" mark, and the two server rewards. All other reasons get the question. State table and two cases in 18.1.
2. **P2, line 18. With two friends the plan's own "No, give 7" hides the question for the other friend; after "Yes" the same days are offered again.** Only the last hand-given days have a date (crm/data/local.ts:1068). DO: when the last line is our own mark, look back for the newest earlier line that qualifies and ask without a date, B11c: "{by} also got {n} extra days by hand. Was that the thank-you for {friend}?", with `on: today`. `enquiries` joins the `Pick` of `friendReward`; skip days that another enquiry's `rewardGiven` names already (same `membershipId`, `on`, `days`). Both states in the table and in 18.1.
3. **P2, line 18. Two open panels can still both give the days; a second friend with the same name gets none, but the sheet says "Free days added".** (crm/data/local.ts:1037-1038; crm/logic/referrals.ts:108-111; crm/ui/screens/Enquiries.tsx:450-453, 1313-1316, 1345.) DO: `friendRewardReason(name, enquiryId)` ends with ` #` + the last 6 characters of the enquiry id; `alreadyRewarded` and a new check in `extendMembership` match that mark. An old mark without `#` counts only when no other joined enquiry has the same name. The mark must not be shown to anybody: find each place that shows the reason (member page, Excel, member app, messages) and say how it is hidden there; the "app #" mark shows the way. Check that the offline copy and the server take it as they are. Tests: two desks, two friends with one name. Update test/crm/referrals.test.ts:113-115; search the e2e friend files.
4. **P2, line 37. The panel holds only the newest 300 shop orders** (supabase/migrations/0002_shop.sql:262-266), so "this year" can be too small in a busy shop; the Expenses page has it too. DO: when `orders.length >= 300` and the oldest order was made after the first asked day: the row "Only the newest 300 shop orders are counted." on the card and under "Collected" on Expenses. Lifting the limit = the database batch (write it in rows.md, second batch).
5. **P2, line 37. An answer given before the orders arrive stays wrong** (crm/assistant/conversation.ts:201-203; ShopProvider.tsx:112-114, 234-236). DO: `useAssistantData` passes `shopOrdersKnown`; false = the row "Shop orders are not loaded yet, so they are not counted." Hinglish; a case in 37.1. Read ShopProvider for the right flag.
6. **P2, lines 15 and 37. In one assistant chat "Collected" means two sums** (answer.ts:558, 582, 700). DO: "Fees collected {when}", "Fees collected {when}, by plan", week row "Fees collected"; Hinglish keys (hinglish.ts:1585, 1589); search answer.test.ts and e2e assistant-uat for the old heads. The Money tile "Collected" (Money.tsx:304) stays, on purpose; say so.
7. **P2, line 20. B16 says something else than the line under it** (DietPlans.tsx:52, 183; WorkoutPlans.tsx:86, 122; WorkoutOfTheDay.tsx:40). DO: B16 goes out; with `plans` only the count sentence. Scenario, 20.1 and the words change.
8. **P2, line 11. "Fully paid" is still said for a member who never bought anything** (MemberDetail.tsx:589-602). DO: "Fully paid" when the member has at least one plan that is not cancelled (and nothing is owed); else B5. Both states in the table and in 11.3.
9. **P3, line 14.** `gstinAtSale` is missing on old records; the receipt then uses the gym's number of today (receiptDoc.ts:151). DO: `gstInMonth(payments, month, gymGstin)` with the same fallback; a test.
10. **P3, lines 14 and 37.** DO: the profit card of the assistant gets the row B7 too, by the same rule for its days.
11. **P3, line 9.** The "no internet" scenario is seen only on the Branches box (CrmApp.tsx:368, 379, 380, 394-396). DO: only there, with a step in 9.4.
12. **P3, line 9.** "Write to MettleUp from Help to turn them back on." (crm/assistant/api.ts:37). DO: the tenth short line, with its key at hinglish.ts:1444.
13. **P3, lines 10 and 16.** DO: "type the full or part amount in" and "App limits:"; count again (about 46,485, must stay under 46,500); change D10, 10.2 and the pattern in 10.1 (d).
14. **P3, lines 11, 14, 18.** Half English, half Hinglish on one card. DO: the rest of the thank-you sheet (Enquiries.tsx:1314-1362), the titles "No dues" and "Nobody owes money", and "Spent more than collected" get Hinglish too.
15. **P3, line 18 and 36.** Days given before 23 Dec 2026 or from an old tab have no `extraDaysAt` (types.ts:235): no question; say it in the table. Allow one hour for a slow clock, as planRequests.ts:238-253. The requirement of line 36 gets the name "The ready message “Couple and family” is not offered".

## Checked and right
14 places of line 9; seven letter counts of the help; all old tests with "Money collected"; India time in line 37; line 36 (assistant, help, address, the count in the test); line 19; line 13.
Not checked: "at the top of the screen" on a phone for the branch switch (B6); if the front desk can open Entry machines; the content of e2e assistant-uat.

## After the repair (25 Dec 2026)

All 15 are worked into design-b.md, tasks-b.md and the spec. Where the code said something else than the finding, or the repair goes further:
- 2: a fixed match on `on` and `days` does not work for a question without a date. An answer "Yes" now takes out one line with the same number of days. The look back also works when a freeze came after the gift.
- 3: "app #" does not show the way to hide a mark: it is visible today on the member page, in the staff box of a receipt and in the Excel file. The new mark is visible by itself in two places only (the staff box, Excel) and is taken out there. The mark alone does not stop "Yes" on one desk and "No, give 7" on the other, so the save also looks at the enquiry's answer, and the first answer stays. An old line without a mark, with two friends of that name, asks instead of giving again.
- 5: the flag is `ordersLoaded`; a gym with no shop server never gets it, so `cloud === null` counts as known.
- 8: "Nothing due now" also stays for a paid plan beside an unpaid cancelled one.
- 9 and 10: one function `gstInDays` for both places.
- 12: the same line stands a second time in deploy/panel/assist.js.
- 13: counted again by script: 46,485.
- 14: the notes on the enquiry row (`rewardNote`) stand in the same sheet, so they get Hinglish too.

The three open checks: on a phone the branch list is in the bar that stays at the top (ui/AppShell.tsx, `CompactHeader`), so B6 is true. The front desk and trainers may open Entry machines (auth/permissions.ts `canOpen`). e2e/assistant-uat.spec.mjs reads none of the changed words.

Added after the review: line 36 uses the functions of the family-discount plan; line 38 is new. No critic has read line 38.
