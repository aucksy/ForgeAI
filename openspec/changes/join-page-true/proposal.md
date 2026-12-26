# join-page-true (R-1325)

## Owner summary

Five small repairs on the web pages for a new member, four of them on the gym's join page. (1) A person who did the WhatsApp verification right no longer reads "Time ran out". That could happen when the internet of the phone was slow for a moment after WhatsApp, or when they came back late. (2) After too many tries for one number, the page says "Wait an hour", not "tomorrow", and it names the gym desk. (3) When the verification has ended, the green tick goes away and the button "Verify with WhatsApp" is back. Before, the tick stayed and the page refused to go on. (4) A gym with no plan and no free trial says at the start "join at the gym desk", not after the person has typed and verified. (5) The front page mettleup.fit no longer sends an iPhone visitor to an Android phone: it gives a link to TestFlight, Apple's free app for test versions, and says that the App Store version comes soon. Also, the word "Female" no longer breaks into two lines on a small phone. The privacy notice says that the locked number stays at most 15 minutes longer. No new screen. It costs nothing.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Person who joins, slow internet after WhatsApp | the green tick, as they should | goes on to the plans |
| Person who joins, 4th try for one number in an hour | "Too many tries for this number. Wait an hour and try again. If that does not work, join at the gym desk." | waits, or goes to the desk |
| Person who joins, verification older than 15 minutes | no tick; "Please verify your number with WhatsApp again." and the button | verifies again |
| Person at a gym with no plan and no free trial | the card "... is not taking sign-ups online right now. Please join at the gym desk." | goes to the desk |
| Person who already sent the form | no change: "sent" stays | no change |
| Person with a new PIN, a new gym, or the member app (same server part) | no change in what they see; a lost answer no longer costs them a new try | as before |
| Visitor of mettleup.fit on an iPhone | "MettleUp is coming to the App Store soon. Until then, get it with TestFlight ..." and the link | taps "Get it with TestFlight" |
| Gym desk | no change | no change |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| The person sends the form | the gym desk | "Joined online" on Today, as before | as before | as before |

## Mentor view

Good and small. The first repair is the one that counts: a person who did all right was told that they were late, and that person often gives up. The other three stop a wrong promise, a wrong tick and lost effort. Better than a new screen: the page keeps its look, and only what it says becomes true.

## Agreed-behaviour lock

- One verification makes ONE proof. The same page can get the same proof again for 2 minutes. No second proof is made, and its end time does not move.
- The proof lives 15 minutes, as before.
- The limits stay: 1 try a minute, 3 an hour and 5 a day for one number.
- The number and the proof are never kept in readable form. 2 minutes after the proof was given, both are gone from our store (at the latest about 12 minutes after, by the job that runs every 10 minutes).
- A gym that is paused, a wrong code, and a sent form look as before.

## Root cause

- Stage that missed it: the tests of the page always answered at once and in order. No test had a slow answer, a lost answer or a proof that ends.
- Type: an answer that comes late or not at all.

## Impact map

| Part | How it is connected | Still works |
|---|---|---|
| Web join page, 3 steps, pay online, free trial, photo | the changed page | yes, scenarios below |
| Join from the member app (number verified in the app) | same page, no WhatsApp step | yes |
| Forgot PIN and new gym on the gym panel | same server part | yes |
| Member app: "My gym", phone sign-in | same server part; asks every 3 seconds | yes |
| Panel news | not needed: the desk sees nothing new | - |

## Out of scope

- The gym web page and the member app still offer "Become a member" for a gym with no plan and no free trial; the join page then says to go to the desk. A row of its own, later.
- A "Back to MettleUp" button on that card for a person who comes from the app: with that row.

- The gym code on an iPhone without the app (decision of 17 Dec 2026).

Nothing that users see is removed.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: look at the live join pages, 26 Dec 2026, points 1 to 5; tracker card R-1325
Owner yes: "Yes but proper regression should be done" (26 Dec 2026, 09:37 IST), to the join web repairs of tonight
Critic review: openspec/changes/join-page-true/review.md
No new design: no new screen and no layout change
Preview: no: no change in the Android app
