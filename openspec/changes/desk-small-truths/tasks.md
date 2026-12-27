# Tasks: desk-small-truths (R-1202)

Read design.md first. Every word stands there (D3, D6, D10). Paths are under apps/dashboard unless named. Nothing heavy on the laptop: at most one small test file; the rest runs in GitHub Actions. If something is not clear, write it under "Open from build" and stop.

## 0. Before the first line of code
- [ ] 0.1 R-1199, R-1200 and R-1201 are on main. Fresh worktree of origin/main. If one is not on main, stop.
- [ ] 0.2 A fresh critic has read this plan; its finds are answered in review.md; the "Critic review" line in the Gate is filled in.
- [ ] 0.3 Copy this folder to openspec/changes/desk-small-truths. Make docs/changes/R-1202.json from _TEMPLATE.json: title "Small truths at the desk", lane "standard", the file list of sections 2 to 6. Tracker row R-1202.
- [ ] 0.4 Find each function by its name; the lines may have moved.

## 1. Tests first (each one must fail on the old code, except those marked "guard")
- [ ] 1.1 test/crm/panelUpdate.test.ts: `scriptOf` with "index-AAAA.js" and "main-AAAA.js", with both orders of the attributes, with a Wi-Fi page (null), with a page of a dev server (null). `checkForUpdate` with a fake fetch and fake time: newer, same, 500, wrong type, error; no own script means no fetch; 3 hours in view means at most 3 fetches; 20 looks in one minute mean none; another name whose HEAD answer is a page, an error or a 404 is 'unknown' (R1); forced asks at once; after a failed ask the next look asks again; two calls together make one fetch.
- [ ] 1.2 The same file: `loadPart` gives PartNotLoadedError for a failed load and the module for a good one. Guard: `readSheets` with a damaged .xlsx throws an error that is not PartNotLoadedError.
- [ ] 1.3 test/crm/gymExport.test.ts: the visit of 01:30 UTC reads "2026-10-02 07:00"; `exportFileBase` at 2026-10-20T19:30:00Z gives "2026-10-21". Change the old expected times in this file only where they were UTC.
- [ ] 1.4 test/crm/launchFixes.test.ts: one more member who joined on 2026-10-29 with `archived: true`: `newMembers` stays 1.
- [ ] 1.5 test/crm/businessGrowth.test.ts: a month that is complete and not settled, with 1 renewed, 1 lost and 1 waiting: all numbers as today and "Not yet" in the last cell. The row of 2026-04 as today, with "Yes" at the end. `metricHint('active')` is W9; `metricHint('joined')` is W10 and does not say "7 days".
- [ ] 1.6 test/crm/branches.test.ts: three ended plans come newest first. Guard: 'ending' and 'owing' keep their order.
- [ ] 1.7 test/crm/deskSmallTruths.test.ts: (a) `asksForCredits`: "we want 100 credits", "AI Credit", "क्रेडिट चाहिए" and "100 credit chahiye" are true; "How do I add a member?", "sell a plan on credit" and "credit card" are false. (b) `AppReachLine` words for null, 0, 1, 12, 1000, and with `get`. For this put the words into a pure function `appReachWords(count, get)` in logic/appReachWords.ts. (c) Source test: no file in src/crm (without logic/whatsNew.ts) and not deploy/panel/helpArticles.js holds "Settings → Staff & sign-in" or "Shop tab in the MettleUp app"; comments do not count. (d) Source test: each .tsx file that calls `switchTo(` also reads `waiting` from `useOffline`.
- [ ] 1.8 deploy/panel/helpCredits.test.mjs: the owner's line holds "write to us here how many credits you want" and not "open AI Assistant"; the same in helpPages.test.mjs line 51. Guard: staff and member lines as today.
- [ ] 1.8b test/legal/selfHostFonts.test.ts holds the new rule of /assets/* (`no-cache`, never `immutable`).
- [ ] 1.9 Push the tests alone to lab/desk-small-truths. Write the run id here with the list of red ones; each red has the right reason.

## 2. The open tab (D1)
- [ ] 2.1 logic/panelUpdate.ts as in D1.
- [ ] 2.2 Export `bar` from move/MoveBanner.tsx and `formHasWork` from ui/alertTaps.ts; `closesAForm` uses it. ui/UpdateLine.tsx with `UpdateLine` and `ReloadButton`. Put `<UpdateLine />` into CrmApp.tsx after `<MoveBanner />`.
- [ ] 2.3 `loadPart` in logic/gymExport.ts and at both places of logic/sheets.ts. Read the build's file list: xlsx is still its own file.
- [ ] 2.4 ui/GymDataActions.tsx (W6) and ui/screens/ImportMembers.tsx (W7) with `ReloadButton`; assistant/ui/useConversation.ts asks when no card can be shown.

## 3. Words (D2, D3, D8)
- [ ] 3.1 GymTimings.tsx: the table of D2.
- [ ] 3.2 The four lines of D3.
- [ ] 3.3 ui/AppReachLine.tsx and its five places.

## 4. Numbers and files (D4, D5, D9)
- [ ] 4.1 logic/weekSummary.ts, `metricHint`, `growthCsvRows`.
- [ ] 4.3 public/_headers: the one line of D9b and its comment.
- [ ] 4.2 logic/gymExport.ts: `when`, `exportFileBase`, the row "Money" of the sheet About.

## 5. Help and credits (D6)
- [ ] 5.1 deploy/panel/helpPages.js, logic/feedback.ts, ui/screens/Feedback.tsx.

## 6. All branches (D7)
- [ ] 6.1 AllBranches.tsx, BranchesCard.tsx, branches/logic.ts.

## 7. Words around it
- [ ] 7.1 lang/hinglish.ts: every line of D10. test/crm/hinglish.test.ts runs.
- [ ] 7.2 logic/whatsNew.ts: the entry 'pending-desk-small-truths' in ADMIN_NEWS_PENDING.
- [ ] 7.3 deploy/panel/helpArticles.js: the two sentences of D10. helpArticles.test.mjs runs.
- [x] 7.4 member-words rules over D10, done by the builder, nothing sent outside (24 Dec 2026). Changed: W9, W10, news line 3.

## 8. Browser tests (try-out branch first, all faults in one run)
New e2e/desk-small-truths.spec.mjs, each test at 360 x 780 and at 1280 x 800, `serviceWorkers: 'block'`, made-up names only.
- [ ] 8.1 Update: `page.clock.install()` before the page opens. `page.route` changes the script name in the answer for "/" only when `request.resourceType()` is "fetch". No line at first; `page.clock.fastForward` by 76 minutes (not runFor): the line. The HEAD question for the new name gets a script type. Tap "Reload": the same page opens, still signed in, no line (the route then gives the real name).
- [ ] 8.2 Negative: same name for 5 hours of clock (`page.clock.fastForward`): no line, and the count of requests is 5 or less. A new name that answers with a page: no line. The demo gym: no line. An answer with no script: no line.
- [ ] 8.3 Something is typed in a box on the page (not in a pop-up; an open form covers the line, R2): the question comes; "Cancel" keeps the typed words. The route aborts "/": W5, no load; then the route answers and the second tap loads.
- [ ] 8.4 `**/assets/xlsx-*.js` aborted: an old .xls file gives W7 with "Reload", Download gives W6 with "Reload", and "Last downloaded" does not change. The same with an HTML page as the answer. Guard: a damaged .xls with the part loaded gives today's words.
- [ ] 8.5 All branches with one payment waiting (the way of e2e/offline3.spec.mjs, then online with the send held back): grey "Open", the line, a member of this branch opens; after the send, "Open" works. 51 finds: 50 rows and W11; 50 finds: no W11.
- [ ] 8.6 Help: no credits; "Open AI Assistant" is still there; "Ask for credits" fills the box and sends nothing; after sending, "We have your message about AI credits." and no "Ask for credits".
- [ ] 8.7 Branding, Gym timings, Challenges, Automatic reminders with 0, 1 and 12 members in the app, and with a failed list (no line).
- [ ] 8.8 `expectFitsPhone` on each screen at 360; one picture of each screen at both widths, dark and light for the update line; in Hinglish the update line.
- [ ] 8.9 Old tests that read changed words, in the same commit: e2e/timings.spec.mjs lines 30 and 39 (now /^Not saved yet\. After you save, members see:/), and after its save one check for "Right now members see:"; e2e/ai-questions-uat.spec.mjs: `OWNER_ANSWER` and line 213 (the new words); after line 249 one check that the desk has no "Ask for credits".

## 9. Neighbours run again
- [ ] 9.1 test/crm: alertTaps, sheets, importBranches, importFixtures, aiImport, launchFixes, deskMoneyTrue, ownerNumbers, branches, offlineMoneySaid, refreshKeepsPlace, feedback, move, moveStart, receiptBundle. e2e: timings, growth, branches, import, aiimport, offline, offline3, offline-money-said, move, alerts-uat, assistant-uat, ai-questions-uat, gymdata, demo-showcase-uat, feedback, reminders, challenges-ready-uat. deploy/panel: helpCredits, helpPages, helpArticles, hosts. test/legal: selfHostFonts.
- [x] 9.2 (24 Dec 2026; new neighbours are in the impact map) python D:/Brain/tools/openspec/impact_scan.py on the files that really changed. A new neighbour goes into the impact map first.

## 10. Ship
- [ ] 10.1 land/ branch; read the result of GitHub Actions; write the run id here.
- [ ] 10.2 Picture review by a fresh helper (fresh-eyes-screens) with the pictures of 8.8; every real find repaired.
- [ ] 10.3 docs/system-map rows: F-panel-107, F-panel-220, F-panel-528, F-panel-735, F-panel-1131, F-panel-1132, and the new files. PROGRESS.md. The rows in D:/Brain/Dev-Framework/gap-register.md.
- [ ] 10.4 STOP: the panel deploy needs the owner's yes. Before it, move the news lines to ADMIN_NEWS.
- [ ] 10.5 After the deploy, live read with date and time: the script name on https://app.mettleup.fit/; then, at the NEXT panel deploy, a tab of the test gym that was left open shows the line. Until that is seen, the two scenarios about an update are proven by test only, and verify.md says so.
- [ ] 10.6 A fresh agent runs openspec-verify-change: one row for each scenario with its exact title. Then archive.

## Open from build
- The plan asks for R-1199 to R-1201 on main first (0.1). The lane manager started the build on the branch that holds them (member-told-right), 24 Dec 2026.

## Code review, 24 Dec 2026: repairs
- [x] R.1 to R.8: see review.md, "Fresh code review".

Accepted, not changed:
- Gym timings is an English page; the app line in it follows the chosen language (R8).
- A browser that already holds a wrong script from before this change keeps it until its year is over or its data is cleared.
- The first visit without a service worker has no kept files, as today.
- An update of only the server shows no line, because the script name is the same.

Follow-up, older than this change:
- branches/BranchProvider.tsx, `switchTo`: the callers change the address before the other branch is open, so for a moment the old branch stands at the new address.
