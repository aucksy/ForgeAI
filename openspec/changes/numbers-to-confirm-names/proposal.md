# numbers-to-confirm-names (R-1259)

## Owner summary

On the first check-in with the gym's poster, a member types a mobile number. The desk then sees it on Today under "Numbers to confirm" and taps "Yes, it's theirs" or "No".

Sometimes the name in the app is not the name of the member who has that number. The card shows both names, but on a busy morning the desk can miss it. A wrong Yes connects one person's phone to another member's plan.

After this change the card shows one more line when the first names are different: "The names are different. Before you tap "Yes, it's theirs", ask this person for their full name and their mobile number. If they are not the member on this line, tap "No"."

The alert in the bell and on the phone says it too: "Sonu typed Rahul's number at the check-in poster." This part needs one small database step (0204), with your yes.

Nothing is blocked: the desk still decides. A family on one number and a name in Hindi letters get no line. It costs nothing. No question for you.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner, front desk | one line more on that request, only when the first names differ | Yes or No, as today |
| Everyone who gets the poster alert today | both names in the alert, only when the first names differ | Tap it, as today |
| A desk person with the Trainer tick | the same as the front desk: the card and the line | Yes or No, as today |
| Member | no change | no change |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| The desk answers | the member | their plan in the app after a Yes | as today | as today |

## Mentor view

Right problem: yes, one wrong tap shows a member's plan to another person. Simpler way: a stronger text for all requests. That text exists already, and a text that is always there is not read. Not to build: a block or a second question. People use short names ("Sonu"), so the line comes for true members too, and then a block would hold up the desk.

## Agreed-behaviour lock

- R-287, R-653: only the desk can say Yes, with the person in front of them.
- R-687 round 5: a Yes also counts the visit of that day. Both stay.

## Root cause

- What happens: two names stand on the card, and nothing says that they do not fit.
- Stage that missed it: "Other side". The plan of R-287 gave the desk the decision, not the fact that it needs.
- Type: a person must see a difference that the program already knows. Same family: "Is this the ... on your list?" (R-916) asks only when the names are the same, so nothing to repair there.

Nothing that users see is removed.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find (audit list); tracker card R-1259
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list" (23 Dec 2026, 17:23 IST)
Live yes: "YES" (Aakash, Websites chat, 25 Dec 2026, 18:10 IST) to the question "May the next gym panel go live?", with the changes listed in it. Taken as pick A: Saturday 26 Dec 2026, after 22:00, only if the last whole run is green.
Critic review: openspec/changes/numbers-to-confirm-names/review.md (25 Dec 2026)
No new design: one line of text on a card that exists
Preview: no: no change in the Android app
