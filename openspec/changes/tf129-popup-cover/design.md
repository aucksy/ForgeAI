# Design: tf129-popup-cover

## Decisions

| # | Decision | Why | Not chosen |
|---|---|---|---|
| D1 | Push the banner away with a swipe up from 12% to 2% of the screen height, right before sub-settings-open.yaml taps the Settings gear, every time (no "is a banner there?" check). | The banner can arrive at any moment (the push sender runs every minute, plus Firebase delay; in run 50184139090 about 3 minutes after the message), so a check earlier in the flow can miss it. Maestro may not list System UI text, so a "when visible" test on the banner is not reliable. With no banner the swipe at most scrolls the feed below the header a little; the gear in the header never moves. Between parts the runner also opens and closes the notification shade before INV-f (critic 6). | Waiting for the banner to time out (it stayed 3 minutes); adb alone (it cannot act in the middle of a flow); changing the app (R-501 wants the pop-up). |
| D2 | checkin-f1.yaml first waits up to 15 s for the Quiet join screen (id join-quiet); when it is not there, it scrolls to "Stay at <old gym>" (the switch screen's last line; 20 s, optional), taps it, leaves the old gym through sub-leave-gym.yaml (scrolls to "Leave gym", "Cancel order and leave" or "Leave anyway", taps it, waits for "Join your gym"), and opens mettleup://j/${CODE} again; run-device-qa.sh passes CODE to every INV-f step (critic 1, 2, 4). | One red part (INV-e) must not make the next part red. The phone's gym lives on the phone and the server; only "Leave gym" clears it. mettleup://j/ is the link sub-join-link-quiet.yaml already reopens. | Tapping "Switch to" (a different path with its own verify step; F1 tests the plain join); clearing app data (every later part needs the signed-in phone). |
| D3 | The fault row is WRONG_TEST with the cause flow-timing ("a phone flow tapped or read before the screen settled"). | The app behaved as R-501 says; the screen changed under the tap. The framework's cause list stays as it is (F406 decisions are the faulty-tests chat's). | A new cause key (a framework change). |

## Impact map

| Where | What it touches | Still works |
|---|---|---|
| The 15 flows that call sub-settings-open.yaml, plus every flow through sub-settings-page.yaml and sub-leave-gym.yaml (about 60 flows; flows_to_check.py picks them all) | One swipe at the top of the Profile page before the gear tap | They still open Settings and scroll to its top: "Scenario: still works: opening Settings" |
| The INV-f parts (f1 to f3) and uat_flow uatr781j, which also runs checkin-f1.yaml (run-device-qa.sh R-781 part, which already passed CODE) | The new start: the 15 s wait and the "Stay at" branch | With no old gym the branch never runs: "Scenario: still works: a check-in join from no gym" |
