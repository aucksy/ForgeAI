# welcome-back-true: Welcome back shows only for an account that exists, and each of its buttons ends right (R-1291)

**Split from R-1148 on 25 Dec 2026, about 20:32 IST.** Why: R-1148 was one plan, but only a part of it is built and on main. The part that is not built now has its own card, so R-1148 says only what members really get. Nothing in this plan is proven, and nothing here is in the app.

## Owner summary

After this change, the app asks the server before it says "Welcome back". A member whose account is gone starts new and does not get stuck.

**When:** next to the other join work, before the rare data faults of R-1289.

**Questions for you:** none.

## Mentor view

Right to build: yes. A member meets it when the gym resets the account and the member installs the app again. That is rare for real members and common for testers, so the everyday join came first.

## What changes

Tasks 7.1 to 7.4 of the old plan: see tasks.md.

Goes away for users: nothing.

## Moved scenarios

- a reset test member installs the app again (owner's case F474)
- still works: Welcome back for a real account
- no internet or a server fault
- internet comes back on Welcome back
- the account is gone, but not by a reset
- a workout after the reset
- the new set-up opens the app
- the erase fails
- still works: delete my account keeps workouts
- old app updated after a reset (possible cause a)
- old data put back by phone backup (possible cause b)
- sign in on a kept phone
- use without an account
- kept phone opened by the gym's QR
- empty phone, member is on the gym's list
- empty phone, member is not on the list
- no gym has the number
- another gym has the number
- the proof is too old
- the setup cannot be saved
- reset while the app is closed on Welcome back
- still works: Verify later keeps the saved profile
- reset or erased on the welcome, came by the QR

## Root cause

What he saw (F474): a test person that the gym started again got "Welcome back" after a new install and could not go on. Stage that missed it: the plan of "Start as a new member" (F395, 17 Dec 2026). Why: it had no scenario "started again, then a new install with the phone backup", and the Preview app hid it, because its phone backup is off and the real app has it on. Type: TEST-APP-DIFFERS-FROM-REAL-APP (gap register, 22 Dec 2026). Repair for the type: each Preview link lists how the Preview differs from the real app, and this plan has a phone test with old data put back and a deleted account. Re-run on the old plan: the row "phone backup: off in the Preview, on in the real app" names the missing scenario.

The faults of D6 were found by reading, not by him.

## Gate

- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: his test (F474)
- No new design: no new page; two lines of words, one label and one error line change
- Preview: no: two lines of words, one label and one error line change; no new screen
- Critic review: done, goldfish-critic, 27 Dec 2026, 17 findings, plan repaired (review.md)
