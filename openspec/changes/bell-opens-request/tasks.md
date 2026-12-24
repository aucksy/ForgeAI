# Tasks

## 1. Admin panel, rules (apps/dashboard)
- [x] 1.1 New `apps/dashboard/src/crm/logic/openRequest.ts`: `REQUEST_KINDS`, `requestRoute`, `requestIdOf`, `findRequest`, `joinOpenStep` as design 2. Serves "Become a member opens the filled form", "Several join requests wait", "An online payment is still open". Proof: test/crm/openRequest.test.ts (red on main: the file is not there; the family test names online_join, phone_link, plan_request; pay state not known, running trial, second send, overlapping desk requests, a done alert with an open row).
- [x] 1.2 `apps/dashboard/src/crm/logic/bellGroups.ts`: remove `BELL_ANCHOR` and `bellAnchor`; update test/crm/deskAskBell.test.ts to the new rule. Serves "Ask the desk opens that person's row". Proof: that test.
- [x] 1.3 `apps/dashboard/src/crm/logic/needsYou.ts` and `ui/NeedsYou.tsx`: kind `online-join`, line "1 online join request to review" / "{n} online join requests to review", to `#needs-online-joins`, after the plan request line; arrival line "Someone sent the form to join your gym online. Open Today to see their request.". Serves "One and several", "Nobody waits". Proof: test/crm/needsYou.test.ts.

- [x] 1.4 `apps/dashboard/src/crm/ui/addressChanges.ts`: `/request/<id>` counts as Today. Serves "still works: latest from members and the tab count". Proof: test/crm/addressChanges.test.ts.

## 2. Admin panel, screen (apps/dashboard)
- [x] 2.1 New `apps/dashboard/src/crm/ui/openRequest.ts`: `openPanelRoute(route)`, `askRequest(id)`, `useAskedRequest()`. Used by ui/WhatsNew.tsx (bell list, History, old list), `LatestAlertsCard` and `ringAlerts` in ui/NeedsYou.tsx. Serves "The panel is already open on Today". Proof: e2e/r1124-see-request.spec.mjs.
- [x] 2.2 New `apps/dashboard/src/crm/ui/RequestLander.tsx` on ui/screens/Today.tsx under the page title: fresh read, "Opening the request…", landing with `landOn` and `ringRow`, the finished, not found and offline cards with the words of the proposal. Serves "Another staff member finished it", "The person took it back", "Not found", "Offline and unknown". Proof: e2e/r1124-see-request.spec.mjs.
- [x] 2.3 `data-request-row` on the rows of ui/JoinedOnlineCard.tsx, ui/DeskAskCard.tsx, ui/PhoneLinksCard.tsx, ui/PlanRequestsCard.tsx; `open` on JoinedOnlineCard with a fresh payments read and `joinOpenStep`. Serves "A paid join opens Approve", "Confirm number and Review open their row", "No internet". Proof: e2e/r1124-see-request.spec.mjs.
- [x] 2.4 `apps/dashboard/src/crm/CrmApp.tsx`: case `request` draws Today with the id; Today puts "/" in the address. Serves "Push alert, panel closed". Proof: e2e/r1124-see-request.spec.mjs opens `/#/request/<id>` cold and reloads.
- [x] 2.5 `apps/dashboard/src/crm/lang/hinglish.ts`: a twin for each new sentence. Proof: test/crm/openRequest.test.ts reads each twin.

## 3. The alert with the panel closed (apps/dashboard)
- [x] 3.1 `apps/dashboard/public/sw.js` `pushNotice`: route "/" and tag `mettleup-alert-<uuid>` gives `/request/<uuid>`. Serves "Push alert, panel closed", "Push alert, panel open", "A summary alert". Proof: test/crm/webPush.test.ts (alert, digest, test alert, a bad id).

## 4. Words for the gym (apps/dashboard, deploy/panel)
- [x] 4.1 `apps/dashboard/src/crm/logic/whatsNew.ts`: 2 lines in the ADMIN_NEWS entry `2026-12-22` (moved there from `pending-see-request` for the second panel deploy of that day): "In the bell, \"See request\" now opens that person's request. You no longer have to look for it on Today." Proof: test/crm/whatsNew.test.ts.
- [x] 4.2 `deploy/panel/helpArticles.js`: article bell-to-do-list says what the tap opens; article needs-you-alerts names the online join requests. Proof: deploy/panel/helpArticles.test.mjs.

## 5. Proof and live
- [x] 5.1 e2e/r1124-see-request.spec.mjs: both kinds on a phone and a computer, two waiting, paid, payment still open, finished, taken back, not found, offline, cold address, nothing saved by the tap; pictures r1124-*.png. Proof: CI run 50989842268, 11 pictures read. "Taken back" is proven by test/crm/openRequest.test.ts (same card as "finished"), not by the browser test.
- [x] 5.2 Push land/r1124-see-request (tip line `Phones-skip:`), read CI, regressions of the impact map green. Proof: CI 51086369589 (landed as 123b39799), CI 51090912185 on main, all green.
- [x] 5.3 Deploy deploy/panel from main; dated live read of https://app.mettleup.fit/sw.js and the page's build. Proof: verify.md (22 Dec 2026 20:55 IST, tag deploy-panel-20261222T152432Z).
- [ ] 5.4 Live proof on the test gym Crispy Curves with own test requests, cleaned up after; screenshots. Proof: verify.md. Finished and not-found requests are proven live; a WAITING request is owed (needs a real phone that verifies with WhatsApp).
- [ ] 5.5 Fresh agent writes verify.md; docs/system-map rows of the touched features; archive. Proof: verify.md with PASS rows.

## Open from build
