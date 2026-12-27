# Tasks (deploy/panel, docs)

Commit subjects: `R-1225 F553: <what>`. Tests first; write the red and the green line under the task. Nothing heavy on the laptop.

- [x] 1.1 `deploy/panel/feedback.js`, `deploy/panel/feedback.test.mjs` (move its limit tests from the false database to `sqliteD1.mjs`): design A. Proof: red and green unit tests, one for each scenario of "A real message is saved", crash reports, a refused try writes no row, and EXPLAIN QUERY PLAN shows no read of the whole table.
  - Red (23 Dec 2026): `node --test feedback.test.mjs` with the old code: 10 pass, 6 fail (busy Wi-Fi, 101st message, busy day, full day, delete request, read of the whole table).
  - Green (23 Dec 2026): feedback.test.mjs 16 pass, 0 fail; crash.test.mjs 8 pass, 0 fail.
- [x] 1.2 `deploy/panel/help.js`, `deploy/panel/help.test.mjs`: design A6 and B. Proof: red and green unit tests for the scenarios of "Free AI answers have an end", the retry, the delete request.
  - Red (23 Dec 2026): `node --test help.test.mjs` with the old help.js, and a small stand-in for the AI package outside the repo: 12 pass, 8 fail (sixth question, 60 for one address, 300 in all, false key, counts not readable, delete request, address at its limit, read of the whole table).
  - Green (23 Dec 2026): help.test.mjs 20 pass, helpOnce.test.mjs 7, helpCredits.test.mjs 8, feedback.test.mjs 16; 0 fail. The run with the real AI package is for CI.
- [x] 1.3 `docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md`, `docs/launch/FEEDBACK.md`, `docs/system-map/features.json`, `docs/changes/R-1225.json`: design C. Proof: card check in CI.
  - Green (23 Dec 2026): card_check.py 322 cards, 0 problems. No row of features.json states an old limit, so that file did not change.
- [x] 1.4 Fresh code review of the whole diff, written in `review.md`. Proof: each find answered there.
  7 finds, all fixed (23 Dec 2026): feedback.test.mjs 18 pass, help.test.mjs 23 pass, 0 fail; 46 of 47 files of deploy/panel green on the laptop.

## Live (after his yes, one step in each call)

- [x] (closed 27 Dec 2026, see "Live" in verify.md) 2.1 Gym panel deploy. Proof: the version page, in `verify.md`.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 2.2 6 short test questions from one install id with no key: the sixth gets help pages. Then the 6 rows are closed in HQ. Proof: the answers in `verify.md`.

## Open from build
