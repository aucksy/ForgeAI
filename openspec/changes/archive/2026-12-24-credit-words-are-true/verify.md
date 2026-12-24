# Verify: credit-words-are-true (A-14, R-1227)

Fresh verifier, 24 Dec 2026, 05:20 IST, on commit 298ce97c1. Each named test was opened and read. Nothing of this plan is live yet.

Short names for the proof:

- **CI** = run 51460357725, on commit b65e07d1b. No page and no test of this plan changed after it.
- **prices** = apps/dashboard/test/crm/pricesOneSource.test.ts, 12 tests green. **R-1227** is its new test.
- **G3** = apps/dashboard/e2e/gyms-site-uat.spec.mjs, home page, phone and computer, green.
- Pictures looked at: aiq-02-credits-sheet-phone-light, r911-checkin-iphone-en.

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | Prices from one list | Home: prices ties 20, 50 and 100 to the list; it shows no pack; G3 sees them on screen. About: R-1227 ties the 20. The other numbers there (50, 100, packs 50/₹149, 150/₹399, 500/₹999) were compared by hand with packages/theme/src/plans.ts:131 and are the same. No "only when" on either page (R-1227 for English, Hindi read). In full: apps/dashboard/test/crm/pricesOneSource.test.ts, apps/dashboard/e2e/gyms-site-uat.spec.mjs; green in run 51501110120 | PASS |
| 2 | A new task that costs a credit | R-1227 is red for a new task of kind "change" or "message". It is not red for a task of kind "content", which costs 3 credits: the filter leaves that kind out, and `draft_diet_plan` (3 credits, deploy/panel/assistCatalogue.js:402) passes unnamed today. Also, the names in the test and the words of the pages are two separate lists: a builder who adds the name to the test only gets green | NOT PROVEN |
| 3 | Credits sheet in Hinglish | hinglish.ts:1311 has the row in Hinglish with all 7: message, member, renewal, extension, payment, enquiry, expense (read). R-1227: the sheet draws this line; hinglish.test: every line of the app has its Hinglish, and Hinglish shows when it is chosen. The picture shows the row in English; there is no picture in Hinglish. In full: apps/dashboard/test/crm/pricesOneSource.test.ts, apps/dashboard/test/crm/hinglish.test.ts; green in run 51501110120 | PASS |
| 4 | Check-in poster on an iPhone | apps/dashboard/e2e/r911-uat.spec.mjs, R911-3, opens the page as an iPhone; the picture says "The iPhone app is coming soon. The front desk can check you in today." The Hinglish line is in the file (checkin.html:142) | PASS |

3 PASS, 1 NOT PROVEN, 0 LIVE LATER.

## Finds

1. **The guard for new tasks has a hole** (scenario 2; pricesOneSource.test.ts:100). Missing: take every task with `TOOL_CREDITS` above 0, not only two kinds, and tie each name to its words on the pages. Today nobody pays wrongly: the AI cannot save a diet plan yet, and the help says so.
2. The packs and the 50 and 100 on the About page are typed by hand, and no test compares them with the price list. They are right today.
3. The poster page says "The iPhone app is coming soon", while mettleup.fit and the join link send an iPhone to the TestFlight version. It is on purpose for now (linkPages.test.mjs:625), but the two pages tell a member different things.
4. Tasks 1.2 and 1.4 are not ticked, and review.md has no picture review yet.

## Second look (24 Dec 2026, 07:56 IST, a fresh verifier: docs/qa/second-look-2026-12-24.md); these rows replace the "NOT PROVEN" of the same number

| Row | Scenario | Proof | Result |
|---|---|---|---|
| 2 | A new task that costs a credit | pricesOneSource.test.ts "R-1227: every page that says what uses AI credits says all of it, with the real prices", green: the kinds message, change and content all count, a new task is red | PASS |

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- gym panel version faa8c9e3 (24 Dec 2026, 11:49 IST), the live files are the same as the tested build of 3358059ff

## Full test names (24 Dec 2026, Websites chat)

- "In full" in a row writes out the short name of the list at the top; the judgement of the fresh verifier is not changed. Run 51501110120 is the full green run of 3358059ff, the build that is live. In its log I found each of these test files, or for deploy/hq and scripts the titles of their tests.
