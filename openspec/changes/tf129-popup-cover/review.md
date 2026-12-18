# Review: tf129-popup-cover

goldfish-critic, 18 Dec 2026 (fresh, read-only): 2 A, 4 B, 3 C. Every find answered below; the plan and the flows
are fixed where it says "fixed".

| # | Grade | Find | Answer |
|---|---|---|---|
| 1 | A | The nightly INV-f steps get no CODE, so the reopen step would open mettleup://j/undefined. | Fixed: run-device-qa.sh passes `-e CODE="$ci_code"` to every INV-f step (task 1.3). |
| 2 | A | "Stay at" is the switch screen's last line, below the edge on the QA phone; a `when: visible` never scrolls; the 15 s wait can end before a slow lookup. | Fixed: when the Quiet join screen is not there, the flow scrolls to "Stay at" (optional, 20 s, which also waits out a slow lookup), then taps it. |
| 3 | B | Nothing makes either new branch run, so neither is proven; Standard would need a fail-before test. | Partly accepted. The robot's phone runs of every flow that uses the changed sub-flows prove "still works". The banner case is proven only when a real banner covers the gear again; a dedicated part (u501_push before a Settings open) is a follow-up for the faulty-tests chat, not built here (Lane Light, its call). |
| 4 | B | The new "Leave gym" step does not scroll, misses "Cancel order and leave" / "Leave anyway", and does not wait for "Join your gym". | Fixed: scroll to any of the three buttons, tap it, wait up to 30 s for "Join your gym" (as brand-theme.yaml and checkin-f3.yaml). |
| 5 | B | The shared step sits behind about 60 flows, not 15. | Fixed in the impact map: 15 direct callers, plus every flow through sub-settings-page.yaml and sub-leave-gym.yaml (about 60); flows_to_check.py picks them all for the robot's phone runs. |
| 6 | B | A late pop-up can cover controls in later parts too; the runner can act between parts. | Fixed: before the INV-f parts, run-device-qa.sh opens and closes the notification shade, which turns a pop-up into a plain notification. |
| 7 | C | One row mixes 2 faults (flow-timing and part-leans-on-earlier-part). | Kept as one incident, one row (TF-129, flow-timing: the cause that started it); its "what" names the INV-f knock-on. The cause list is the faulty-tests chat's decision. |
| 8 | C | "The swipe moves nothing" is not proven: below the header the feed can scroll. | Fixed: the comment and the still-works scenario say the swipe at most scrolls the feed a little; the gear never moves. |
| 9 | C | xc-sub-settings-open.yaml still says "Same behaviour". | Left: that copy is frozen on purpose for the phone-conditions run ("so a change to the phone test parts never moves these flows"), and no gym message is sent there. |
