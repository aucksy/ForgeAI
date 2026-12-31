# An email when somebody waits for MettleUp (R-1233, F565)

A gym asks for help, a visitor asks for a demo, a new gym starts, or a gym says that it paid. Today Aakash sees it only while HQ is open in a tab. The
website tells the gym "we will call you soon", so it can wait for days. After this change HQ sends him one short email.

What people see: Aakash gets an email "MettleUp HQ: 1 help question waiting for your reply" with a link to HQ. At most one an hour, and none from 10 pm
to 8 am: the night comes in one email at 8. New feedback alone sends no
email; it stands in the next one. Gyms and members see nothing new; they get their answer sooner.

## Mentor view
Good idea, and now is the time: the first real gyms come this week, and a first question without an answer loses a gym. An email costs nothing and
needs no app. A phone pop-up for HQ needs a new sign-up of his phone for alerts; the email gives the same with far less. No setting for the hours: one
person reads it. If the hours are wrong for him, they are two numbers in one file.

Root cause: HQ's alerts were built in the page (a tab must be open), and nothing on the server looked at what waits.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: audit row FN-L14-hq-app-08 (C-10)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/hq-mails-what-waits/review.md (fresh helper, 24 Dec 2026 02:03, plan and code: 2 must-fix and 8 more, all answered)
No new design: one line of words changes on HQ's "Needs you" page
Preview: no: no change in the Android app
