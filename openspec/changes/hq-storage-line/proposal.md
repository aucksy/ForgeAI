# hq-storage-line

## Owner summary
**You asked:** tell me early when our storage gets full.
**My view:** right problem, small work, no database change. HQ already shows the size on the System page, but only when somebody opens it.
**What changes:** HQ checks every hour how full our storage is. At 60% and at 80% you get one line under "Needs you" and an email. You also get them when the check itself stops working. Nobody else sees anything.
**Cost:** Rs 0. **Risk:** low.

### Who sees what
| Who | Sees | Can do |
|---|---|---|
| Aakash | One line in HQ and an email that says "HQ has a new line for you" | Ask for more space in good time |
| Owners, staff, trainers, members | Nothing new | Nothing changes |

### Other side
| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| Storage passes 60% or 80% | Aakash | A line in HQ | Email | Line: within about 1 hour. Email: usually 3 to 10 hours, because GitHub starts the watch late |
| The check stops working | Aakash | A line in HQ | Email | Line: about 3 hours. After that the email: usually 3 to 10 hours more, because GitHub starts the watch late |

No question for you.

## Mentor view
The step to more space should be a calm choice, made in good time. The simplest way is the way our other alarms go. Not to build: charts, a forecast, a page.

## Agreed-behaviour lock
- An alarm at 60% and again at 80%, by the way our alarms already go, and it also says when the check could not run (main manager's order, 23 Dec 2026).
- The email never says what the line is about (main manager, 23 Dec 2026).

## Roles and surfaces
HQ only. Out of scope: any database change, the panel, the apps. Removed or hidden: nothing.

## Gate
Lane: Standard
Chat: 11d67284-c9be-4198-8f6c-df36abea49a8 (the Admin chat; plan written by its helper, 23 Dec 2026)
Source: new work
Critic review: goldfish-critic, 23 Dec 2026, two rounds, ready after changes; all answered in review.md
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Live yes: "YES" (Aakash, Websites chat, 25 Dec 2026, 18:10 IST) to the question "May the next gym panel go live?", with the changes listed in it. Taken as pick A: Saturday 26 Dec 2026, after 22:00, only if the last whole run is green.
Needs his own yes later: the HQ deploy (NOT GIVEN yet)
No new design: one more line in a list that exists, and one line on the System page
Preview: no: no change in the Android app
