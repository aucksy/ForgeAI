# A normal day at the desk: eight small faults (change id: desk-day-fixes)

Read against the folder wt-admin-callme, commit 1b99ba007, and again at 5c7934d48 (24 Dec 2026). Nothing here was run; every fault is read in the code.

## Owner summary

**Built in this change: items 1, 3, 5, 6, 7 and 8 (design D1, D2, D4, D6, D7, D8, D9).** Items 2 and 4 (the question before a form closes, D3; the price of a switched-off plan, D5) are NOT built: each waits for the owner's answer of 24 Dec 2026 and then gets a change of its own.

**What goes wrong today.**
1. A gym brings in its Excel list. A plan is called "Gold 1500 Monthly". The panel makes a plan of 500 months, and a member without an end date in the sheet never ends. "3 days a week monthly" becomes a plan of 3 days, and the member shows as ended.
2. The desk types a new member or a payment. A tap on the cross, on Cancel, or on the Escape key closes the form, and all typed words are gone. Nobody asks first.
3. The fees reminder on WhatsApp says "pay at the front desk or on UPI", also when the gym has no UPI ID.
4. The gym switches off an old plan. The "Plan ending" message still gives its price and a pay link for a plan that the desk cannot sell.
5. An archived member comes back and pays. The desk taps Renew. The money is saved, but the member stays out of the Members list and out of the ending-soon numbers.
6. The desk calls an enquiry. The person stays on "Follow up today" and in the bell until somebody remembers to move the date.
7. "Sign out?" says that you need a new code to come back, also when you have a PIN. A person with no PIN is not told to set one first.
8. The desk pastes "098765 43210" in the search box, and the panel finds nobody.

**What changes for you.**
1. The panel reads the right length. Before you add the list, it shows each new plan with its length: "Gold 1500 Monthly: 1 month". With several branches, it names the branch.
2. The form asks one question before it closes, and only when somebody typed something. There is one more case: a save got no answer and can still go through. Then the question says so, so that nobody sells the same plan twice. The buttons are "Close form" and "Keep typing".
3. The reminder names UPI only when your gym has a UPI ID.
4. For a plan that is switched off, the message gives no price and no pay link. It still says "Renew at the desk".
5. A member who buys a plan comes back to the Members list by himself. The form says so before you save. When the internet is off, the form does not say it, and after the sale a line on the member's page says that you must tap "Restore member" later. The line goes when you do it. A member whom you archived on purpose never gets this line.
6. After a tap on Call or WhatsApp, the page asks for the next day to call. One tap saves it.
7. The words say PIN when you have a PIN. With no PIN, they tell you to set one first, and how to come back without one. An owner who is alone also reads the MettleUp email address.
8. The search finds the member with 0, +91 or 0091 in front of the number, on every page that searches people by number.

**You will notice:** plans that an earlier import made with a wrong length stay as they are. Change them on the Plans page.

**Cost.** Rs 0. No database change, no app release, no new screen. One panel deploy, on your yes.

**Questions for you (my pick first):**
- **The question before a form closes.** When the desk typed something in a form and taps the cross, the panel can ask "Close this form? What you typed and did not save will be lost." A: ask, only when something was typed (one more tap, no lost work). B: close at once, as today. My pick: A.
- **The price in the "Plan ending" message.** When the gym has switched off the member's plan, the message can leave out the price and the pay link. A: leave both out, and the member asks at the desk. B: keep the old price, as today, and the desk gives money back when it is wrong. My pick: A.

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | True plan lengths before an import; the question before a form closes; true words at sign-out | Import, sell, collect, call, search |
| Front desk | The same, without plans and money in an import (as today) | Add members, renew, collect, call, search |
| Trainer | The new words at sign-out | As today |
| Member | True words in the WhatsApp message that the desk sends | Pay at the desk, or by UPI when the gym has a UPI ID |
| HQ | Nothing | Nothing |

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| An archived member buys a plan | Every desk of the gym | He is in Members, in the counts and in the ending-soon lists | This device at once; other devices at their next refresh, as every save today |
| A follow-up date moves | Every desk of the gym | The person leaves "Follow up today"; the bell alert is handled | This device at once; the bell after its next reading, as today |
| The desk sends a reminder | Member | The WhatsApp message itself | When the desk taps Send in WhatsApp |

## Mentor view

- **Right problem: yes.** Items 2, 3, 6 and 8 can meet a desk each day. Item 1 meets a new gym on its first day, and the wrong length stays in the plan for each later sale.
- **Simpler where possible:** the question of item 2 stands inside the form, in place of its buttons. No draft is stored: a stored draft on a shared computer would keep a member's number behind.
- **Item 6, simpler:** no "I called" button and no call history. The "Call again" box that exists today opens by itself.
- **Item 4, simpler than the plan of 3 Dec (R-859):** that plan names another plan of the same length. Two plans of one month can have two prices, so the panel would guess. No price is safer.
- **What not to build now:** the automatic reminder count on Today, the "already messaged" sign, quick buttons shared by all desks, and "Please pay" that goes away. They need more thought or a database step. See LIST.md.
- **Risk:** the question of item 2 can annoy. So it asks only for typed words, or after a save with no answer, never for a tap on a plan.
- **My recommendation:** build all eight as one change.

## Root cause

**1:** the reader takes the first number before a length word, and nobody listed how Indian gyms name plans. Stage: user states and examples of the import plan. Type: GOOD-CASE-WORDS. The fault was found on 2 Dec 2026 (R-842) and waited with a big undo plan.
**2:** the pop-up part closes on a tap and knows nothing of its form. Stage: the control-feedback point of the plan. Type: WORK-LOST-WITHOUT-ASKING.
**3, 4 and 7:** each line was written for the good case: a UPI ID, a plan on sale, a person with no PIN. Stage: user-state table. Type: GOOD-CASE-WORDS, a repeat (see desk-money-true).
**5:** the Add member form brings an archived person back, and Renew does not. Stage: "which older screens do this same job". Type: SAME-JOB-TWO-WAYS.
**6:** the call is a link out of the panel, so nothing happens after it. Stage: the other side of an action. Type: NO-NEXT-STEP.
**8:** five places each hold their own copy of the number rule. Type: SAME-FACT-TWO-RULES.
**Fix for the stage:** the tests of this change hold a list of real plan names and a source test that refuses a second copy of the number rule. The builder adds these rows to D:/Brain/Dev-Framework/gap-register.md with this change id.

## Which older screens can do this same job

| Job | All the places | After this change |
| --- | --- | --- |
| Sell a plan to an archived member | Renew on his page; Add member with his number; Approve on a renew request; "Yes, close the request" after a sale by hand | All bring him back; "Yes, close the request" only when the plan was sold after he was archived. The assistant refuses archived members, as today |
| Type into a form | Add or edit member, membership request, Renew, Collect payment, Add enquiry; about 70 other pop-ups | The first five ask. The others stay as today (backlog) |
| Search by number | Members, people only in the app, Visits, Workout plans, Collections (under Money), All branches, Enquiries | One rule |
| Speak of a renewal price | "Plan ending" and "Plan ended", English, Hindi and both | One rule |

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| "Fix the reader and show each plan name with the length read in the preview" | R-842, Q3 = B: "yes, all your picks" (2 Dec 2026) | import-plans, both requirements |
| A name with no length and a row with no end date stays in the notes | R-842, S7 | Still-works scenario |
| Renewal price only for a plan that is on sale, or no price | R-859, design section 2 | desk-messages; the simpler half is taken |
| One journey for each way in; the archived member is asked about in Add member | R-978 | Unchanged |
| The number is checked against the list before anything else | R-978 | Unchanged |
| A booked renewal gets no "Plan ending" | R-1186 | Unchanged |
| Only the owner can add plans and payments by import | live today | Unchanged |

## Not in it

- Undo of an import (rest of R-842), wrong lengths of earlier imports, and an archived member in an Excel import.
- "Bring them back" in Add member still drops the newly typed details (row 146). Decline on a request still drops typed words when the desk comes back.
- The other pop-ups, a closed browser tab, and the Back button of the phone or the browser: Back goes to another page and closes a form with no question, as today.
- No new design: words, a question inside forms that exist today, one line in the Renew form and one on the member's page, and the "call again" box of today. Nothing that members use goes away; two untrue promises leave the desk's WhatsApp messages (items 3 and 4).

## Impact

apps/dashboard: data/importPreview, data/cloud (two small places: the mark on a save with no answer, and the same new day tapped again), logic (importTerms, renewOffer, whatsapp, members, enquiries, collections, selling, new planLength, formTyped and signOutWords), branches/logic, auth/PeopleScreen, ui/kit (Sheet, one optional part), ui/closeAsk (new), ui/forms (MemberFormSheet, SellMembershipSheet, CollectPaymentSheet), ui/PlanRequestsCard, ui/screens (Enquiries, ImportMembers, Members, MemberDetail, Plans), hinglish, whatsNew. deploy/panel: helpArticles. docs/system-map. No file of supabase, deploy/hq, apps/hq or apps/mobile.

## Gate

- Lane: Full (member data and money words change)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes for audit fixes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST). The two questions above still wait for his answer.
- Critic review: goldfish-critic, 24 Dec 2026, 13:48: 16 finds (4 A, 8 B, 4 C), all answered in review.md; second reading 24 Dec 2026, 14:08: 16 finds (3 A, 7 B, 6 C), all answered in review.md; third reading 24 Dec 2026: READY after five small edits, all made
- Preview: no: it changes the admin panel, not the Android app
- No new design: words, and one question inside pop-ups that exist today
- Needs his own yes later: the panel deploy
