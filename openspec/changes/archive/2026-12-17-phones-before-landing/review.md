# Review: phones-before-landing

Critic: goldfish-critic (fresh, extra high effort), 16 Dec 2026. It read the change folder, the flaky-fence change,
the system map and the code (land.py, flows_to_check.py, phone_gate.py, nightly.py, qa_dispatch.py, the 6 workflows).
Result: 5 A, 9 B, 4 C. Checked and correct by the critic: the 3 run-name edits give exactly the titles the robot
matches; titles without a key are unchanged for the nightly and qa-autostart; the 21 trial names and files match
ios.yml; no file conflict with flaky-fence.

## A (fixed in the plan before the build)

| # | Finding | Decision and where it is in the plan |
|---|---|---|
| A1 | ios.yml refuses ios-r862-help with ios-gate-qr unless ios-share-r858 is named (R-1060); the robot's trial would be red with no fix | `ios_list` adds ios-share-r858 (task 1.2, design decision 10e, test 1.5 #11) |
| A2 | test_r874_test_guards.py pins `["ios-gate-qr"]` for step-ios-numpad-close.yaml; the 21-name map adds ios-r866 | task 1.6 changes the expectation to `["ios-gate-qr", "ios-r866"]` |
| A3 | the key changed on any docs or card push and on edits near the branch's lines (patch-id counts context) | key = patch-id of `git diff -U0` over code paths only (design decision 3, code `change_key`, test 3.4 #11 with a near edit and a docs commit) |
| A4 | no way past a phone red that is not the branch's fault; a silent endless wait | `Fixes red:` and `Phones-skip: <reason>` pass the gate, logged; `phones_wait` joins the 24-hour stuck list (decision 7, code, test 3.4 #15, LANDING.md) |
| A5 | spec and impact map named a test file no task makes | renamed to test_flows_gate.py and test_land.py |

## B (fixed in the plan)

| # | Finding | Decision |
|---|---|---|
| B1 | a red canary cancels the whole Android run; the robot read it as a cancel and restarted a 2-hour run | a cancelled run with a failed job is red (`failed_jobs`, `red_ids`; test #16) |
| B2 | `(\S+?)` broke hand trials typed with spaces | `(.+?)` (task 2.6, test 1.5 #10) |
| B3 | the robot accepts a re-run pass; the release check wants first tries | kept: a re-run is only for runner faults; a pass on a re-run is written FLAKY in the robot log (test #17); the release check still needs its own first-try runs on the release commit |
| B4 | the nightly saw journeys runs on main only | nightly.py also reads journeys runs going on any branch (task 2.7 with its test) |
| B5 | times too low; a slow plan could push a robot run past 30 minutes | honest times in the owner summary (whole round about 2 hours, iPhone Mac build 45-60 minutes); a 12-minute plan budget per robot run (`PLAN_BUDGET_S`) |
| B6 | the Plus flows in `flows` could widen the release scope (`*plus*` area) | the Plus flows count only for `ios`, never in `flows` (task 1.3e, test 1.5 #4) |
| B7 | a fake `git` without `**k` raises in `state()` | the tests say `def fake_git(*a, **k)` |
| B8 | the UAT might start no run, proved only the cancel path, and left a comment in app code | UAT uses the phone-test file p1-plates.yaml (part p1 alone, checked first with `--json`), a real failing step, then the fix; only a test-file comment lands |
| B9 | a hand trial and the robot's trial cancel each other | LANDING.md says not to start trials by hand on land/ branches |

## C (later work, not in this change)

- C1: GitHub may not start land.yml on the end of a run the robot itself started (token and 3-level chain rules); the
  30-minute timer is the guaranteed path. Task 6.3 records which event really started the robot.
- C2: robot runs on every push and phone-run end could approach the token's 1,000 API calls an hour with about 10
  branches; watch the robot logs; faster-check can batch.
- C3: test 1's "line that is only ]" now says `.strip()` (fixed, it was one word).
- C4: a push between the robot reading the branch and starting a run labels new code with the old key; the next robot
  run cancels it (time only, never a wrong landing: the old key is no longer the branch's key).
