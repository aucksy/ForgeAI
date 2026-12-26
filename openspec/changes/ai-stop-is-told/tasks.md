# Tasks (deploy/panel, deploy/hq, apps/hq)

- [x] 1.1 `deploy/panel/aiService.js`, `deploy/panel/help.js`, `deploy/panel/assist.js`, `deploy/panel/worker.js`: design A. Proof: `deploy/panel/aiService.test.mjs`.
- [x] 1.2 `deploy/hq/aiAlarm.js`, `deploy/hq/worker.js`: design B, C. Proof: `deploy/hq/aiAlarm.test.mjs`; `deploy/hq/whatsappAlarm.test.mjs` unchanged and green.
- [x] 1.3 `deploy/hq/api.js`, `apps/hq/public/logic.js`, `apps/hq/public/app.js`: the line of design C. Proof: `apps/hq/test/logic.test.mjs` "the AI stopped", `deploy/hq/hq.test.mjs` "needs: says that the AI stopped". The line stands in the red bar on every page too.
- [x] 1.4 `docs/changes/R-1263.json`, `docs/system-map`, `docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md`. No line in `apps/dashboard/src/crm/logic/whatsNew.ts`: owners see nothing new.
- [x] 2.1 A fresh critic read the plan and the code: 12 finds, all repaired, `review.md`.
- [ ] 2.2 The cloud run is green (all tests of deploy/panel, deploy/hq and apps/hq). Proof: the run id.
- [ ] 2.3 A picture of the red line in the bar and under "Needs you", read by a fresh agent.
- [ ] 3.0 Aakash's yes for going live: the yes in the Gate is for building and for the main code only. Proof: his words with date and time, here.
- [ ] 3.0b Before the deploy, prove that the table is live: the first line of `deploy/panel/migrations/0015_assist_usage.sql` still says "NOT APPLIED", and a remark in a file proves nothing. In the Cloudflare dashboard, D1 `forgeai-web`, read only: `SELECT name FROM sqlite_master WHERE name = 'assist_usage'` gives one row, and `SELECT month, calls FROM assist_usage` gives the month rows. No row: stop, and ask Aakash before any database step. Dated line in `verify.md`.
- [ ] 3.1 Panel deploy, then HQ deploy (each works without the other). Proof: in the test gym one question in Help and one to the AI Assistant get their answers; HQ shows no AI line; the log of the HQ Worker at a minute that ends in 1 has one line `[ai-alarm] looked: ...` and no line "could not be read". Dated lines in `verify.md`.
- [ ] 3.2 The KV entry `alarm/ai-down` is set by hand to `{"why":"assist:credit+help:credit","test":true}`: the email "TEST: The AI stopped" arrives, and the entry is gone. Dated line in `verify.md`.
- [ ] 3.3 A fresh agent writes `verify.md`, one row for each scenario.

## Open from build

None.
