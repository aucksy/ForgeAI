# The free month's pop-up waits for its turn (R-801, small part; audit row C-69)

## Owner summary
When a member's free month is almost over, the app tells them once: "Your free month has 5 days left". It tells them once more when the month has ended. Today this pop-up opens at once, wherever the member is. It can open together with "A new MettleUp is here", over the page where they join a gym, or on the summary the second they finish a workout.

After this change it waits until the member is on one of the 3 main tabs, no workout is open, and none of the app's own pop-ups or questions is up. Four seconds later it opens once, as today. Two small overlaps stay: on a slow connection the app update can still come later and open on top of the free month's pop-up, and the free month's pop-up can open on top of a menu that the member has just opened. In both cases, closing the top one shows the other again. The gym icon offer also stops coming up in the middle of a workout. No words, colours or screens change.

The first real members started on 23 December, so the first of these pop-ups comes around 17 January 2027. The change should be in a release before that day.

## Mentor view
Worth it, because it is small and has a date. The older plan for this (docs/designs/R-801.md) builds one manager for all pop-ups: far more code, and 4 questions for the owner. The other pairs hardly ever meet, so that plan can stay closed. I also leave out one audit wish: showing the watch update while the phone update is put off. It would put a newer app on the watch than on the phone.

## Root cause
Each pop-up decides alone. The watch pop-up was taught to wait for others (R-575); the free month's pop-up was built when the plan switch was off, so nobody met it, and it only learned "not in a workout". Stage that missed it: the switch-on of the plan (R-721) did not go through the list of pop-ups again. Gap type: a sleeping feature is switched on without a new look at its neighbours.

## Agreed-behaviour lock
- Each free month notice shows once per free month, never in a workout, never on an iPhone (R-461).
- The phone update comes before the watch update (R-438). "Later" keeps its meaning on both (R-336, R-438, R-444).
- The gym icon is offered once per gym, after the first finished workout; Android's notification question follows it (R-77, F423, F450).
- The verify pop-up waits for the gym icon (R-782).

## Who sees what
| Member | Before | After |
|---|---|---|
| New member, day 1 to 25 | nothing | nothing |
| Free month, day 26 or later, app update waiting | two pop-ups at once | the update first; after "Later", 4 seconds later, the free month |
| Free month, slow connection, the update is found late | two pop-ups at once | the update can still open on top of the free month; after "Later" the free month is there |
| Free month, opened by a gym's QR or link | free month over "Join <gym>" | the join page; the notice when they are back on a main tab |
| Free month, just finished a workout | the notice on the summary | the notice after they leave the summary |
| Gym member with a linked plan | no notice | no notice |
| Gym member, first workout finished on the watch | the icon offer can open in the next workout | after that workout, on a main tab |
| No internet | the notice needs none | the same |
| Older app | as today | as today until they update |
| iPhone | none of these pop-ups | no change |

## Other side
Gym panel, HQ and website: nothing changes and nobody is told. No server call, no stored data, no message.

## Scope
In: the free month's pop-up, the watch update's pop-up (only says that it is up), the gym icon offer (quiet moment).
Out: the phone update's pop-up (it can still open over an open question, as today; a safe repair is 10 lines for a P4, see design.md 6); one manager for all pop-ups; the order of under-18, terms and restore; the watch update rule; any words; D-11 (see answer.md).

## Gate
- Lane: Standard
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: audit row C-69 (FN-B-alerts-phone-screens-1-a-01; FN-B-alerts-phone-components-1-a-01 stays as it is, see design.md 6), tracker row R-801
- Critic review: done, 24 Dec 2026, 17:17 (review.md, C1 to C8); each find is answered in its table "Answers"
- No new design: only the moment changes; no screen and no words
- Preview: no: it shows only from day 26 of a free month, together with a waiting update; the pictures of the cloud phone show it
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
