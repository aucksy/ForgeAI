# A crashed push check never lets code reach main (R-1222, F552)

## Owner summary

Before each code push, a quick check runs on the laptop. On 23 Dec 2026 it crashed two times on a full laptop, and each time
it said "push allowed". So app code could go straight to the main code with no check. No bad code went in.

| Push | Today, when the check crashes | After |
|---|---|---|
| To main | The push goes on | The push stops: "run it again" |
| To a land/ or lab/ branch | The push goes on | The same, with a clear warning. The cloud runs all checks before anything reaches main |

It costs nothing and changes nothing that a member or a gym sees. Questions for you: none.

## Mentor view

Right problem: a lock that opens when it breaks is not a lock. The better way is to stop only the push that nothing else checks
(main), because a full laptop must not hold up all four chats on their own branches, where the cloud checks everything again.
What not to build: retries inside the hook, or a second hook. My recommendation: build it now, alone.

## Root cause

The first version (R-993, 11 Dec 2026) chose "a broken hook must never trap work" for every push. That was right for a branch and
wrong for main. Stage that missed it: the plan of R-993, which had no row for "the check itself fails". Type:
CRASH-MEANS-YES (a guard that fails answers "allowed"). Fix for the type: the answer to a crash is decided by one function
that knows where the push goes, and each way to crash has a test. Three more places of the same type in this file: the folder
step that fails returns "allowed" on main; a slow clean-up of the folder turns a finished check into a crash; a crash of the
try-out's check mode (`--ci-steps`) ends green.

## What changes

`scripts/ci/prepush_fast.py`, its tests, one paragraph in `docs/LANDING.md`.

Not in this change, it needs his yes (a hook on this laptop): the first line of the laptop's own hook, `D:/Brain/tools/githooks/mettleup/pre-push`,
says "allowed" when git cannot name the folder. The exact new line goes to the main manager for the yes list.

## Gate

- Lane: Standard
- Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
- Source: my find (the main manager chat and Admin Panel chat saw the crash at 18:22 and 18:32 on 23 Dec 2026)
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- No new design: a script on the laptop, no screen changes
- Critic review: 23 Dec 2026, goldfish-critic, 9 finds, all answered in review.md and in this plan
