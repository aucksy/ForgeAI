# The slow words check before a push gets fast, with the same answer (R-1174)

## Owner summary

Before each code push, checks run on the laptop. One of them is "Phone-test words still in the app". It has 600 seconds. On the
night of 23 to 24 December 2026 it needed 320 to 527 seconds, and on a full laptop it went over 600 and stopped three good pushes.
Each stop cost one chat about 10 minutes, and the night train waited.

| | Today | After |
|---|---|---|
| A push that changes a file in scripts/ci | 320 to 527 seconds for this one check | Two parts that run side by side, each under 300 seconds (an estimate until the first push shows it) |
| A push that changes no such file | 42 seconds | Less (measured in tasks.md) |
| What the checks refuse | - | The same (one rare exception, design.md D1: another check refuses that one) |

It costs nothing and changes nothing that a member or a gym sees. Questions for you: none.

## Mentor view

Right problem: a check that stops good work because the laptop is busy costs more than it saves. The better way is less work inside
the check, not more time for it (the main manager forbade a longer limit). What not to build: a rule that skips self-tests when
"probably" nothing changed, because a wrong guess there lets a fault through. My recommendation: build it now, alone.

## Root cause

The step grew from 3 lines (7 December 2026) to 27 lines. Each new self-test was added to this step, because the step was there, and
each one said "seconds". Nobody measured the step on the laptop, only in the cloud (56 seconds there). On Windows each start of a
program is slow (one self-test needs 1.9 seconds in the cloud and 166 on the laptop), and the 27 lines run one after another while the other checks run side by side. Stage that missed it: the build
review of each change that added a line; it had no question "how long does this step take on the laptop now". Type:
STEP-GROWS-UNMEASURED. Fix for the type: `prepush_fast.py` prints one line for each step that used more than half of its limit, so the
next chat sees it before it stops a push.

## What changes

`scripts/ci/selector_check.py`, `scripts/ci/stale_flow_words.py`, `scripts/ci/test_selector_check.py`,
`scripts/ci/test_tryout_results.py`, `scripts/ci/test_tryout_results_rounds.py`, `scripts/ci/prepush_fast.py`, `scripts/ci/test_prepush_fast.py`, `scripts/ci/test_step_reads.py`,
`.github/workflows/ci.yml`.
None of them is a phone-test tool (`PHONE_TOOLS` in `scripts/ci/land.py`), so no phone round is needed.

## Gate

- Lane: Standard
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: my find (three refused pushes of 24 December 2026, 04:27, 04:53 and 05:11; the main manager gave the repair to this chat at 05:39)
- No new design: a check on the laptop and in the cloud, no screen changes
- Critic review: 24 Dec 2026, goldfish-critic, 12 finds, all repaired in this plan (review.md)
