# Alerts that fail are seen (R-1234, F567 and F568)

When the gym server cannot make an alert (a bell line for the gym, a pop-up for a member), it saves the payment or the message and goes on. That is right.
But it told nobody: the reason went to a log that nobody reads. The same for the pop-ups on members' phones: when Google refuses our key, all of them stop, and
nobody is told. After this change HQ shows both, and Aakash gets one short email.

What people see: Aakash sees a line in HQ, "Needs you", and one email a day at most about failed jobs, and one email when pop-ups stop. Gyms and members see
nothing new. They get a broken alert back in a day instead of never.

## Mentor view
Good idea, and small. The first real gyms start this week, so a fault in one of 43 functions shows now or in months. The cheap way is to write each
failure down in one place, not to make each alert "try again": a fault in the code fails again also the second time. No screen for gyms: they cannot repair it.

Root cause: each function hides its own error, so that a payment is never lost because of an alert. "Do not stop" was built, "tell somebody" was not.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: audit rows FN-L16-server-database-3-01, FN-B-run-server-database-2-b-01, FN-L16-server-database-2-03 (D-06), FN-B-run-phone-shop-2-a-01, FN-B-run-panel-logic-2-a-02
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/failed-alerts-are-seen/review.md (fresh helper, 24 Dec 2026 02:24, plan and code: 2 must-fix and 9 more, all answered)
No new design: one line on HQ's "Needs you" page, and a small list on HQ's "System" page that shows only after a failure
Preview: no: no change in the Android app
