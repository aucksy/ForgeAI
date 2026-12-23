# Tasks (apps/dashboard, docs)

Commit subjects: `R-1226 F555: <what>`. Tests first; write the red and the green line under the task. Nothing heavy on the laptop.

- [ ] 1.1 `apps/dashboard/src/crm/logic/signOutClean.ts`, `apps/dashboard/src/crm/auth/AuthProvider.tsx`, `apps/dashboard/src/crm/auth/GoOnlineCard.tsx`, `apps/dashboard/test/crm/signOutClean.test.ts`: design A (sign in to a gym, put a gym online, sign-out, demo gym, unsent payment). Proof: unit tests, one for each scenario of "Sign-out leaves no old member list".
- [ ] 1.1b `apps/dashboard/e2e/online.spec.mjs` J20 and J21: after the gym is online, no key of the browser that begins with `forgeai-crm-v1` holds a member. `apps/dashboard/e2e/move.spec.mjs` (line 115, the time 1): stays as it is, moving gyms deletes nothing. Proof: browser tests in CI.
- [ ] 1.2 `apps/dashboard/public/join-online.html`, `apps/dashboard/e2e/selfjoin-uat.spec.mjs`, `apps/dashboard/e2e/joinpay-uat.spec.mjs`, `apps/dashboard/e2e/r950-join-uat.spec.mjs`: design B (join online with a payment, join from the app, join sent twice, join as a member already). Proof: browser tests read the tab's store and the hidden boxes after the join, after a reload, after MEMBER and after a refused join; `apps/dashboard/test/crm/r950Join.test.ts` stays green.
- [ ] 1.3 `docs/changes/R-1226.json`, `docs/system-map/features.json`: card and map rows. Proof: card check in CI.
- [ ] 1.4 Fresh code review of the whole diff, written in `review.md`. Proof: each find answered there.

## Live (after his yes, one step in each call)

- [ ] 2.1 Gym panel deploy. Proof: the version page, in `verify.md`.
- [ ] 2.2 In a test browser: set a false `-before-online-` key, open the panel signed out, read the store. Proof: the key is gone, in `verify.md`.

## Open from build
