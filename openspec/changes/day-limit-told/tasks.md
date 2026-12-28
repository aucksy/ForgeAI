# Tasks: day-limit-told (R-1396)

- [x] 1.1 deploy/hq/usage.test.mjs: eleven tests, one or more for each scenario and one for the every-minute run. Proof: node --test, 17 of 17 green (28 Dec 2026); six faults put into the code on purpose (India day, night rule gone, night rule turned, over 95 and not at 95, yesterday not told, 0 as a quiet day) each make a test red.
- [x] 2.1 deploy/hq/usage.js (D1, D3 to D6). Proof: 1.1.
- [x] 2.2 deploy/hq/worker.js (D2). Proof: 1.1, the last test.
- [x] 2.3 apps/hq/public/app.js, apps/hq/public/logic.js, deploy/hq/api.js: the System page and the line. Proof: deploy/hq/hq.test.mjs green, apps/dashboard/e2e/hq-day-limit.spec.mjs.
- [x] 3.1 A fresh reader of plan and code, openspec/changes/day-limit-told/review.md. Proof: each point answered there.
- [x] 3.2 Cloud run and its pictures read, openspec/changes/day-limit-told/tasks.md. Proof: try-out 52234219974, green.
  Pictures (28 Dec 2026, read with impeccable and ui-ux-pro-max): System and Needs you, on a phone (360 wide, dark) and a computer, with a busy day and with a count that cannot be read. All words can be read, nothing is cut, the warning stands out.
- [x] 3.3 Before the HQ deploy: is the secret CF_ANALYTICS_TOKEN set on the live HQ? openspec/changes/day-limit-told/tasks.md. Proof: a dated look here. Yes: the name stands in the list of the live HQ (read by the Websites chat, name only, 28 Dec 2026, 11:14).
- [ ] 3.4 After the HQ deploy: the System page shows today's count within 10 minutes (the first real question for the running day), openspec/changes/day-limit-told/tasks.md. Proof: a dated look here.

## Open from build
