# small-true-repairs: the right page from the app icon, and a backup card that comes in time (R-1342, R-1343; TF-213, F490)

## Owner summary

**Your words (23 Dec 2026, 17:23 IST):** "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)

**My view:** both are small and rare, and each one makes the app open or say something that is not true. Repair them in one batch. No new page and no new words.

| # | Today | After |
|---|---|---|
| 1 | Android, rare: she presses and holds the app icon and taps "Log body weight". The page of an older link opens: "Start Push Day A?". Nothing starts by itself | The page of the link that she tapped opens, each time |
| 2 | Both phones: the app loses her account sign-in while the Workout page is open. "Your workouts are not being backed up" comes only at her next visit to the page | The card comes in the same moment, and it goes in the same moment when the sign-in works again. Settings, "Backup and restore" changes with it, and "3 workouts brought back" never stands under "Sign in again" |

| Who | Sees | Can do |
|---|---|---|
| Member who uses the app icon's shortcuts (Android) | the page that she tapped | as before |
| Member whose sign-in was lost | the card, in the same moment | "Sign in again" or "Not now", as before |
| Gym desk, owner, HQ | nothing new | as before |

**Questions for you:** none.

## Mentor view

- Right problem: yes. 1 was seen two times in cloud runs (12 Nov and 20 Dec 2026). 2 is a warning that comes late.
- Simpler way for 1: only the change in the link code. Not enough: it repairs an order of events that did not happen in the run of 20 Dec (design D1).
- Cost: no money, no server change. One line in the Android start code, so the whole phone test set runs.

## What changes

Member app, Android and iPhone. Item 1 is Android only: an iPhone app has one screen for its whole life, so it never asks an older screen for its link. The iPhone keeps its code.

Goes away for users: nothing.

Out of scope: the watches, the gym panel, HQ, the server. A link that opens again after Android makes the same screen new (for example after a change of the phone's text size) is another fault and stays as it is.

Real or not: 1 real, seen. 2 real, proven by reading. The two finds L4 (wrong words after a sign-in) and L5 (a saved copy that comes in on a slow line) stand in their own change `bring-back-slow-line`, because they touch the sign-in and saved data. `cloud/copyLocal.ts`, `cloud/pack.ts` and `backup/*` do not change.

## Root cause

TF-213 came back after the repair of 12 Nov 2026. That repair says that the phone writes the new link before the new page starts. It does not: the page starts first, and the link is written after it (design D1). Stage that should have caught it: the plan of that repair. It trusted a sentence about foreign code and did not read the code. Type: FOREIGN-CODE-ORDER-NOT-READ. Repair for the type: a test now holds the place of the line in the start code. That test is the real proof; the quick rounds on the phone show it again on a real start.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | A tapped link opens its own page, never an older one | UK5, 12 Nov 2026 | A new screen opens its own link |
| L2 | While "We've updated our terms" is open, a gym link and a check-in poster wait | R-1140 | still works |
| L3 | The card's words, its two buttons, and "Not now" = 3 days | R-942, 9 Dec 2026 | still works |
| L4 | One notice at a time on the Workout page, and this card comes before the others | R-942, A12 | still works |
| L5 | With no internet the app never says that the sign-in is lost | R-942 | The card tells the truth in the same moment |

## Gate

- Lane: Full (items 3 and 4 touch the sign-in and the saved workouts)
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find
- Critic review: fresh goldfish-critic, 27 Dec 2026: ready after its points; each one is answered in review.md
- Preview: yes: the backup card comes and goes while the Workout page is open
- No new design: no new screen and no new words, only when a card shows and which page opens
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
