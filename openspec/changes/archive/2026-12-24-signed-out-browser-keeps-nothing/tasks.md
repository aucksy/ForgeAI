# Tasks (apps/dashboard, docs)

Commit subjects: `R-1226 F555: <what>`. Tests first; write the red and the green line under the task. Nothing heavy on the laptop.

- [x] 1.1 `apps/dashboard/src/crm/logic/signOutClean.ts`, `apps/dashboard/src/crm/auth/AuthProvider.tsx`, `apps/dashboard/src/crm/auth/GoOnlineCard.tsx`, `apps/dashboard/test/crm/signOutClean.test.ts`: design A (sign in to a gym, put a gym online, sign-out, demo gym, unsent payment). Proof: unit tests, one for each scenario of "A gym that is safe online leaves no copy in the browser".
  - Red (old code, 23 Dec 2026): `signOutClean.test.ts` 10 failed, 5 passed; first: "Put a gym online, then sign out ... got forgeai-crm-v1-before-online-<time>".
  - Green (new code, 23 Dec 2026): `signOutClean.test.ts` 15 passed, 0 failed. Both on plain node with a small stand-in for vitest and react (this folder has no packages); the vitest run is CI.
  - After the code review: red `signOutClean.test.ts` 4 failed, 10 passed; green 14 passed, 0 failed (same plain node run).
- [x] 1.1b `apps/dashboard/e2e/online.spec.mjs` J20 and J21: after the gym is online, no key of the browser that begins with `forgeai-crm-v1` holds a member. `apps/dashboard/e2e/move.spec.mjs` (line 115, the time 1): stays as it is, moving gyms deletes nothing. Proof: browser tests in CI. (cloud run 51485305965, 24 Dec 2026)
  - J20 and J21 written; `move.spec.mjs` not changed. Red and green: browser part: CI.
- [x] 1.2 `apps/dashboard/public/join-online.html`, `apps/dashboard/e2e/selfjoin-uat.spec.mjs`, `apps/dashboard/e2e/joinpay-uat.spec.mjs`, `apps/dashboard/e2e/r950-join-uat.spec.mjs`: design B (join online with a payment, join from the app, join sent twice, join as a member already). Proof: browser tests read the tab's store and the hidden boxes after the join, after a reload, after MEMBER and after a refused join; `apps/dashboard/test/crm/r950Join.test.ts` stays green. (cloud run 51485305965, 24 Dec 2026)
  - Red (old code, 23 Dec 2026): `r950Join.test.ts` 2 failed, 6 passed ("forgets the person at the 3 places", "forgetPerson empties the person").
  - Green (new code, 23 Dec 2026): `r950Join.test.ts` 8 passed, 0 failed (plain node, as in 1.1). The browser specs share `apps/dashboard/e2e/joinerGone.mjs`. Browser part: CI.
  - After the code review (CLOSED and NO_GYM): red `r950Join.test.ts` 1 failed, 7 passed; green 8 passed, 0 failed. New browser test for both answers: CI.
- [x] 1.3 `docs/changes/R-1226.json`, `docs/system-map/features.json`: card and map rows. Proof: card check in CI.
  - `python scripts/ci/card_check.py` (23 Dec 2026, this laptop): 322 cards, 0 problems. The same check runs in CI.
- [x] 1.4 Fresh code review of the whole diff, written in `review.md`. Proof: each find answered there.

## Live (after his yes, one step in each call)

- [x] 2.1 Gym panel deploy. Proof: the version page, in `verify.md`.
- 2.2 is out: nothing deletes an old copy any more (code review, find 1).

## Open from build

- Q1. The loop of "Put your gym online" kept in `raw` the text it read AFTER the last send, so after 3 changed rounds that text was never sent. What may be deleted?
  Pick, done: only the text of the last send (`sendBrowserGym` in GoOnlineCard.tsx, with its own test). A damaged text also counts as not sent: then the panel's own records went up, not that text.
- Q2. The error line under the number can hold the number ("Send it from the WhatsApp on +91 ..."), and the design does not list it. Empty it too?
  Pick, done: yes, `forgetPerson` empties it.
- Q3. After "you are a member already", "Use another number" now opens empty name boxes; before, the name stayed. The design says so (the MEMBER answer empties the boxes). Keep it?
  Pick, done: yes, the next person is often someone else.
- Q4. Out: `forgetOldGymCopies` is removed (code review, find 1).
