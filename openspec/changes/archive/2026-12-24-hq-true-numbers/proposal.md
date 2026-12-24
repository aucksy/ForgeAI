# HQ shows the true AI limits and AI cost, and tells when the nightly clean-up stops (R-1236)

Four small faults in HQ, our own office page. Gyms and members see nothing new.

What people see (only Aakash, in HQ):
- On a gym's page, an empty box for the AI Assistant's daily limit means "the normal number". Today an empty box is saved as 0, and that gym's AI Assistant stops.
- The normal number is right: 20 requests a day for a gym with no paid plan, 50 with one. Today HQ shows 50 for both. Saving only the spoken minutes gives a trial gym 50.
- System shows the whole AI cost of the month in four parts. Today it shows only the column matching, so the number is too low.
- When a part of the nightly deletion of old records fails two nights in a row, or no night came to its end for 54 hours, one line under "Needs you" says it. Today it stands only in the server's log. The privacy notice promises these deletions.

It costs nothing.

## Mentor view
Good idea, and small. The first real gyms start this week, so a wrong 0 would hit one of them on a normal support call. Not built: a warning at an amount of money. The amount is his number, and it waits for him. Not built: an email about the clean-up. It is not urgent, and HQ is opened each day.

Root cause: a number box turns "empty" into 0; a list of kinds in a sum was never read again when a new AI part came; a failure was written in a log that nobody reads.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: audit rows C-66 (FN-A5-server-hq-gate-workers-3-02, FN-B-truth-server-hq-gate-workers-a-02), D-60 (FN-L8-hq-app-04), C-24 (FN-L14-server-database-1-03, FN-L14-server-hq-gate-workers-04)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/hq-true-numbers/review.md (goldfish-critic, 24 Dec 2026 03:25, plan and code: 12 finds, all answered)
No new design: the same boxes, one list in the form of the other lists on System, one more line in "Needs you"
Preview: no: no change in the Android app
