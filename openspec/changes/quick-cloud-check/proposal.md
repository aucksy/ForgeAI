# The quick checks before a push run in the cloud (F614)

## Owner summary

Your words, 24 Dec 2026: "if you do believe the quick cloud checks will be faster, go ahead ... if you can decrease the load
on the laptop, I'm happy. It's just that it should be faster."

Before a chat uploads its work, about a dozen quick checks run on your laptop, one chat at a time. On 24 Dec one upload took 10
minutes in the middle case, and 25 at the longest. Now a chat can send its work to a cloud machine first. The machine checks it,
and the real upload then skips the same checks on the laptop.

| | Today | With the cloud check |
|---|---|---|
| Where the checks run | Your laptop | A free cloud machine |
| The checks alone | Most of the wait on a full laptop (not timed alone) | 53 seconds; 2.6 minutes when a JavaScript test changed |
| The whole way, from start to uploaded | 3 to 25 minutes, 10 in the middle | Not measured yet. It sends two times. With the slow sending of 24 Dec it would be about 6 to 16 minutes, so not faster |
| When the cloud gives no green answer | - | The laptop checks, as today |
| Work that goes straight to the main code, and releases | Your laptop | No change: your laptop |

So the cloud check alone takes the load off the laptop, but it is faster only when the sending is fast too. The sending took 2.5
and 6.8 minutes in the two real uploads, because of a separate fault of git on this laptop. A faster way to send is on trial now,
and the cloud check uses it.

No member, gym owner, staff member, trainer or visitor sees anything of this. It costs Rs 0. It is a trial: a chat that uploads
in the old way gets the old checks. Questions for you: none.

## Mentor view

Right problem: five chats wait in one line for one full laptop, and he uses the laptop for streaming. Moving the checks is better than
removing some, because each of them once caught a fault that cost a whole cloud round.
Simpler ways that I looked at: no check before the upload (the old fault comes back: seconds of checking found only after a long
round); a faster laptop check (it still loads the laptop).
What not to build: a cloud check for main and releases (nothing checks those again before they count), and automatic landing from the
check branch (the laptop guards would not see that push).
Risk: a wrong "already checked" answer. So a proof counts only for the same commit, the same starting point and the same kind of
branch, and the full build check still runs before anything reaches the main code.
Honest limit: the checks were only a part of the wait. The sending is the larger part now, and this way sends two times.
If the measured day is not faster, chats go back to one upload; nothing has to be undone.
My recommendation: build it as a trial, and measure it for one day before it becomes the rule.

## Agreed-behaviour lock

- "if you do believe the quick cloud checks will be faster, go ahead" (chat, 24 Dec 2026, 17:38): the cloud check exists, and each upload is measured.
- "if you can decrease the load on the laptop" (the same message): with a green check no step runs on the laptop.
- R-993 (11 Dec 2026): a commit is checked before it goes to land/. This stays.
- R-1222 (23 Dec 2026): a crashed check never lets code reach main. This stays.

## What changes

- New: `scripts/ci/quick_check.py`, `scripts/ci/test_quick_check.py`, `.github/workflows/quick-check.yml`.
- Changed: `scripts/ci/prepush_fast.py`, `scripts/ci/behind_main.py`, `scripts/githooks/pre-push`, `.github/workflows/ci.yml`, their tests,
  `docs/LANDING.md`.
- Roles: none of member, owner, staff, trainer, HQ. Only the chats that build. Nothing that users see goes away.

Out of scope: pushes to main and releases; the laptop's own copy of the hook (it is outside this repository, and the trial works
without its new version); the git store on the laptop; which phone tests run.

## Not proven yet

- A real second push to land/ that uses a proof. The real hook gave the right answer for that commit, but nothing was sent.
- A cancelled run in real life, and no internet in real life. Both have tests only.
- A fully green cloud run of a change that holds a JavaScript test. In the red run the install and one good test worked.

## Gate

- Lane: Standard
- Chat: a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217
- Source: new work
- Owner yes: "And yes, if you do believe the quick cloud checks will be faster, go ahead, man, because I also need my laptop for game streaming these days. So if you can decrease the load on the laptop, I'm happy. It's just that it should be faster." (24 Dec 2026, 17:38 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Owner yes for part 5 (the gym panel in the quick check): "Yes for all your recommendations - will test things later" (26 Dec 2026, 08:25 IST, chat "Needs you", question 17)
- No new design: a tool for our own work, no screen changes
- Preview: no: nothing in the Android app changes
- Critic review: goldfish-critic, 24 Dec 2026, 10 finds, all answered in review.md; 1, 2, 3 and 10 repaired in the code or tests
