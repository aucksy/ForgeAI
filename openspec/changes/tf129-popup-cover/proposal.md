# tf129-popup-cover: phone tests get past the gym message pop-up (TF-129)

## Owner summary

Last night's phone test round went red in one piece, but the app was right. The test sends a gym message, and the
app shows it as a pop-up at the top of the screen, as it should. The pop-up stayed for minutes and covered the
Settings button the test taps next, so the test stopped before it left the gym. The next test then started while the
phone was still in that gym, so it went red too. After this change the tests push the pop-up away first, and a test
that finds the phone still in an old gym leaves it before it starts. Nothing changes for members, owners or staff.

## Mentor view

Right fix, right size. The pop-up is the app keeping its promise (R-501: a gym message pops up), so the test must
live with it, not the app. Fixing it once in the shared "open Settings" step protects all 15 tests that use it, not
only the one that went red. Making the check-in test leave a gym left over from an earlier part stops one red part
from turning the next four red. Do not slow the tests down with long waits: the pop-up can come at any time.

## Root cause

Stage that missed it: the phone-test flows (QA). The INV-e flow sends a gym message and then opens Settings through
the shared sub-flow sub-settings-open.yaml. R-501 makes that message pop up as a heads-up banner over the top of the
screen; in nightly run 50184139090 it was still there 1 to 3 minutes later, over the Profile page's Settings gear.
The flow tapped the gear, hit the banner, and stopped before "Leave gym". Then INV-f1 opened another gym's link
while the phone was still in "QA Inbox Gym", got the "Switch to" screen instead of the Quiet join screen, and F1 to
F3 went red. No app, flow or server code changed since the green round 49954309278: the banner's timing decides it.
Gap type: a test did not expect the app's own on-purpose pop-up, and one part leaned on the previous part's clean-up.

## What changes

- apps/mobile/qa/sub-settings-open.yaml: before the gear tap, an upward swipe at the top of the screen pushes any
  pop-up banner away (with none, it moves nothing: the Profile header never scrolls).
- apps/mobile/qa/checkin-f1.yaml: on the "Switch to <gym>" screen, scroll to and tap "Stay at <old gym>", leave the
  old gym in Settings, and open this gym's link again, so F1 always starts from no gym.
- apps/mobile/qa/run-device-qa.sh: every INV-f step gets the gym code (CODE), and before the INV-f parts the runner
  opens and closes the notification shade, which turns a left-over pop-up into a plain notification.
- The fault log (docs/qa/test-faults.jsonl) and the time-lost table get the TF-129 row.

## Gate

- Lane: Light
- Source: my find (nightly 50184139090, F406 faulty-test work, 18 Dec 2026)
- Chat: 57770703-8780-44b6-9006-ae1f525e0729
- Critic review: done (review.md: goldfish-critic 18 Dec 2026, 2 A, 4 B, 3 C; every one answered, 7 fixed)
- Preview: no: test flows only; nothing a member sees changes
- Owner yes: "Man, I need this testing framework ready as soon as possible, so you don't have to wait for me to start builds and all. Just do it. Just get it done." (17 Dec 2026, evening IST, chat 934d14cf-54bc-4a3a-b0ea-42336fae3446; item 117 decisions delegated to Claude, decision 39)
- No new design: no screen changes; phone-test flows, the test runner and the fault log only
