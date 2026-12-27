# join-lost-answer-says-so: when the gym's answer gets lost, the card says so and asks again (R-1341; F475, F487)

## Owner summary

**Your words (23 Dec 2026, 17:23 IST):** "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)

**My view:** small and good. It is rare: the signal must drop in one exact second. But then the person stands on a card with no button that helps and no reason. That is a dead end in the join.

| # | Today | After |
|---|---|---|
| 1 | Her number is not on the gym's list, and the next answer gets lost. The card says "New here? Ask the front desk how to join. Already a member? Ask the desk to add this number." and "Ask at the front desk.", with only "Change" and "Skip for now". It does not say that an answer is missing, and no button asks again | The card says "The gym did not answer. Wait a moment, then tap “Try again”." or "You are offline. Tap “Try again” when you are back online." It has "Try again"; "Ask at the front desk." stays under it. After the answer "Ask the desk to add me" and "Become a member" come, with no second WhatsApp |
| 2 | The gym took her join away in the same moment. The card looks the same as in row 1, for ever | The card says that she is no longer joined and offers "Join again" (this card exists already) |
| 3 | Her WhatsApp arrived, and the good answer got lost one time. The app can think that her verified number is up to 2 minutes younger than it is | The app counts from the right moment |

| Who | Sees | Can do |
|---|---|---|
| New member, number not on the list, weak signal | the reason and "Try again" | ask again, ask the desk, or skip |
| Under 18, the same | the reason and "Try again", then the desk's button | ask again, call or write to the desk, or skip |
| Gym desk | nothing new. No request goes until she taps "Ask the desk to add me" | as now |

A correction to an earlier report: "five join calls say 'No internet' when only our server is slow" is not right. Three of these calls only decide about a second try and show no words. The other two say "We could not send your request. Please try again." and "We could not open the join page. Please try again." These words are true. So they do not change.

**Questions for you:** none. The two sentences exist already in the app.

## Mentor view

- Right problem: partly. The report was about words that nobody reads. The real fault was next to it: a card with no way on.
- Simpler way: send her back to "Verify with WhatsApp". Not good: she did it a moment ago, and it worked.
- Not built: new error words for the three silent calls. Nobody would see them.
- Cost: no money. No server change. Risk: it is the join, so Full lane.

## What changes

Member app, Android and iPhone, shared code. The lost answer of the WhatsApp check itself is repaired on the server (R-1325 and R-1329, Websites). The app needs no change for it, only one test for each of the four places that ask.

Goes away for users: nothing.

Out of scope: the server's times (R-1329), the gym panel, the join page.

Needs first: R-1325 (Websites) live, because it gives the same good answer again for 2 minutes. It goes live with the panel of 26 December 2026, 21:48. Task 1.0 reads it on the live server before the build.

## Root cause

What: the code kept "no answer" and "the gym has no desk and no online join" as the same thing (nothing). Stage that should have caught it: the plan of "Your number is not on the list" (R-950): its user states had no "the answer gets lost". Type: STATE-NOT-IN-THE-PLAN. Repair for the type: the tests of the join lose each server answer one time, one after the other, and each card must then show a reason and a button that goes on.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | A desk request goes only after her own tap | join-one-journey B1 | "Try again" sends no desk request |
| L2 | A verified number is used once for the join and lives only in memory | join-one-journey B2 | The kept number goes away |
| L3 | Under 18 never sees "Become a member" or "Ask the desk to add me" | R-950 | Under 18 |
| L4 | "Offline" is said only when the phone reached no server | F475 | The reason is true |
| L5 | A sent request never looks lost | F475 | still works |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: join-faults-left-in-Y.md point 8 (F475) and K4 of the third hunt of 26 Dec 2026; order of the main manager, 26 Dec 2026, 15:28
- Critic review: fresh goldfish-critic, 26 Dec 2026 20:53: no serious find, 11 must-fixes and 3 small ones; all answered in review.md, the plan is repaired
- Preview: yes: a member sees a reason and a button that this card did not show before
- No new design: the note and "Try again" stand where this card shows them already after "Ask the desk to add me" got no answer; only "Ask at the front desk." stays under them
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
