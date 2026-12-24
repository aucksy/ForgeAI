# data-holds-full-phone: a delete, a repair or a full phone never leaves saved data half done (audit C-67, D-87, D-14; C-46 is already repaired)

## Owner summary

**Your words (23 Dec 2026):** "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md."

**My view:** do the two small repairs (deletes and failed reads) and one true sentence in Settings. Each fault is rare, but a member cannot undo it. The early warning for a full phone is not in this change, because you asked for a picture first.

| # | Today | After |
|---|---|---|
| 1 | If the app closes in the middle of deleting a workout, the workout can stay without its records, or go while its records are not worked out again | The delete and its records happen together, or not at all |
| 2 | If the app closes right after a backup came back, or while it works out records again, exercises can stay without records | The old records stay until the new ones are ready, and what is left is done at the next start |
| 3 | If the phone cannot read one small note at a bad moment, the app can move the times of imported workouts by 5 hours 30 minutes, or import a workout twice | The app changes nothing and tries again at its next start |
| 4 | On a full phone, Settings can still say that the workouts are saved, while the newest ones are not in the account | Settings says that the phone is full and what to do |

**Already repaired in the next app version, so not planned again:** an old phone that sends back a poorer copy (C-46), and the workout that was too long for the account (part of D-14).

**New words, one line in Settings, under "Signed in as":** "Your phone's storage is full, so your newest changes are not saved to your account yet. Free some space on this phone, and MettleUp tries again by itself."

| Who | Sees | Can do |
|---|---|---|
| Member with enough space | the same as now | the same as now |
| Member with a full phone, signed in | the new line in Settings | free some space; the app tries again by itself |
| Member with an older app | the old behaviour until the app updates | update the app |
| Member with an iPhone | the same as on Android | the same as on Android |

| When | Who must know | What they see | How fast |
|---|---|---|---|
| A member deletes a workout | the member's account copy | the workout goes there too, as now | at the next copy, some seconds with internet |
| A phone is full | the member | the line in Settings | at the end of the copy, also while Settings is open |

**Questions for you:** none.

## Mentor view

- **Is it the right problem?** Yes for deletes and failed reads: the loss is for good and nobody is told. All are rare (P3). Nothing here is P0, P1 or P2, so it goes into the next app batch and does not hold a release.
- **Smallest repair:** no new screen, no new card, no server change. The deletes use the database's own "all or nothing". Records that must wait use the waiting list that the app has. The failed reads mostly lose a few words of code.
- **Is the full-phone part worth it?** Only half. A workout that cannot be saved already gets a clear line at the top of the screen. The silent part is Settings, which says "saved" when it is not true. That is worth a repair. An early line ("almost full") is nice, not urgent, and you put its look on hold on 9 and 10 Dec, so it is not built here.
- **What we do not build:** the warning for Android's own 25 MB phone backup (my estimate: a member needs some thousands of workouts to reach it), the warning at 80% of the account's space, a note to members that a repair moved a workout, and faster first starts after an update. All are P4.
- **Why a new plan?** The older plan saved-data-safe holds the first two repairs as tasks 3.1, 3.2 and 6.1. They were never built. They move here, with 9 more places of the same kind, and stronger: a close between a delete, an edit or a restore and its records is covered too.
- **Cost:** no money. Risk: deletes and records touch every member, so the lane is Full.

## What changes

Member app only (Android and iPhone share the code): deletes, record repairs, the undo of a restore, small steps of routines and imports, the removal from Health Connect, reads of "done" marks, one line in Settings.

Goes away for users: nothing.

Not in this change: the early line for a phone that is almost full. It waits for your look at a picture (R-947).

Out of scope: the watch, the gym panel's browser storage (R-947 panel part), the phone's own backup by Android, clip storage (R-947 switch), the coach (it is switched off; the new test names its one unsafe step so that it is repaired before it is switched on).

Roles: member. Owner, staff, trainer and HQ see no difference.

## Root cause

The audit found these by reading the code; no member reported one. The stage that should have caught them: tests. Each delete and each repair had a test for "it works" and none for "it stops half way" or "the read fails". Why: no rule asked for it. Types in the gap register: UNREAD-AS-EMPTY (a repeat) and a new type HALF-DONE-WRITE. The fix of the stage: two tests that read every source file (tasks 1.1 and 1.2). A new unsafe place makes them red. What they can see: 13 places on the code of today (5 with several writes, 8 with records outside the one safe way) and the failed reads. They do not see a wrong order or a call that ends in another file; tests on a real database prove those (task 1.3). Plan gap found by the critic on 24 Dec 2026: the first version of this plan said that the edit of a workout works its records out inside its transaction; the code does it after the commit.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | A delete is never "failed" when it worked, and a records problem never blocks a delete | HI-12, 9 Oct 2026 | A workout delete is all or nothing |
| L2 | A repair that fails never stops the app from opening | start-up rules, Oct 2026 | A failed read changes nothing |
| L3 | The warning screens wait for the owner's yes on a picture | R-947, 9 and 10 Dec 2026, START-HERE.md | not built here (design D5) |
| L4 | The backup line names the true reason | R-942, 9 Dec 2026 | Settings tells the truth on a full phone |
| L5 | Clips stay as they are (switch off) | R-947, 10 Dec 2026 | still works: exercise clips |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (audit of 21 to 26 Nov 2026, read again in the code on 24 Dec 2026)
- Critic review: a fresh critic, 24 Dec 2026, 12 finds, all answered in review.md
- Preview: no: one line of words in Settings on a full phone; all else is not visible
- No new design: the words stand in a place that exists today (the line under "Signed in as"), with the same look
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
