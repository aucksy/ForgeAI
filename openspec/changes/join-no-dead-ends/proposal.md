# join-no-dead-ends: a new member never meets a wrong step, a wrong reason or a page with no way on (R-1298; F370, F475, and the finds of 26 Dec 2026)

## Owner summary

**Your words (26 Dec 2026, 09:19 IST, chat "Needs you"):** "Release to Google Play (phone and watch) and TestFlight. / ensure onboarding journey has no issues left whatsoever"

**My view:** do it before the release. Real members join since 23 Dec. No fault here loses data or money, but each one can stop or mislead a person in the first five minutes. All repairs are small and in one journey, so one phone round proves them together.

| # | Today | After |
|---|---|---|
| 1 | Sign-in with no gym link: the setup questions open before the server answers. A returning member does not see "Welcome back" | The sign-in page waits for the answer. Then "Welcome back", or the questions, or "Try again" |
| 2 | "Finish setting up" names a gym that is not there; "Verify later" forgets the name she typed | True line; her name is kept |
| 3 | "Not your gym? Other ways to start" leads to the setup questions, with no way to pick a gym | It opens "Join your gym": scan, type a code, or "Continue without a gym" |
| 4 | A second gym's QR while the first one waits: the button does nothing | The button starts the verify for the gym on the page |
| 5 | "No internet" stays on the page when the internet is back | The line goes by itself |
| 6 | "No internet" also when only our server is slow | "MettleUp did not answer. Try again in a moment." |
| 7 | "Find my gym" asks for a second WhatsApp when only the search failed, and forgets the wait when the phone closes the app | The first WhatsApp counts; the wait comes back |
| 8 | A code that ended still shows "Open WhatsApp" | Only "Start again" |
| 9 | "Too many times today. Try again tomorrow" (often wrong: the limit is an hour) | "Wait at least an hour, then try again. Your gym's front desk can also help you." |
| 10 | A person with no gym who refuses the camera reads about check-in | Reads about joining, and can type the gym's code |
| 11 | The gym icon question can cover the workout summary | It waits for a main page |
| 12 | Two members share one number at the gym: she reads "Not on the list" | "More than one member has it. Ask the desk to give each person their own number." |

| Who | Sees | Can do |
|---|---|---|
| New member | the right page after sign-in, the true reason when something fails | scan, type a code, verify, or go on without a gym |
| Returning member | "Welcome back" | join her gym again |
| Gym desk | no change | as now |

**Questions for you:** none. One new button: "Continue without a gym". You get each changed text, old and new, in the release note to you.

## Mentor view

- Right problem: yes. The join is the first thing that a paid gym's member does.
- Simpler way: we do not draw new pages. Each repair uses a page, a card or a line that exists.
- Not built: a look change of the join form on a large display, a photo at "Add me to the list", an offer to use another WhatsApp number. They are not faults, or they need your pictures and your yes.
- Cost: no money. Risk: sign-in and join, so Full lane.

## What changes

Member app, Android and iPhone, shared code. No database, panel or website change.

Goes away for users: nothing. The view that "Other ways to start" opened exists only in test builds.

Out of scope: the points in part 2 of the join table of 26 Dec 2026.

## Root cause

What: 20 small join faults were in the app after a green full phone round. Stage that should have caught them: the tests (G3) and the plan critic (G2). Why: in 9 places of the join the test build makes up an answer, or opens a page that a member's app never opens, so a green picture proved nothing there; and the critic read each card alone, nobody read the whole journey. Type: TEST-BUILD-SHOWS-WHAT-A-MEMBER-NEVER-SEES (gap register, 26 Dec 2026). Fix of the stage in this change: the made-up sign-in now keeps the real order (the account first, the server's answer 3 seconds later), each repair has a code test on the path of the store build, and a phone flow walks sign-in, "Welcome back", "Try again" and "Other ways to start" on both phones. Proof: the new cases are red on 9d3bb1607.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | Setup steps start by themselves after a sign-in with no gym (D20) | R-1061 | The sign-in page waits for the answer |
| L2 | "Verify later" never joins (D1, D13) | R-1059 | still works |
| L3 | A proof is a one-time pass, never written to the phone | join-one-journey B2 | One WhatsApp is enough |
| L4 | "No internet" is said calmly while she waits (R-658) | R-658 | still works |
| L5 | Sharing switches stay in view before the join button | R-1059 | still works |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: join-before-release.md rows 1, 4, 5, 6, 7, 8 (F370, F475, B13), join-fresh-hunt-1.md J1, J3, J4, J5 and join-fresh-hunt-2.md K1, K2, K3, K5; on the main manager's list of 26 Dec 2026, 09:42
- Critic review: done 26 Dec 2026 by a fresh goldfish-critic: 15 findings, all answered in review.md
- Preview: no: words and behaviour on pages that exist; his words of 23 Dec 2026 leave these to me
- No new design: no new page or card; one more button in the present style on "Join your gym" and on the scanner's camera card
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
