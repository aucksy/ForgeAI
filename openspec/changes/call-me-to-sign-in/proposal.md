# "Ask MettleUp to call me", for an owner who cannot sign in (R-1194)

## Owner summary

**What is wrong:** an owner who has no phone or computer signed in, and cannot use WhatsApp, reads one last way: "Email
contact@mettleup.fit". On 24 Dec 2026 we measured that mail: 2 of 2 mails of the last 7 days came late, one after 19 hours.
So a gym can stand still for a day, and you do not know it.

**What we do:** a button on the sign-in page that writes to HQ at once, with no email in between.

| Person | Before | After |
|---|---|---|
| An owner who cannot sign in | Writes an email and waits | Taps "Ask MettleUp to call me", types the gym name, the mobile number and the best time to call. The page says "We got your request" |
| You, in HQ | A late email in Gmail | A red line on top of "Needs you": "1 person cannot sign in and asks for a call". The card says if the number is the saved number of a gym owner, what to ask before you give a code, and opens that gym |
| You, with HQ closed | Nothing | The email of HQ that tells what waits (F565). The phone alert of HQ (R-1238) takes the same line when it is ready |

**Email stays** as the second way. **Nothing opens by itself:** a request gives no code. You call first, as today.
**Questions for you:** none. You get real pictures before it goes live.

## Mentor view

Right problem, small cost, and it must come before the emailed way is repaired: a locked owner is the worst moment to be slow.
The danger is a stranger who types the number of a real gym and his own number. So HQ says in plain words which number is
saved, and that any other number is not proven. My recommendation: build it.

## Agreed-behaviour lock

- R-448 (10 Nov 2026): three other ways back in, in this order: your own signed-in device, another owner, MettleUp after a call. Kept.
- 0034: HQ makes a new sign-in code only after "I called the gym's own number". Kept, no change on the gym server.
- F565 (R-1233): emails of HQ at most one an hour, none from 10 pm to 8 am. Kept, also for this line.
- F553 (R-1225): a real message is saved, only a script is stopped. Kept: this request has its own small limit.

## Out of scope

The mail to contact@ itself (own step). The phone alert of HQ (R-1238, Websites). Members of a gym: they never sign in here.
The page "nobody signed in for 90 days" (0123): a call proves nothing there, so it keeps its way.

## Removed or hidden

Nothing. The third way changes its words: the button first, the email second.

## Gate

Lane: Standard
Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
Source: new work
Owner yes: "you're going to have to take all the decisions tonight" (23 Dec 2026, 22:20 IST); the main manager ordered this step at 04:44 IST, 24 Dec 2026. The live deploy needs his own yes
No new design: a button and three boxes in the look of the sign-in page, one more card in the list of HQ; he gets real pictures of the build (r1194-*.png) before the live deploy
Critic review: goldfish-critic, 24 Dec 2026, 4 A, 6 B, all answered in review.md
Preview: no: the gym panel and HQ only, no change in the Android app
