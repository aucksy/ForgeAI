# Tasks

## 1. Server (deploy/panel, deploy/hq)
- [x] 1.1 `deploy/panel/aiMatch.js` whoIsAsking: add `staffId` and `phone` (design A2). Proof: `deploy/panel/aiMatch.test.mjs`, one new line for a person, one for an old owner key ('').
- [x] 1.2 `deploy/panel/help.js`: `personSender`, `handleHelpMine` (design A); route `/api/help/mine` in `deploy/panel/worker.js` beside `/api/help/replies`. Proof: `deploy/panel/help.test.mjs`: scenarios second device, another person, another gym, a stranger (no key, ended key, old number without a secret), questions from before the update, a list costs nothing, the gym server does not answer, a database error is 503 and moves nothing, a changed staff number, the 30 rows keep a fresh reply to an old question. Red before, green after.
- [x] 1.3 `apps/hq/public/logic.js` and `apps/hq/public/app.js`: the sentences under the reply box and after "Send reply" for `source` "admin", with and without a gym code (design C). One small function in logic.js gives both. Proof: `apps/hq/test/logic.test.mjs`.

## 2. Gym panel (apps/dashboard)
- [x] 2.1 `src/crm/logic/helpHistory.ts` and `src/crm/logic/feedback.ts` (design B1 to B5): replies list, mineItemsFrom, joinServerList, read marks, syncHelp, the retry's sender, the gym code, the event. The old test "nothing about the gym" now reads: without a sign-in key nothing about the gym; with one, only its code. Proof: `test/crm/feedback.test.ts` and `test/crm/helpHistory.test.ts`.
- [x] 2.2 `src/crm/ui/useHelpReplies.ts`, `src/crm/ui/WhatsNew.tsx`, `src/crm/ui/screens/Feedback.tsx` (design B5 to B7, C; Hinglish in `src/crm/lang`). `src/crm/logic/bellGroups.ts` only when its count needs it. Update `e2e/r1123-help-person-uat.spec.mjs` (the empty sentence, an answer for `/api/help/mine`). Proof: new `e2e/r1320-replies-uat.spec.mjs` at 360 and 1280: ask on browser 1, reply, second browser shows it, the dot alone and beside a number, the bell line, "Read the reply" opens Help and feedback, then no dot; signed out and in again = still read; two replies; shared computer; sign out while the list is read.
- [x] 2.3 Words: help article, What's new entry, privacy notice part E in English and Hindi, `docs/legal/data-flows.json` row help-feedback, `docs/legal/no-tick-needed.json`. Proof: `deploy/panel/helpArticles.test.mjs`, `test/crm/whatsNew.test.ts`, `python -X utf8 scripts/legal_pages.py --check`.
- [x] 2.4 `docs/system-map`: rows F-panel-help-per-person, F-server-113, F-hq-123; `docs/changes/R-1320.json`; tracker row R-850.

## 3. Proof
- [ ] 3.1 Cloud run green, run id.
- [ ] 3.2 Pictures of the bell and the Help page read by a fresh agent.
- [ ] 3.3 Fresh code review (privacy between two people of one gym first).
- [ ] 3.4 `verify.md` by a fresh agent, one row for each scenario.
- [ ] 3.5 Aakash's yes for going live, with his words and the time.
- [ ] 3.6 After the panel deploy, in the test gym: `POST https://app.mettleup.fit/api/help/mine` without a key answers 401; one question asked, answered in HQ, read on a second browser. Dated lines in verify.md.

## Open from build

- 1.2: the list is read BEFORE the old questions move (design A2 has the move first). The answer is the same, and a database error at either step moves nothing, as the task asks.
- 2.1: `syncHelp` asks only when the sign-in key is the key of the gym that is open in this browser (`readCloudGym().ownerKey`). A branch switch changes the two one after the other; without this, one branch's list could be written into the other branch's list.
- 2.1: a sign-out during the read counts also when the same person signs in again before the answer comes: nothing is written, the next look reads again.
- 2.1: replies that were read before this update get their read mark at the first look, so they are not "New" after the next sign-out. Replies older than 14 days get no mark (they are never "New" on a new sign-in).
- 2.1: a question sent again after the person's number took the old number's place lies under the old number. That number is then kept again, so the next look moves the question.
- 2.1: a question that waits to be sent again is remembered per person and gym, so a try in one branch never gives its number to another branch.
- 2.1: more than 30 questions: a question of this browser that the server did not return always stays (design B2), so it can take the place of one of the oldest questions of the server.
- 2.2: a dot with no number stands where the news dot stands (top right); beside a number the dot stands at the top left of the bell. `bellGroups.ts` did not change.
- 2.2: when there are two or more replies, "New" stands on the newest one only.
- 2.2: the pretend help box for browser tests is `installHelpBox` in `e2e/support.mjs`. Both help specs use it.
- 2.2: "Read the reply" opens Help and feedback at its top. The reply stands lower on the page, under the message box and the videos. The pictures (3.2) must say if that is good enough.
- 2.3: the privacy notice and What's new carry 28 Dec 2026. When the panel goes live on another day, both dates move, and the entry in `no-tick-needed.json` with them (its fingerprints too).
