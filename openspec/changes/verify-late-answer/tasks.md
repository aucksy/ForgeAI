# Tasks

## 0. Before the build
- [x] 0.1 A fresh critic reads plan and code (`review.md`, 26 Dec 2026); the plan is repaired.
- [x] 0.2 A second short read by a fresh critic (`review.md`, 26 Dec 2026, 11 finds); the plan is repaired. No third read is needed.

## 1. Server, HQ and web (Websites)
- [x] 1.1 `deploy/panel/phoneInbound.test.mjs`, red on the old server first. Plain numbers, no import of `KEEP_MS`:
  - message in minute 0, job at minute 16, question at minute 16.5: the proof comes (the old job empties it at minute 15);
  - message in minute 0, first question at minute 18, no job: "verified" with no proof, and the box is empty (the old server gives a proof);
  - `pin`: message in minute 0, question at minute 9: proof; at minute 11: no proof;
  - `start()` of another person empties a box of minute 18; when that part fails, the start still answers 200;
  - two questions in the same moment at minute 17 and at 17 minutes 1 second: a proof that was made stays;
  - 17 + 2 + 10 is not more than 30.
  The old test "emptied 5 minutes after the end of its code" changes to the new time. `phoneInboundTimer.test.mjs` stays green.
- [x] 1.2 `deploy/panel/phoneInbound.js`: design, "Server".
- [x] 1.3 `deploy/hq/cleanupWatch.js` with its test: a box of 61 minutes = old; a box of 59 minutes and an empty box = not old. Design, "HQ".
- [x] 1.4 `apps/dashboard/test/crm/phoneInbound.test.ts`: a question that never ends gives `TRY_AGAIN` after 15 seconds (made-up clock); a body that never ends too; a failed fetch gives `OFFLINE`; the times in `WhatsAppVerify.tsx` and `join-online.html` are 17, 10 and 2 minutes, the same as in `phoneInbound.js` (read from the 3 files).
- [x] 1.5 `phoneCode.ts`, `WhatsAppVerify.tsx`, `ForgotPin.tsx`, `SignInForms.tsx`, `join-online.html`: design.
- [x] 1.6 `apps/dashboard/e2e/whatsapp-verify-uat.spec.mjs`, new cases, each on "Forgot your PIN?" and on "Set up a new gym" where the row says both. The old case "no asking after the code ran out" stays as it is.
  - back late, message in time (both);
  - the question that crosses the end: it leaves 0.1 second before the end, "waiting" comes 0.2 second after it, then the late question brings the proof (both);
  - the first late answer is lost, the second one brings the proof; once with the page open, once after `focus` and `visibilitychange` in the same moment;
  - "too_many" in the late time stays after 5 seconds;
  - a new start with its first answer held back: the new card shows, "This code has run out" is gone (both);
  - "Use a different number" while a start hangs: the buttons work at once (both);
  - late with no internet, then internet;
  - a question that hangs, and a return to the page in the middle of it: a new question leaves at once;
  - a tap on "Verify with WhatsApp" while the late question runs, the old good answer comes first: the next card with its save button (both);
  - the same tap with no internet: the card with the button stays, and a good old answer still opens the next card (both);
  - the new code is there already, then a late answer for the old code: nothing changes;
  - 18 minutes after the end (new gym) and 11 minutes after the end (PIN): "This code has run out", 0 questions.
- [x] 1.7 `apps/dashboard/e2e/selfjoin-uat.spec.mjs`: the case of line 405 (page loaded new) at minute 26 too; the late question never reached the server and then a return after 3 minutes; the page stays open: a 503, a lost answer, then the proof; no late answer: 2 minutes of questions, then none, and the words again after a reload; "Time ran out" back during a new start; a real "expired" and then a return: 0 more questions; the old good answer before the answer of a new start (good and failed): the green tick alone, 0 more questions; a return 18 minutes after the end: "Time ran out", 0 questions. The hidden-page case (line 380) stays.
- [x] 1.8 `docs/system-map/entities.json`: 17 and 10 minutes. `docs/system-map/promises.json` lines P-A7-legal-2-01 and P-A7-phone-watch-1-60: the proof stays 2 minutes more, at most about 12; the number that nobody fetched at most 29. The privacy notice stays.
- [x] 1.9 ADMIN_NEWS: the text of the design, through the member-words skill.
- [ ] (27 Dec 2026: run 51992887153: new page 113 of 113 green, old page 30 of 33 new cases red; 11 pictures read. Open: the whole run) 1.10 One-machine run: the new cases red on the old page, green on the new one; pictures read. Then the whole run on the commit that lands.

## 2. After the panel and HQ deploy
- [x] 1.11 After the first `verify.md` (27 Dec 2026): `apps/dashboard/public/join-online.html` drops a start when another number stands in the box; tests for it in `apps/dashboard/e2e/selfjoin-uat.spec.mjs`; "verified" with no proof on both pages; the 5 seconds measured in `apps/dashboard/e2e/whatsapp-verify-uat.spec.mjs`; two nights with a stuck number in `deploy/hq/hq.test.mjs`.
- [ ] 2.1 `verify.md`: every scenario, with run number and picture. Then the change is archived.

## Later, not in this change
- A start that hangs has no time limit. An end after 15 seconds can lead to "too soon" when the server did take the start, so it needs its own plan.
- HQ can miss a stopped 10-minute job in a narrow case.

## Open from build
None.
