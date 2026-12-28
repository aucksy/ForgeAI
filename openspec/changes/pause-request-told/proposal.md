# A request says what it is, the member hears at once, and a paused plan stays visible (change id: pause-request-told)

Rows: F402, F401, F403 (T197, T196). Read against main ef4910616 and branch desk-small 971080faf (24 Dec 2026). Nothing was
run; every fault below is read in the code. Nobody has seen the live server for this plan.

## Owner summary

**What you asked (your test, 16 Dec 2026).** Each request in the admin panel says what it is and who asks. The member hears at once when you
answer. "Take back my request" is a real button. A paused plan stays visible after "Got it".

**What is there already.** The bell and the request row name the member and the dates. Yes and no both send the member a pop-up (Android).

**What is wrong today.**
1. The top line on Today says "1 plan request from the app to approve": not who, and not if it is a pause or a renewal.
2. Your answer waits up to one minute before the pop-up goes out, and an open app does not look for it by itself.
3. "Take back my request" is small grey text. It asks nothing and says nothing after.
4. "Got it" deletes the only words about the pause, and "Pause my plan" comes back.

**What changes.**
- **You and the desk:** Today and the row say "Pause request from Ravi Kumar". If the member takes it back while you answer, the panel tells you, and says
  if days or a new plan are saved already.
- **Member:** the pop-up comes within seconds, and the open app changes by itself. The card says "Your plan is paused until 9 Nov." for as long as it
  lasts. "Take back my request" is a button that asks first and says the result. Shop orders, gym replies, reports, diet plans and measurements reach the member faster too.
- **Trainer and HQ:** nothing changes. No new screen, and nothing goes away except "Pause my plan" during a pause (question 3).

**My view.** Build it. It is small, and silence after a request reads as "broken". The panel part goes first, the app part with the next app release.
**Cost:** Rs 0.

**Questions**
1. **May I make one small change to the live database, called 0199?** The database is where your gym's records are kept. After "Got it", the app has no
   way to ask until which day a plan is paused. With the change the database answers that question. It changes no member's data and can be taken back.
   A: yes; with the next app version every phone of the member shows the pause; Rs 0. B: no; the app forgets the pause after "Got it", as today. **My pick: A.**
2. **Should the member's app say "paused" when your desk gives freeze days by hand?** The desk can add freeze days on a member's page without any request
   from the member. The panel then notes a pause from that day on, for that number of days, but this is a guess: nobody picked the dates. This comes up because the
   app will now show pause dates. A: no; the app says "paused" only when the member asked for a pause and you approved it; Rs 0. B: yes; some members read wrong dates;
   Rs 0. **My pick: A.**
3. **Should the button "Pause my plan" be hidden in the app once a pause is approved?** Today it comes back at once, so a member can ask for a second pause by
   mistake; if your desk approves that one too, the days are added twice. A pause can be approved up to 90 days before it starts; the button is hidden for that time too. A: hide it
   from your approval until the pause ends; the card says "To change this pause, ask the front desk."; Rs 0. B: keep it; members can change plans without the desk, and you must spot
   doubles yourself; Rs 0. **My pick: A.**

## Words, before and after (no picture round needed: one line, one button, one question sheet that exists)

| Where | Before | After |
|---|---|---|
| Today, top line, one request | 1 plan request from the app to approve | Pause request from Ravi Kumar |
| Today, top line, several | 3 plan requests from the app to approve | 2 pause requests and 1 renewal request from the app to answer |
| Request row, first line | Ravi Kumar | Pause request from Ravi Kumar |
| App, one-time answer | Your plan is paused. It now ends 12 Dec. | The desk approved your pause. Your plan now ends 12 Dec. |
| App, stays on the card | (nothing) | Your plan is paused until 9 Nov. To change this pause, ask the front desk. |
| App, before a pause starts | (nothing) | Your plan will be paused from 3 Nov to 9 Nov. |
| App, take back | small grey text, no question | a button; "Take back your request?"; "Your request is taken back." |

"Who sees what" and "Other side": the two tables in design.md.

## Mentor view
- Right problem? Yes. A request that waits on another person is the one place where silence reads as "broken". Asking, answering
  and seeing the state are one journey, so F402, F401 and F403 are one plan.
- Do most users need it? Few members pause in a month, but each one who does meets all three faults. The faster pop-up also helps shop
  orders, report requests and gym replies, which have the same cause and are used more.
- Simpler way? For the server: one name added to a list that exists gives most of the speed. For the pause: keeping it only on the
  phone needs no database step, but a new phone or a second phone would not know it. Not good enough.
- Not to build: limits on pauses (F265), a live connection to the server, a "resume early" button, a new page for requests.
- Hiding "Pause my plan" before the first day, looked at again: kept. With the button there, one break could be asked twice and get its days twice; a real change needs the desk anyway.
- Risk: the new words must never say "paused" for a cancelled plan. The server looks at the plan on every read.
- Recommendation: build it. Server and panel first; the app part goes in the next app release.

## Agreed-behaviour lock
| Agreed | Where |
|---|---|
| Each request in the panel names its kind and the member, for example "Pause request from Ravi" | F402, 16 Dec 2026 |
| The member gets a notification within seconds after approve or decline, and the app shows the new status at once | F402, 16 Dec 2026 |
| "Take back my request" is a real button; it asks first, shows progress at once, then a clear message | F401, 16 Dec 2026 ("The development of this interface feature is inadequate.") |
| "Got it" hides only the one-time message; the card keeps saying paused, with the end date, until the pause ends | F403, 16 Dec 2026 ("This design is confusing.") |
| "Pause my plan" does not come back until the pause ends | F403, 16 Dec 2026 |
| While the plan is paused, a button to message the gym stands in its place | his words, 28 Dec 2026, 08:54 ("something else comes in this place to keep the journey appropriate and logically correct") |
| Whatever one side does that the other must see raises a notification | MettleUp rules |
| Approve asks before a second sale or a second pause (R-1182); a pause with no plan gets no days (R-1201) | request-done-by-hand; branch desk-small |

## Root cause
**Gap 1 (F402): the answer came late and with no pop-up.** Stage that missed it: impact map. The rule "send now" stands in a list of
three calls (deploy/panel/proxy.js). The member notes came later (0054) and nobody added their calls. The app side has the same shape: the card got a
"read again" on pull and on return (R-966), and the request panel inside it was not connected. Type: a new thing beside a list or a
refresh that it must join. Fix to the stage: a test reads every kind of member note in the database files and fails when its call is not in the list and has no written reason (task
A2). On the old plan this test is red. Not proven from code: why no pop-up came at all on 16 Dec. Until 0168 (his yes, 19 Dec) the server threw a note away when the phone had no
address yet, and he tested on a fresh install; that fits. Task A8 reads it live.
**Gap 2 (F401): a control with no question, no progress, no result.** Stage: user states and action polish; the rule did not exist when F150 was planned
(30 Oct). It exists now in openspec/config.yaml.
**Gap 3 (F403): a state was shown as a one-time notice.** Stage: persistent state against notice; same: the rule came after. The unit test expected the fault
(planRequest.test.ts line 129 wants "Pause my plan" back on an approved pause); task B1 turns it round.
The main chat adds the three lines to D:/Brain/Dev-Framework/gap-register.md (task A0).

## Out of scope
Limits on pauses (F265). A pause given by hand (question 2). A new challenge and saves of the gym records at once (design D4). When the desk is alerted about a request (the digest setting stays; at once when the
plan ends within 3 days). Pop-ups on iPhone (change iphone-gym-alerts). Ending a pause early.

## Gate
Lane: Full
Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
Source: his test
Critic review: fresh critic, 24 Dec 2026, ready after small repairs; 19 finds, all repaired (review.md)
Preview: yes: the app part changes what a member sees on Android
No new design: one line on the membership card, one existing button style, the existing question sheet; the panel keeps its layout
Owner yes: "I'm good with all your recommendations for rest of the questions. Yeah, I'm good with number 3." (25 Dec 2026, about 09:47 IST, typed in the MAIN chat). Question 3 of the report of 09:38, answer A: the gym page says who asks and what (part A, with 0199), live this evening. The report did not name the member app part (part B): that part has no yes from this line.
