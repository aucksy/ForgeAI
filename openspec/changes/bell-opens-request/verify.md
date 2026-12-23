# Verify: "See request" opens that person's request (live reads, 22 Dec 2026)

Deploy: forgeai-panel version d04ee303-dbe5-4792-ab22-e37720751fbe from main 123b39799, tag deploy-panel-20261222T152432Z,
done 20:55 IST. Site = dashboard-dist of CI 51090912185 (assets/index-B-gIea9C.js read live 4 times; sw.js has ONE_ALERT_TAG).
Way back: version eac57488-aa4d-4fc1-8c5d-04d00fa966bd. No database change. The owner's words are on card R-1124.
Two other tags of that hour are not deploys: 20261222T152000Z (stopped at bundling, the SDK was not installed in the
worktree) and 20261222T152306Z (a wrangler dry run runs the gate too).
Written by the build chat, not by a fresh agent (order of the starting chat: no helpers, weekly usage).
CI proof = e2e/r1124-see-request.spec.mjs and test/crm/openRequest.test.ts, green on the deployed commit (CI 51090912185);
11 pictures r1124-*.png of the same screens read one by one.

| Scenario | Proof | Result |
|---|---|---|
| Push alert, panel closed: a finished desk request | Live, Crispy Curves, 20:58 IST: the alert's address opened Today with "This request is already finished.", "They became a member.", "Open Members" | PASS |
| "Open Members" lands on the person | Live, 20:59 IST: Members opened at that person's row, marked; Back did not bring the card again | PASS |
| Push alert, panel closed: a finished online request | Live, 20:58 IST: "This request is already finished.", "They were marked not interested.", "Open Enquiries" | PASS |
| Not found | Live, 20:59 IST, an id that does not exist: "We could not find this request..." with "Try again", "Open Enquiries", "Close" | PASS |
| Owners are told | Live What's new, 22 Dec 2026: both "See request" lines | PASS |
| still works: the panel's pages | Live, 21:00 IST: Members, Enquiries, Plans, Visits, Money, Help and feedback, Today open with no script error | PASS |
| still works: join page, app links, PIN reset | Live, 20:56 to 20:59 IST: Android /j/3A9DE2 302 to Play with gym%3D3A9DE2; iPhone 200; wrong code 404; both app-link files 200 JSON on 3 hosts; PIN reset start 200 | PASS |
| A request that waits: Become a member, Ask the desk, several waiting, paid, payment open, running trial | CI only. No request waited on the test gym, and a new one needs a real phone that verifies its number with WhatsApp | CI PASS; LIVE OWED |
| No internet, failed read, finished a moment ago | CI only (browser test) | CI PASS |
| Taken back; sent twice; not sure which one; the desk touches first | CI only (unit tests) | CI PASS |

Open (tasks 5.4): the next real "Ask the desk" or "Become a member" request on Crispy Curves. Tap "See request" in the
bell: that person's row (and for a join request the form) must open, and the request must still wait afterwards.
Then archive this change.
