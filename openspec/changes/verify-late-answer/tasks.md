# Tasks

## 0. Before the build
- [ ] 0.1 A fresh critic reads plan and code (`review.md`); the plan is repaired.

## 1. Server and web (Websites)
- [ ] 1.1 `deploy/panel/phoneInbound.test.mjs`: change "emptied 5 minutes after the end of its code" to `KEEP_MS`; new: 16 minutes = proof, 18 minutes with no job = no proof and an empty box; the sum `KEEP_MS + AGAIN_MS + 10 min <= 30 min`. Red on the old server. `phoneInboundTimer.test.mjs` stays green.
- [ ] 1.2 `deploy/panel/phoneInbound.js`: design, "Server".
- [ ] 1.3 `apps/dashboard/test/crm/phoneInbound.test.ts`: a question that never ends gives `TRY_AGAIN` after 15 seconds (made-up clock); a failed fetch gives `OFFLINE`. The 17 minutes of `WhatsAppVerify.tsx` and `join-online.html` equal `KEEP_MS` (read from the 3 files).
- [ ] 1.4 `phoneCode.ts`, `WhatsAppVerify.tsx`, `join-online.html`: design.
- [ ] 1.5 `apps/dashboard/e2e/whatsapp-verify-uat.spec.mjs`: 5 new cases: PIN late in time, new gym late in time, late with no internet and then internet, a hanging question, more than 17 minutes. The old case "no asking after the code ran out" stays as it is. `selfjoin-uat.spec.mjs`: the late case at minute 26 too.
- [ ] 1.6 `docs/system-map/entities.json` and `promises.json`: 17 minutes; the privacy notice stays (30 minutes is true).
- [ ] 1.7 ADMIN_NEWS: one line, by the member-words skill.
- [ ] 1.8 One-machine run, red on the old page and green on the new one; pictures read. Then the whole run on the commit that lands.

## 2. App (Mobile)
- [ ] 2.1 The mobile chat does this half in R-1341: one unit test for each of the 4 places (the first good answer lost, the second one good), and the 15 minutes of a proof count from its making, not from the second answer. This change does not wait for it.

## 3. After the panel deploy
- [ ] 3.1 `verify.md`: every scenario, with run number and picture. Then the change is archived.

## Open from build
None.
