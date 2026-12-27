# desk-answers-the-app (R-1317)

## Owner summary

A person joins in the app and their number is not on the gym's list. The app waits for the desk. Today the phone stays quiet in some cases when the desk answers. The app is right when they open it again, but nobody tells them to open it.

| The desk does this | The phone today | After this change |
|---|---|---|
| Adds the person and sells a plan that starts now | "Welcome! You are a member now." | the same |
| Adds the person and sells no plan yet | nothing | "{gym} added your number to their member list. Your membership is verified." |
| Adds the person with a plan that began weeks ago | nothing | the same line |
| Sells a new plan on an old record | nothing | "Welcome! You are a member now." |
| Makes an old plan longer, or brings an archived record back | nothing | "{gym} added your number to their member list. ..." |
| Puts the number right on the record, and nobody asked in the app | nothing | the same line |
| Declines "Become a member" that came from the app | nothing | "{gym} could not accept your request. Talk to the front desk if this is a mistake." |

No new words: each line is in the app or in the desk's WhatsApp message today. It is one small database file. The app and the panel do not change, so it works on the app that members have now. Rs 0. It goes live only with your yes for file 0212.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| New member who waits | one pop-up when the desk answers | tap it: the Workout tab with "Your {gym} membership is verified.", or the Gym tab after a refusal |
| Member who is already in | nothing new | the same as today |
| Owner, desk, trainer | the same screens; the waiting request closes by itself as today | the same as today |
| Person who sent the web page's form and has no app | no pop-up (there is no app); the desk's WhatsApp message as today | the same as today |
| Person under 18 | nothing: their number is never kept (0147) | the desk helps them, as today |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| Desk lets a waiting person in | that person | one of the two lines above | phone pop-up | with a plan: the next send of member pop-ups. With no plan: 30 seconds later, so that a plan that is sold a moment later still gives "Welcome!" |
| Desk declines a form from the app | the person who sent it | the kind line, never the reason | phone pop-up | the same |
| Desk with no internet | the person | the pop-up when the desk's save reaches the server | phone pop-up | then |

## Mentor view

Do it. A new member stands at the desk, the desk says "done", and the phone says nothing: that is the first minute with us. It is small, it uses words that exist, and it does not wait for an app version. Do not build here: an alert to the owner for a number that the desk put right with no request in the app (nobody misses it), and a second pop-up when a plan is sold days later (the person is in already).

## Agreed-behaviour lock

- One pop-up for one answer of the desk. A plan that starts now keeps its own "Welcome!" line, also when the panel saves it in the save after the person. A number put right after a request keeps 0167's line and the owner's news.
- Never the reason, the note or the name of the person at the desk.
- Two people with one number: only the person whose name fits. When nobody can say who it is, nobody is told. The older functions (0147, 0167) get the same rule: they asked only for the number.
- A pop-up never stops or slows a save of the desk.

## Root cause

- Stage that missed it: "Other side" of R-950 (0147) and R-1082 (0167). They told the member for the way that the plan drew (first plan, number change after a request) and wrote for the rest "linked the next time the app reads, with no push".
- Type: an answer has several ways, and only one way tells the other person (F582's family).
- Stage repair: the "Other side" table above lists every way in which the desk can give the answer, not only the drawn one.
- Proof on the old plan: with the table, R-1082 has 6 ways to let a person in and 2 told ones, so 4 empty cells show.

## Gate

Lane: Full
Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
Source: desk side of joining, table of 26 Dec 2026 (finds 1 and 2); no audit find
Owner yes: "ensure onboarding journey has no issues left whatsoever" (26 Dec 2026, 09:19:14 IST). The live step needs his own yes that names 0212.
Critic review: openspec/changes/desk-answers-the-app/review.md
No new design: no screen changes; the words exist
Preview: no: no change in the Android app
Live: 0212 waits for the owner's yes that names it
