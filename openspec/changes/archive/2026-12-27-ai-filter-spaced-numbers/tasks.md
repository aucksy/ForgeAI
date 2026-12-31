# Tasks (packages/theme, deploy/panel)

- [x] 1.1 `packages/theme/src/aiPrivacy.ts`: design D1 to D7. Proof: `deploy/panel/aiPrivacy.test.mjs`, the P1 tests: 10 of 10 on the laptop, run without the server package (24 Dec 2026, 23:38).
- [x] 1.2 `deploy/panel/aiPrivacy.test.mjs`: 31 ways of writing, 36 pairs side by side, 28 texts that stay, long texts and lists.
- [x] 1.3 `docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md` one line; `docs/changes/R-1255.json`.
- [x] 1.4 The same speed repair in the member list import (`apps/dashboard/src/crm/logic/aiImport.ts`, `deploy/panel/aiMatch.js`): a very long cell without "@" is read one time. Same answers in 300,000 made-up texts, old and new. Proof: a new line in `deploy/panel/aiMatch.test.mjs`.
- [x] 2.1 A fresh critic wrote `openspec/changes/ai-filter-spaced-numbers/review.md`: 10 finds. Finds 1 to 7 and 10 are repaired, 8 and 9 in most ways of writing (the rest stands in the design).
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 2.2 Push to a land/ branch: `deploy/panel/aiPrivacy.test.mjs` and the type check green. Proof: the CI run id.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 2.3 A fresh agent writes `openspec/changes/ai-filter-spaced-numbers/verify.md`.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 3.1 With the next panel deploy (`deploy/panel/worker.js`): one help question with a made-up PAN with spaces in the test gym; the answer comes. Proof: dated line.

No "What's new" line: nothing changes for people.

## Open from build

None.
