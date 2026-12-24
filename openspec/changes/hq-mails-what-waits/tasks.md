# Tasks (deploy/hq, apps/hq)

- [x] 1.1 `deploy/hq/needsMail.js`, `deploy/hq/needsMail.test.mjs`, `deploy/hq/worker.js`: the look, the entry, the email, its minute. Proof: `node --test deploy/hq/needsMail.test.mjs`.
  17 of 17. Nine faults put in on purpose (no night, no hour, robots count, own test question, a gym told again, told never goes down, the budget, ...): each one is caught.
- [x] 1.2 `apps/hq/public/app.js`: the line in the card Alerts; `apps/dashboard/e2e/hq-system-uat.spec.mjs`: read it in the browser test, with a picture. Proof: the browser test in the cloud.
- [x] 1.3 `docs/changes/R-1233.json`, `docs/system-map/features.json`. `apps/dashboard/src/crm/logic/whatsNew.ts`: none, owners see nothing.
- [x] 1.4 A fresh review of the plan and the code; its finds answered in `review.md`.

## Live (after his yes)

- [ ] 2.1 HQ deploy from `deploy/hq` (`npx --offline wrangler deploy`, no file changes), only after the email setting in Cloudflare. Proof: a help question from the test gym gives one email in his Inbox within 10 minutes by day.

## Open from build

None.
