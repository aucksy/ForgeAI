# Tasks (deploy/panel, apps/dashboard, docs)

Commit subjects: `R-1225 F553: <what>`. Tests first; write the red and the green line under the task. Nothing heavy on the laptop.

- [ ] 1.1 `deploy/panel/feedback.js`, `deploy/panel/feedback.test.mjs`: design A1 to A4, A6, and handleFeedback of A5. Proof: red and green unit tests for the scenarios "a busy gym Wi-Fi", "a script fills the day", "the words at a stop", "the counter cannot be read", "crash reports"; one test shows with EXPLAIN QUERY PLAN that no count reads the whole table.
- [ ] 1.2 `deploy/panel/help.js`, `deploy/panel/help.test.mjs`: design A5, B1 to B5. Proof: tests in the cloud (`help.js` needs the package `@anthropic-ai/sdk`): the sixth question, 61 install ids, 300 free answers, a false key, the gym server down, the question given back, the delete request, the retry.
- [ ] 1.3 `apps/dashboard/src/crm/ui/GymDataActions.tsx`, `apps/dashboard/e2e/gymdata.spec.mjs`: design C. Proof: the browser test sees the header X-Forge-Key on the request.
- [ ] 1.4 `docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md`, `docs/legal/data-flows.json`, `docs/system-map/features.json`, `docs/changes/R-1225.json`: design D. Proof: card check, the data-flow test in CI.
- [ ] 1.5 Fresh code review of the whole diff, written in `review.md`. Proof: each find answered there.

## Live (after his yes, one step in each call)

- [ ] 2.1 Gym panel deploy. Proof: the version page, in `verify.md`.
- [ ] 2.2 From one address with no key: 6 short test questions with one install id; the sixth gets help pages. Then the 6 rows are closed in HQ. Proof: the answers in `verify.md`.

## Open from build
