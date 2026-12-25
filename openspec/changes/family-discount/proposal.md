# F314: a family discount when the front desk sells a plan

## Owner summary

**What you asked (3 Dec 2026):** "for the family discount though let's put that in the backlog to be built later".

**Today.** Ravi trains at the gym. His wife Meena joins. The front desk can type a discount by hand and pick the reason "Friend or family". But the gym cannot fix one number for families, and nobody can see later who the family member was.

**What changes.**
1. **Plans page:** a new box "Family discount". It starts as off. The owner types a percent or a sum in rupees. We never suggest a number.
2. **Selling or renewing a plan, Payment step:** a new link "Family discount (10%)", with the gym's own number. The desk taps it, types a name, and picks the family member. The discount is filled in. The desk can still change it. "Check and save" shows the sum and the name before the sale is saved.
3. **Next renewal:** the link says "Family discount with Ravi again (10%)". One tap. It is never given by itself.
4. **Receipts** stay as today: "Discount" and the sum, never the reason or the other person's name.
5. **The member's page** says who the discount was for and which staff member sold the plan. On Ravi's page the owner reads "Named in 3 family discounts", so one name used for many people stands out.
6. **The ready message to members** "Couple and family" shows only when the family discount is on. It takes the number from Plans.

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | The box on Plans; on the member's page "₹150 discount · Family discount with Ravi" and "Sold by Asha"; on Ravi's page "Named in 1 family discount" | Set it, change it, switch it off |
| Front desk, trainer | The gym's number on Plans (read only); the link when selling | Give it, change the sum, remove it |
| Member | The discount on the receipt, as today. Nothing new in the app | Ask for it at the front desk |

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner changes the family discount | Every open desk | The new number in the link | About 15 seconds, with internet |
| The desk gives the discount | Owner | On the member's page, with the staff member who sold it | About 15 seconds, with internet |

**Message before:** "Join together and save: 10% off each for 2 or more family members, any plan. Till 31 Jan."
**Message after:** "When someone from your family trains here, you get 10% off the price of your gym plan. It is not for the joining fee or personal training. Join or renew at the front desk to get it. Offer till 31 Jan."
The old words promise money off for both people. The first person pays before the second one is on the list, so it is not always true.

**My view:** useful, but not urgent. The desk can do it by hand today. Do one thing now: hide the ready message (see "Found on the way"). Build the rest after the launch work, or when a gym asks.

**Cost.** Rs 0. No database change. No app release. One update of the gym panel, on your yes.

**Questions for you**
1. **Who counts as family?** A: the desk picks any member on the gym's list, with no proof. B: only people with the same last name or the same phone number. **My pick: A.** The gym knows its people. B is wrong too often.
2. **How is the discount set?** A: one number for all gym plans. B: a number for each plan. **My pick: A.** It is easy to say at the desk, and the message can name it.
3. **Who gets the discount?** A: only the person who is buying now. B: the first family member gets money back too. **My pick: A.** No old receipt changes.
4. **Who may give it?** A: the front desk too. B: only the owner. **My pick: A.** You decided on 4 Dec 2026 that the front desk has no discount limit.
5. **The other family member's plan has ended. May the desk still give the discount?** A: yes, and a line warns the desk. B: no. **My pick: A.** A couple often comes back on the same day, after both plans ended.

## Found on the way

**The message "Couple and family" was never hidden.** On 3 Dec 2026 the hiding was written down as agreed (R-859, Q5 = A). The tracker row says "is hidden now". The code still shows it to every gym owner under Messages & offers, Offers (read in the code, not seen on a live screen). An owner who sends it promises a discount that the Sell form does not fill in. Section 0 of tasks.md hides it, as a small change that can land alone before the rest. The words that he wrote that day name the discount, not the hiding; another helper checks the quote before it lands.

## Mentor view

- **Is it the right problem? Partly.** The real pain is not typing a sum. It is that each desk gives a different sum, and that the message promises something. One number in one place fixes both.
- **Do most gyms need it? Not proven.** We have no number from real gyms. Real members came only from 23 Dec 2026. The old row names no gym that asked.
- **Simpler way:** keep "Friend or family" by hand and only hide the message. It costs almost nothing. That is choice C at the end.
- **What not to build:** a family account, one bill for a family, a discount in the app, proof of family, a report of family discounts, a limit for the front desk.
- **Risk:** desks give it to friends. It is the same today with "Friend or family". The member's page shows who it was for and who sold it, and the family member's page shows how often he was named, so the owner can ask.
- **What it pushes aside:** it is the last of the ten rows in his own order (24 Dec 2026). It must not go before launch work.
- **Recommendation:** hide the message now. Build this plan later, with the five picks above.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| Build a family discount later | His words, 3 Dec 2026 | This change |
| Hide "Join together and save" until it is built, then bring it back with the discount from the setting, never typed by hand | R-859 Q5 = A, 3 Dec 2026; tracker row F314 | Section 0 of tasks.md; the requirement about the ready message |
| The front desk has no discount limit; each discount is recorded | R-893, 4 Dec 2026 | Requirement 1 and 3; no server rule changes |
| Every discount has a reason; only the gym sees it; it is not on the receipt | R-893, 4 Dec 2026 | Requirement 5 |
| The joining fee is charged once, on the first plan; only the owner removes it | R-894 | Requirement 3: the family discount never touches it |
| It must show on the receipt | Tracker row F314 | Kept as today: the receipt says "Discount" and the sum |

## What changes

- One setting on the gym's own record; one optional field on a sold plan. Both live inside records that the server already stores as they are.
- The Payment step and "Check and save" of Sell, Renew and Add member; the Plans page; three lines on the member's page; one ready message; one help article.

## Not in it

- Renewals that a member asks for in the app: Approve still sells at the plan price. The message says "at the front desk" for this reason, and the help article tells the desk to sell with Renew instead.
- The AI assistant's own "sell" and "renew" cards: the plan price, as today.
- The words "Family discount" on the receipt. The receipt page that a member opens from a link does not get the reason from the server. Changing that needs a database step, and then two kinds of receipt would differ until it is live.
- PT plans. The link does not show for them.
- Correcting the family member after the sale is saved.
- A family member at another branch: the list holds only this branch. The desk uses "Give a discount" with "Friend or family".
- Nothing is removed for the desk: "Friend or family" stays.

## If he picks another choice

The picks in F314-note.md are all A, and this plan follows them.

| Choice | What changes in this plan |
| --- | --- |
| 1B same name or number | Only `familyCandidates` changes (task 1.2): it lists people with the same last word of the name or the same phone. The search box goes. Not advised |
| 2B a number for each plan | The setting moves to the form of each plan (Plans.tsx, `PlanSheet`, `planEditPatch`). The box on Plans goes. The ready message stays hidden, because no single number is true. About 3 more tasks, still no database change |
| 3B the first person gets money back | A new change of its own: money back needs a record, a receipt and a report. This plan ships first, unchanged |
| 4B only the owner | The link shows only to the owner (one condition). The desk can still type any discount by hand, so it stops nobody. A real limit needs a database change and takes back his decision of 4 Dec 2026 |
| 5B a running plan is needed | `familyCandidates` leaves out people with no plan now; the warning line goes |
| C do not build it | Only section 0 of tasks.md. Tracker row F314 closes |

## Capabilities

- family-discount (new): how a gym sets one family discount, how the desk gives it, and who sees it.

## Impact

apps/dashboard: logic (new familyDiscount.ts, selling.ts, messageTemplates.ts, whatsNew.ts), data (adapter.ts, cloud.ts, local.ts), types.ts, ui (new FamilyDiscountCard.tsx, new FamilyPick.tsx, SellMembershipSheet.tsx, MemberFormSheet.tsx, Plans.tsx, MemberDetail.tsx), shop/MessagesSection.tsx, lang/hinglish.ts. deploy/panel: helpArticles.js and its test. docs/system-map. No supabase, no apps/mobile, no HQ.

## Gate

- Lane: Full (money)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: new work (tracker row F314)
- Critic review: first read NOT READY (review.md, 15 finds), all repaired on paper, 25 Dec 2026
- Words: read by a fresh reader with the member-words skill, 25 Dec 2026 (Google AI has no credit); 12 lines changed
- Preview: no: it changes the gym panel, not the Android app
- Design board: waiting (real cloud pictures of the two new pieces, task 3.2)
- Pictures only: "5A" (24 Dec 2026 09:19). Built on a branch for pictures; it does not go to main before his own yes
- Owner yes: waiting for his yes
- Owner yes for section 0 (hide the message): see D:/Brain/Handoffs/2026-12-23-new-setup/private-plans/desk-small-2 line 36 (the quote is being checked)
- Panel deploy yes: waiting for his yes
