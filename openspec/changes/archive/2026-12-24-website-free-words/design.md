# Design: what is free, and for whom (R-1246)

Files: `apps/dashboard/public/member-site/index.html` (mettleup.fit), `apps/dashboard/public/home/index.html` (gyms.mettleup.fit), `deploy/panel/paperVisits.js` with one call in `deploy/panel/worker.js`. Each English line has its Hindi twin in `data-hi`.

Facts, and where they stand: `packages/theme/src/memberPlan.ts` (MEMBER_TRIAL_DAYS 30; PAID_FEATURES watch, olderCharts, weightSuggestions, calculators, ownExercises, ownRoutines) and `packages/theme/src/plans.ts` (PRO_FEATURES trainerPlans, shop). `apps/dashboard/test/crm/accessWords.test.ts` reads both.

The count: Cloudflare D1 `forgeai-web`, the table `help_usage` that exists (key text, `calls`). Row `<India day>:paper-en` or `<India day>:paper-hi`. No new table, so no database step. The help answers read only the row `<India month>`; the same form of key stands in `assist_usage` (`<month>:trial`). The page never waits for the count (`ctx.waitUntil`), a fault leaves one log line, robots are left out.

Look: the notes use the page's own `.small`, the marks the page's own `.tag.pro`. Nothing new is drawn.

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| A visitor opens a website, in English or Hindi | the website in both languages, R-1246 | still works: the website in both languages, R-1246 (`apps/dashboard/e2e/gyms-site-uat.spec.mjs`) |
| A gym owner asks for a demo on the page | none: the form is not touched | still works: the demo form (`apps/dashboard/e2e/landing-lead.spec.mjs`) |
| A member asks the help and gets an answer | none: another row of the same table | still works: the money limit of the help answers (`deploy/panel/paperVisits.test.mjs`) |

## Who sees what

| Who | Sees |
|---|---|
| A visitor whose gym is not on MettleUp | 30 days of everything, then the free workout log |
| A member of a MettleUp gym | every feature free |
| A gym owner | which two items of the list come with Pro |

## Other side

| One side | The other side |
|---|---|
| The website names 30 days | the app shows the same on its Plan page and tells the person before the 30 days end |
| A pamphlet is scanned | MettleUp reads a total for each day and language; nobody is told |
