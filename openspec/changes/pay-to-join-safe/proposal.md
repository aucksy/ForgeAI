# Proposal: pay to join is safe (Group 2: F429, F430, F431, F432)

Tracker rows: F429, F430, F431, F432. Slice 0 (online payment at join off, his "Yes, desk only") is its own change:
openspec/changes/join-pay-desk-only. This change is what makes online payment at join safe to switch back on.

## Owner summary

**What you found (your test, 17 Dec 2026, R-1080 #11 to #13).**
- F429: the admin app said "Sita asked to join your gym online" the moment the payment apps opened, before she paid.
- F430: PhonePe and Paytm declined the UPI payment "for security reasons" (your own UPI ID on the test gym).
- F431: the app said "request sent" without knowing if the payment went through. A desk could add a member who never paid.
- F432: "See request" in the panel did nothing, also after a pay-at-the-desk join.

**My view, in 3 lines.**
1. A plain UPI ID can never prove a payment. The UPI app tells the web page nothing, an iPhone gives no result at all,
   and an Android result comes from the payer's own phone, so it can be faked. Only a payment company (Razorpay or
   Cashfree, already built as F79) tells our server "paid". So: online payment at join goes through a payment company
   only; a gym with only a UPI ID takes the money at the desk. F430 goes away with it: the decline came from paying a
   personal UPI ID, and a company payment goes to a business account (suspected cause, not proven).
2. For the launch, desk only is enough (your yes today). The one launch fix left here is "See request" (F432),
   because it is broken for desk joins too. The online part is worth building only when you switch real payments
   on (F79), so I suggest it waits for that.
3. Nobody is ever a member without the desk's tap, and the desk never sees "paid" unless the payment company said so.

**What changes for the member (Android and iPhone: the app opens the gym's join page in the phone's browser on both).**
- Desk only (now, slice 0): "Pay at the desk" only. No change after that unless you pick B in question 1.
- Later, a gym with a payment company: "Pay ₹2,000 now" opens the company's page in a new browser tab. When the
  member comes back to our tab, the page asks the company again and shows one of these answers:
  - "Paid ₹2,000. {gym} will add you as a member soon." (green)
  - "The payment did not go through. No money was taken." with "Try again" and "Pay at the desk instead".
  - "We are waiting for {company} to confirm your payment. If money left your account, it is safe: {company} confirms
    it or returns it." with "Check again" and "Pay at the desk instead".
  - No internet: "No internet. Your request is sent. Check again when you are back online."
- A gym with only a UPI ID: no "Pay by UPI app", no "I have paid". The page says "Pay at the desk".

**What changes for the desk and owner (admin panel).**
- "See request" in the bell opens Today at "Joined online", with that person's row lit up and the payment read
  fresh. If the desk already handled it, the Enquiries page opens with their name in the search box. (Tapping the
  phone's push notification still opens the top of Today: a small follow-up.)
- The alert comes at the right time: at once for "Pay at the desk"; only after the company confirms for "Pay now"
  ("{first} paid online and asked to join. Approve them on Today." Alerts never show amounts, because trainers and
  lock screens see them); and when a member who started paying taps "Pay at the desk instead". A member who gives
  up half way gets no instant alert. After 30 minutes the desk sees a quiet line with no push sound: "{first} asked
  to join your gym online and has not paid yet." (question 3).
- A payment that arrives after the desk closed the request gets its own alert: "Open Money to add the payment or
  refund it." So nobody pays twice without the desk seeing it.
- "Says they paid ₹X by UPI (check the bank)" and its one-tap Approve go for good. "Approve" shows only for money the
  payment company confirmed.

**Who sees what** (from design.md)

| Who | What they see | What they can do |
|---|---|---|
| Member, gym takes desk payment | "Pay at the desk" | Send the request; pay at the gym |
| Member, gym has a payment company (later) | "Pay ₹X now" or "Pay at the desk" | Pay online, then see paid, failed or waiting |
| Desk, request to pay at the desk | Alert now; row "₹X to pay at the desk · Not paid yet" | Make member when they come in |
| Desk, paid online (later) | Alert after payment; row "₹X paid online" | Approve in one tap (member, plan, receipt) |
| Desk, online payment not finished | No instant alert; after 30 min a quiet line; row "Not paid yet" | Make member when they come in and pay |

**Other side** (from design.md)

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| Member sends, pays at desk | Owner, desk, trainers | Row on Today | Bell + push alert | under 20 s |
| Member pays online (later) | Owner, desk, trainers | Row "₹X paid online" | Bell + push alert after the company confirms | under 20 s with the member's page open; else at most 10 min |
| Member gives up half way (later) | Owner, desk, trainers | Row "Not paid yet" | A quiet line, no push | after 30 to 40 min |
| Member taps "Pay at the desk instead" | Owner, desk, trainers | Row "to pay at the desk" | Bell + push alert | under 20 s |
| Desk approves | Member | "Your membership is verified" in the app | App to front, push (1b's note) | under 20 s |

**Questions for you (each stands alone).**

1. **When to build the online part.** Today a new member can only pay at the desk (your "desk only" yes). The rest of
   this plan makes paying online at join safe, but it only works once real payments are switched on with a payment
   company (F79, built and waiting for your money decision).
   - A (my pick): ship "See request" (F432) now for the launch, and build the online part (F429, F430, F431) together
     with switching real payments on. Costs nothing now; avoids building something that stays off.
   - B: build everything now. About 2 to 3 more days of build and test time, and the online part stays switched off
     until real payments are on anyway.
2. **A gym with only a UPI ID (no payment company).** Online, we can never prove such a payment.
   - A (my pick): no online payment at join for these gyms, ever; they take the money at the desk. Simple and safe.
     Hides the "Pay by UPI app" and "I have paid" buttons on the join page for good (this needs your yes).
   - B: keep UPI, but the member types the 12-digit UPI reference, and the desk must tick "I found this payment in my
     bank app" before Approve. Still not proof (a fake number passes until the desk checks), and more steps on both sides.

3. **A member who starts paying online and gives up.** Your F429 words were "a member who gives up halfway sends
   nothing". The risk: if their page closes or their phone goes offline, nobody is ever told about a real request.
   - A (my pick): after 30 minutes the desk sees one quiet line in the bell ("has not paid yet"), with no push sound.
     No request is ever lost.
   - B: nothing at all, as you said. The request still waits on Today, but the desk only finds it by looking.

**What a payment company costs the gym (for question 1).** The money goes to the gym's own account; MettleUp takes
nothing. Razorpay: 2% + 18% GST per payment, so ₹47.20 on a ₹2,000 plan; new accounts pay 0% for the first 90 days or
₹5 lakh (Razorpay's own pages, December 2026). Cashfree: about 1.6% for new accounts (a third-party comparison, not
checked against Cashfree). UPI itself has no bank charge on payments under ₹2,000.

## Mentor view
- Right problem? Yes for F431 and F432. F431 is money: a desk could make a member who never paid. F432 is a dead
  button on the desk's most common alert.
- Is "read the UPI app's result" (the F431 row's idea) the right fix? No. The join page is a web page: a UPI app
  returns nothing to it. On iPhone no app gets a result. On Android the result comes from the payer's own phone,
  and NPCI's own rule for merchants is to confirm on the server. A "paid" we cannot trust is worse than none.
- Do most gyms need online payment at join? Not for the launch. Indian gyms mostly take UPI or cash at the desk
  when a person walks in. Online join payment matters for gyms that sell on their web page, which is also off
  (GYM_PAGES off). So: launch desk only, and build the online part with F79 going live.
- Simpler way: drop plain UPI from online join entirely (question 2 A). It removes F430 and the "check the bank"
  step, and it removes code paths, not adds them.
- What not to build: a "UPI reference" box (question 2 B) unless you want it; a self-reported "paid" in any form.

## Agreed-behaviour lock
- "Yes, desk only" (21 Dec 2026 19:40 IST, launch-blockers chat, main dbb81cb66, R-1113): online payment at join off
  until F429-F432 ship. Slice 0 does it.
- "let's close the money gap after the onboarding journey, but let's not start it alongside it" (17 Dec 2026, #105,
  OWNER-INBOX line 1032).
- F429 row (17 Dec 2026): "The desk gets one alert when the member finishes: paid (with proof when we have it) or pays
  at the desk. A member who gives up halfway sends nothing."
- F430 row: "Research first. Then you see the free way and the paid way, with the cost per payment, before any build."
  (Done above: free way = desk only; paid way = a payment company, cost per payment shown.)
- F431 row: "Failed or unknown: the member sees what happened and can try again or pay at the desk. The desk sees
  whether the payment is proven."
- F432 row: "'See request' opens that member's join request, ready to accept."
- R-528 (14 Nov 2026): the request is sent first, then paid; only the desk's Approve makes a member.
- R-555 (15 Nov 2026): the public never sees a test-mode payment; JOIN_PAY and PAY_LIVE switches.
- R-542 (payment sweep): a test-mode payment is never money; never two open payments for one request.

## Root cause
- F431, what he saw: "request sent" and a desk Approve with no proven payment. Stage that missed it: R-528's plan
  (14 Nov 2026) treated a plain UPI "I have paid" as a state the desk can approve after "checking the bank". Why: the
  plan asked "can the desk tell?" and not "can the system prove it?". Gap type: self-reported state treated as proof
  (to be added to D:/Brain/Dev-Framework/gap-register.md as "unproven-claim-as-state"). Fix for the type: the
  planning checklist asks, for every money or identity state, "who proves it, and can the person fake it?";
  proven by re-running that question on R-528's plan: it flags "said".
- F429, what he saw: the alert before payment. Stage: R-528's plan kept 0077's alert at send. Why: the alert was built
  for desk joins (0077) before online pay existed, and R-528 did not trace the desk's side of a half-paid request.
  Gap type: other-side timing not traced (existing type in the gap register: "other side"). Fix: the "Other side"
  table now has a "when" column per state, not per action.
- F430: not a planning miss; a real-world limit (UPI apps limit pay links to personal IDs; suspected, not proven).
- F432: the bell's verb opened the alert's page ('/'), which is Today's top; 1b added a section jump only for its own
  kind (desk_ask). Gap type: one-kind fix not applied to its family. Fix: every bell kind with a verb names its section.

## What Changes
- Slice 1 (launch, any answer): F432 "See request" lands on the row (panel only; no database or Worker change).
- Slice 2 (question 1 A: with F79 going live; B: now): online join payment through a payment company only (question 2
  A) or with a UPI reference (2 B); old "says they paid" rows lose one-tap Approve; the alert after payment or on
  "Pay at the desk instead" (one new database migration: his yes naming it is needed before it goes live); the
  member's three answers; a separate RENEW_PAY switch so online renewal does not come back with JOIN_PAY.

## Out of scope
- Switching real payments on (PAY_LIVE, F79): his money decision, its own row.
- Online renewal's own fix (F366, F384, renewPay): only held by its own switch here.
- Member-app fee payments ("Take payments in the member app", memberPay): its own check; noted for the launch chat.
- Free trials (F210): unchanged.

## Removals (his yes needed first)
- Question 2 A: the join page's "Pay by UPI app", the UPI ID line and "I have paid", for gyms with only a UPI ID.
- The desk's "Says they paid ₹X by UPI (check the bank)" line and its Approve (old rows read "Not paid").
Neither is built before his yes naming it.

## Capabilities
- join-payment (new): how a join request is paid, proven and told to the desk.

## Impact
See design.md "Impact map". Shared files with other chats: deploy/panel/joinPay.js, deploy/panel/pay.js,
deploy/panel/switches.js, deploy/panel/wrangler.jsonc, deploy/panel/worker.js, deploy/panel/helpArticles.js,
apps/dashboard/public/join-online.html, apps/dashboard/src/crm/logic/bellGroups.ts,
apps/dashboard/src/crm/ui/WhatsNew.tsx, apps/dashboard/src/crm/ui/screens/Today.tsx,
apps/dashboard/src/crm/ui/JoinedOnlineCard.tsx, apps/dashboard/src/crm/logic/joinPay.ts, a new supabase migration
(slice 2 only). 1b (done, tag on 8432fa5fd) and F396 touch the panel Worker and Today: each slice rebases on main and
waits for the testing chat's slot.

## Gate
- Lane: Full (money)
- Source: his test (R-1080 #11 to #13, 17 Dec 2026)
- Chat: pay-to-join planning side session of local_99a603a3 (launch blockers audit)
- Preview: no: no member-app build changes; the join page is served by the panel and opens the same in the Android
  and iPhone apps (proven at UAT on both).
- Critic review: review.md (goldfish-critic, 21 Dec 2026: 3 SERIOUS, 5 A, 6 B, 4 C; all SERIOUS, A and B fixed in round 2)
- No new design: slice 1 changes no layout (a scroll and a highlight); slice 2 changes words and buttons on the
  existing join page's payment box, same layout.
- Owner yes: "Yes to all your recommendations" (21 Dec 2026, about 20:50 IST, relayed by the launch-blockers chat
  local_99a603a3; main 13c976fda, CLAUDE-NOTES R-1115). It covers question 1 A (slice 1 "See request" now for the
  launch; slice 2 with real payments, F79), question 2 A (UPI-only gyms pay at the desk; "Pay by UPI app" and "I have
  paid" leave the join page for good: his yes to that removal), question 3 A (one quiet "has not paid yet" line after
  30 minutes, no sound). Still needed before slice 2 goes live: his yes naming the database migration by number.
